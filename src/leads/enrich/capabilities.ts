// Move 2 — deep company capability & sector extraction.
//
// Extends company understanding beyond main article text: navigation links,
// service/product cards, headings, link slugs, downloadable capability
// documents, structured data — every accepted capability carries provenance,
// original wording, direct-vs-inferred, and confidence reflecting source
// quality. Company-controlled evidence never gets buyer/official authority.
//
// Hard rules: a capability is NEVER inferred from generic marketing phrases
// alone (taxonomy requires a specific synonym); image filenames are never a
// source; aliases dedupe onto the canonical taxonomy id.

import type { SemanticPage, TypedBlock } from "../../intel/types";
import type { SourceRef } from "../../contracts/types";
import { isGenericOnly, matchTaxonomy, taxonomyOf } from "./taxonomy";

export type CapabilityEvidenceKind =
  | "nav_link" // navigation/menu link text or slug
  | "service_card"
  | "product_card"
  | "heading_section"
  | "list_item"
  | "capability_document"
  | "structured_data"
  | "project_reference"
  | "body_text";

// Direct evidence: the company explicitly names the capability as an offering.
// Inferred: the capability shows up via a project/reference or slug context.
const DIRECT_KINDS: CapabilityEvidenceKind[] = [
  "nav_link", "service_card", "product_card", "heading_section", "structured_data", "capability_document",
];

// Source-quality weighting for confidence (company-controlled throughout —
// this orders WITHIN self-declared evidence, it never grants official tier).
const KIND_CONFIDENCE: Record<CapabilityEvidenceKind, number> = {
  structured_data: 0.85,
  capability_document: 0.85,
  service_card: 0.8,
  nav_link: 0.75,
  heading_section: 0.7,
  product_card: 0.7,
  project_reference: 0.6,
  list_item: 0.55,
  body_text: 0.5,
};

export interface CapabilityEvidence {
  kind: CapabilityEvidenceKind;
  text: string; // original wording, preserved verbatim (truncated to 200)
  sourceUrl: string;
  direct: boolean;
}

export interface ExtractedCapability {
  capabilityId: string; // cap-tax.<slug>
  label: string;
  evidence: CapabilityEvidence[];
  originalWording: string[];
  direct: boolean; // any direct evidence?
  confidence: number; // max evidence-kind confidence, +0.1 if ≥2 independent kinds
  provenance: SourceRef[];
}

export interface CapabilityExtraction {
  capabilities: ExtractedCapability[];
  rejectedGeneric: string[]; // generic-only texts that were refused (audit trail)
  candidateTexts: number;
}

interface Candidate {
  text: string;
  kind: CapabilityEvidenceKind;
  sourceUrl: string;
}

const SLUG_WORDS = /[-_/]+/g;

function slugToPhrase(url: string): string | undefined {
  try {
    const path = new URL(url).pathname;
    const seg = path.split("/").filter(Boolean).slice(-2).join(" ");
    const phrase = seg.replace(SLUG_WORDS, " ").replace(/\.(html?|aspx|php)$/i, "").trim();
    return phrase.length >= 4 ? phrase : undefined;
  } catch {
    return undefined;
  }
}

function candidatesFromPage(page: SemanticPage): Candidate[] {
  const out: Candidate[] = [];
  const url = page.canonicalUrl ?? page.sourceUrl;

  // Section tree headings.
  const walk = (nodes: Array<{ title?: string; children?: unknown[] }>): void => {
    for (const n of nodes) {
      if (n.title && n.title.length >= 4) out.push({ text: n.title, kind: "heading_section", sourceUrl: url });
      if (Array.isArray(n.children)) walk(n.children as Array<{ title?: string; children?: unknown[] }>);
    }
  };
  walk(page.sectionTree as Array<{ title?: string; children?: unknown[] }>);

  // Typed blocks.
  for (const block of page.typedBlocks as TypedBlock[]) {
    const kind: CapabilityEvidenceKind | undefined =
      block.type === "serviceCard" ? "service_card"
      : block.type === "productCard" ? "product_card"
      : block.type === "list" ? "list_item"
      : block.type === "downloadableDocument" ? "capability_document"
      : block.type === "projectCard" || block.type === "caseStudy" ? "project_reference"
      : block.type === "keyValueRecord" ? "structured_data"
      : undefined;
    if (kind && block.text) out.push({ text: block.text.slice(0, 300), kind, sourceUrl: url });
    // Nav-ish links inside blocks: slug phrases (e.g. /services/hvac-maintenance).
    for (const link of block.links.slice(0, 30)) {
      const phrase = slugToPhrase(link);
      if (phrase && /service|capabilit|product|sector|division|solution/i.test(link)) {
        out.push({ text: phrase, kind: "nav_link", sourceUrl: link });
      }
    }
  }

  // JSON-LD structured data (Organization.knowsAbout / makesOffer etc.).
  for (const jsonLd of page.jsonLd) {
    const scan = (v: unknown): void => {
      if (typeof v === "string" && v.length >= 4 && v.length <= 120) {
        out.push({ text: v, kind: "structured_data", sourceUrl: url });
      } else if (Array.isArray(v)) v.forEach(scan);
      else if (v && typeof v === "object") {
        for (const key of ["knowsAbout", "makesOffer", "serviceType", "department", "name"] as const) {
          const val = (v as Record<string, unknown>)[key];
          if (key === "name" ? false : val !== undefined) scan(val);
        }
      }
    };
    scan(jsonLd);
  }

  return out;
}

