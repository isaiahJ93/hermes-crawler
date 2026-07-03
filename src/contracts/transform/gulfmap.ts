// M2 transformer — Gulf Evidence Map v0.1 (Output B CSV) → RequirementPackage(s).
//
// PURE MAPPING from the founder-reviewed research CSV
// (~/tenderready/lib/evidence-maps/gulf-general.source.csv) plus a REVERIFICATION
// map produced by scripts/reverify-sources.ts (live crawler probes of every
// unique source_url — D5: Hermes Crawler is the primary backend).
//
// Honesty rules baked in:
//  - exactSourceWording is ALWAYS "UNKNOWN": the CSV never captured verbatim
//    wording. Enriching it is Analyst (M5) work, not a transformer's.
//  - retrievalTier comes ONLY from the live reverification: a URL with no
//    reverification entry is a hard error, never a silent default.
//  - required_level=mandatory becomes a mandatory_gate ONLY when the source tier
//    is buyer-backed (P1) AND the source is retrievable now (dual-axis). A
//    mandatory row that fails either test is DEMOTED to common_expectation with
//    a gate_promotion HumanReviewQueue item — the WS2.5 promotion path.
//  - UNKNOWN cells stay the literal "UNKNOWN"; nothing is invented.

import type { RequirementCategory, RequirementLayer, RetrievalTier } from "../enums";
import { GATE_CAPABLE_RETRIEVAL, UNKNOWN } from "../enums";
import { isSourceBacked, type RequirementKind, type SourceTier } from "../ws1-mirror";
import type { ChangeEntry, HumanReviewItem, Requirement, RequirementPackage } from "../types";
import { slugify } from "./opportunity";

// ── CSV (RFC-4180-ish: quotes, embedded commas/newlines) ────────────────────

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    if (row.some((c) => c !== "")) rows.push(row);
  }
  const header = rows[0];
  if (!header) return [];
  return rows.slice(1).map((cells) =>
    Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""])),
  );
}

// ── Deterministic mapping tables (complete over the CSV's actual vocabulary) ─

// source_type → SourceTier. Only PURELY buyer-owned sources are buyer-backed;
// government/regulator/program sources evidence the INSTRUMENT, not the buyer's
// demand — as buyer-requirement claims they are inferences (WS2 discipline:
// secondary sources must be re-verified on the buyer's own portal before they
// can back a mandatory_gate).
const SOURCE_TIER_BY_TYPE: Record<string, SourceTier> = {
  "Official buyer portal": "portal_sourced",
  "Official buyer PDF": "document_sourced",
  "Official buyer registration form": "document_sourced",
  "Official buyer and certification-body sources": "inferred_from_similar", // mixed — not purely buyer-backed
  "Official government PDF": "inferred_from_similar",
  "Official government portal": "inferred_from_similar",
  "Official government service page": "inferred_from_similar",
  "Official program-owner PDF": "inferred_from_similar",
  "Official program-owner webpage": "inferred_from_similar",
  "Official regulator PDF": "inferred_from_similar",
  "Official regulator and buyer PDFs": "inferred_from_similar", // mixed
  "Official regulator technical guideline": "inferred_from_similar",
  "Official regulator webpage": "inferred_from_similar",
  "Credible legal analysis": "inferred_from_similar",
  "Platform caveat": "operator_assumed", // Vaultry's own internal caveat rows
};

const CATEGORY_BY_EVIDENCE_CATEGORY: Record<string, RequirementCategory> = {
  "Buyer portal registration / prequalification": "form",
  "Buyer-pack / evidence-index controls": "other",
  "Company / legal entity": "legal",
  "Environmental / waste": "hse", // the E in HSE
  "Equipment / fleet / technical": "technical",
  "Financial / tax / admin": "financial",
  "HSE / safety management": "hse",
  "ISO / quality / management systems": "certification",
  "Insurance / bonds": "bond_guarantee",
  "Lifting / testing / calibration": "technical",
  "Monthly evidence-maintenance records": "other",
  "Project references / capability": "experience",
  "Subcontractor / supply-chain controls": "commercial",
  "UAE ICV / local content": "local_content",
  "Workforce / training / labour compliance": "other",
};