/** Extract taxonomy-anchored capabilities from a set of semantic pages. */
export function extractCapabilities(pages: SemanticPage[], now: string): CapabilityExtraction {
  const byCapability = new Map<string, ExtractedCapability>();
  const rejectedGeneric: string[] = [];
  let candidateTexts = 0;

  for (const page of pages) {
    for (const candidate of candidatesFromPage(page)) {
      candidateTexts++;
      if (isGenericOnly(candidate.text)) {
        if (rejectedGeneric.length < 50) rejectedGeneric.push(candidate.text.slice(0, 80));
        continue;
      }
      const hits = matchTaxonomy(candidate.text);
      for (const hit of hits) {
        const direct = DIRECT_KINDS.includes(candidate.kind);
        const existing = byCapability.get(hit.capabilityId);
        const evidence: CapabilityEvidence = {
          kind: candidate.kind,
          text: candidate.text.slice(0, 200),
          sourceUrl: candidate.sourceUrl,
          direct,
        };
        if (existing) {
          if (existing.evidence.length < 8) existing.evidence.push(evidence);
          if (!existing.originalWording.includes(evidence.text) && existing.originalWording.length < 8) {
            existing.originalWording.push(evidence.text);
          }
          existing.direct = existing.direct || direct;
        } else {
          byCapability.set(hit.capabilityId, {
            capabilityId: hit.capabilityId,
            label: hit.label,
            evidence: [evidence],
            originalWording: [evidence.text],
            direct,
            confidence: 0, // finalized below
            provenance: [],
          });
        }
      }
    }
  }

  const capabilities = [...byCapability.values()].map((cap) => {
    const kinds = new Set(cap.evidence.map((e) => e.kind));
    const maxKind = Math.max(...cap.evidence.map((e) => KIND_CONFIDENCE[e.kind]));
    const confidence = Math.min(0.95, maxKind + (kinds.size >= 2 ? 0.1 : 0));
    const provenance: SourceRef[] = [...new Set(cap.evidence.map((e) => e.sourceUrl))].slice(0, 4).map((u) => ({
      sourceUrl: u,
      retrievalTier: "headless_fetch" as const,
      sourceTier: "document_sourced" as const, // company-controlled — never official/buyer authority
      evidenceText: cap.evidence.find((e) => e.sourceUrl === u)?.text,
      fetchedAt: now,
    }));
    return { ...cap, confidence, provenance };
  });

  // Roll child capabilities up to parents as INFERRED parent evidence (e.g.
  // HVAC hit implies MEP breadth) without double-counting confidence.
  for (const cap of [...capabilities]) {
    const parent = taxonomyOf(cap.capabilityId)?.parent;
    if (parent && !capabilities.some((c) => c.capabilityId === parent)) {
      capabilities.push({
        capabilityId: parent,
        label: taxonomyOf(parent)!.label,
        evidence: cap.evidence.slice(0, 2).map((e) => ({ ...e, direct: false })),
        originalWording: [`(inferred from ${cap.label})`],
        direct: false,
        confidence: Math.max(0.4, cap.confidence - 0.25),
        provenance: cap.provenance.slice(0, 2),
      });
    }
  }

  capabilities.sort((a, b) => b.confidence - a.confidence);
  return { capabilities, rejectedGeneric, candidateTexts };
}