const CONFIDENCE_BY_LABEL: Record<string, number> = {
  high: 0.9,
  medium: 0.6,
  low: 0.3,
};

function layerOf(row: Record<string, string>): RequirementLayer {
  if (row.required_level === "project-specific") return "project_specific";
  const env = (row.buyer_environment ?? "").toLowerCase();
  if (env.includes("registration")) return "portal_registration";
  if (env.includes("prequal")) return "prequalification";
  return "buyer_wide";
}

function buyerIdOf(row: Record<string, string>): string {
  const program = row.buyer_or_program ?? "";
  // ADNOC-program rows belong to the WS1 buyer profile; everything else stays in
  // the Gulf-general template bucket (multi-buyer environment evidence).
  return /\badnoc\b/i.test(program) ? "buyer.adnoc.general" : "buyer.gulf.general";
}

export interface ReverifyEntry {
  retrievalTier: RetrievalTier;
  fetchedAt: string;
  httpStatus?: number;
  blockSignature?: string;
  note?: string;
}

export type ReverifyMap = Record<string, ReverifyEntry>;

export interface GulfMapTransformOptions {
  jobId: string;
  /** date_researched fallback if a row's own cell is empty. */
  defaultResearchedAt?: string;
}

export function transformGulfMap(
  csvText: string,
  reverify: ReverifyMap,
  opts: GulfMapTransformOptions,
): RequirementPackage[] {
  const rows = parseCsv(csvText);
  const missing = new Set<string>();
  for (const row of rows) {
    const url = (row.source_url ?? "").trim();
    if (url && !reverify[url]) missing.add(url);
  }
  if (missing.size > 0) {
    // Fail loud — a defaulted retrieval tier would be a fabricated fact.
    throw new Error(
      `reverification map missing ${missing.size} source_url(s):\n${[...missing].join("\n")}`,
    );
  }

  const byBuyer = new Map<string, { reqs: Requirement[]; queue: HumanReviewItem[] }>();

  rows.forEach((row, idx) => {
    const url = (row.source_url ?? "").trim();
    const probe = reverify[url];
    if (!probe) throw new Error(`no reverification entry for row ${idx}`);
    const sourceType = row.source_type ?? "";
    const sourceTier = SOURCE_TIER_BY_TYPE[sourceType];
    if (!sourceTier) throw new Error(`unmapped source_type "${sourceType}" (row ${idx})`);
    const category = CATEGORY_BY_EVIDENCE_CATEGORY[row.evidence_category ?? ""];
    if (!category) throw new Error(`unmapped evidence_category "${row.evidence_category}" (row ${idx})`);

    const buyerId = buyerIdOf(row);
    const researchedAt = row.date_researched || opts.defaultResearchedAt || probe.fetchedAt;
    const retrievable = GATE_CAPABLE_RETRIEVAL.includes(probe.retrievalTier);
    const blockedish = !retrievable;

    // Strength derivation — P1/P5-conservative, demote-never-promote.
    const wantsGate = row.required_level === "mandatory";
    let strength: RequirementKind;
    if (category === "local_content") {
      strength = wantsGate && isSourceBacked(sourceTier) && retrievable
        ? "mandatory_gate"
        : "competitive_advantage"; // P5: ICV/iktva default home
    } else if (wantsGate && isSourceBacked(sourceTier) && retrievable) {
      strength = "mandatory_gate";
    } else {
      strength = "common_expectation";
    }
    const demoted = wantsGate && strength !== "mandatory_gate";

    const requirementId = `req.gulf_general.${String(idx + 1).padStart(3, "0")}.${slugify(row.document_or_evidence ?? "row")}`;
    const changeHistory: ChangeEntry[] = [];
    if (demoted) {
      changeHistory.push({
        at: probe.fetchedAt,
        cause: "source_page_changed",
        field: "requirementStrength",
        previousValue: "mandatory (map v0.1 label)",
        newValue: strength,
        evidenceRef: probe.blockSignature ?? `source_type=${sourceType} sourceTier=${sourceTier}`,
      });
    }

    const humanReviewRequired = blockedish || demoted;
    const notesParts = [
      row.description,
      row.notes,
      `buyer_or_program: ${row.buyer_or_program}`,
      `map_required_level: ${row.required_level}`,
      `source_name: ${row.source_name || UNKNOWN}; source_date: ${row.source_date || UNKNOWN}`,
      probe.note ? `reverify: ${probe.note}` : "",
    ].filter((s) => s && s.trim() !== "");

    const req: Requirement = {
      requirementId,
      buyerId,
      requirementLayer: layerOf(row),
      requirementCategory: category,
      requirementStrength: strength,
      applicability: {
        jurisdiction: "UAE", // CSV country column is uniformly UAE (asserted below)
        sector: row.vertical || undefined,
      },
      requiredEvidenceType: row.document_or_evidence || UNKNOWN,
      ...(row.expiry_applicable === "yes" && row.typical_expiry_or_renewal_period
        ? { validityRule: row.typical_expiry_or_renewal_period }
        : {}),
      exactSourceWording: UNKNOWN, // never captured in the CSV — Analyst work, not transformer work
      sourceUrl: url,
      sourceTier,
      retrievalTier: probe.retrievalTier,
      confidence: CONFIDENCE_BY_LABEL[row.source_confidence ?? ""] ?? 0.3,
      verificationStatus: retrievable ? "verified" : "unverified",
      humanReviewRequired,
      firstSeenAt: researchedAt,
      lastConfirmedAt: retrievable ? probe.fetchedAt : researchedAt,
      changeHistory,
      notes: notesParts.join(" | "),
    };
    if (row.country !== "UAE") {
      throw new Error(`unexpected country "${row.country}" (row ${idx}) — jurisdiction mapping only covers UAE`);
    }

    const bucket = byBuyer.get(buyerId) ?? { reqs: [], queue: [] };
    bucket.reqs.push(req);
    if (humanReviewRequired) {
      bucket.queue.push({
        queueId: `q.${requirementId}`,
        kind: blockedish ? "blocked_source" : "gate_promotion",
        refId: requirementId,
        checklist: blockedish
          ? [
              `Confirm "${req.requiredEvidenceType}" on the source (${url}) — the crawler currently cannot retrieve it (${probe.blockSignature ?? probe.retrievalTier}).`,
              "If confirmed, record who/when/evidence and re-tier the requirement (logged re-tier event).",
            ]
          : [
              `Map v0.1 labels "${req.requiredEvidenceType}" mandatory, but its backing (${sourceType} → ${sourceTier}) cannot support a mandatory_gate under P1.`,
              "To promote: confirm the requirement on the buyer's own portal/document, record sourceRef, then re-tier (WS2.5 promotion path).",
            ],
        source: {
          sourceUrl: url,
          retrievalTier: probe.retrievalTier,
          sourceTier,
          fetchedAt: probe.fetchedAt,
          ...(probe.blockSignature ? { blockSignature: probe.blockSignature } : {}),
        },
        createdAt: probe.fetchedAt,
      });
    }
    byBuyer.set(buyerId, bucket);
  });

  const packages: RequirementPackage[] = [];
  for (const [buyerId, { reqs, queue }] of byBuyer) {
    const summary: Record<SourceTier, number> = {
      portal_sourced: 0,
      document_sourced: 0,
      inferred_from_similar: 0,
      operator_assumed: 0,
    };
    for (const r of reqs) summary[r.sourceTier] += 1;
    packages.push({
      packageId: `pkg.${opts.jobId}.${buyerId.replace(/^buyer\./, "")}`,
      jobId: opts.jobId,
      buyerId,
      requirements: reqs,
      provenanceSummary: summary,
      humanReviewQueue: queue,
    });
  }
  return packages;
}
