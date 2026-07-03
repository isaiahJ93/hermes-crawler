/**
 * Field-level provenance model (Phase 5 WS14). Every material field is traceable
 * to an exact evidence span, and conflicting values are PRESERVED and ranked —
 * never silently overwritten. This is what lets downstream Hermes reasoning see
 * where a fact came from and whether sources disagree.
 */
import { createHash } from "node:crypto";
import type { FieldEvidence, ResolvedField, EvidenceStatus } from "./types";

export function evidenceHash(text: string): string {
  return createHash("sha256").update(text.replace(/\s+/g, " ").trim().toLowerCase()).digest("hex").slice(0, 32);
}

export interface MakeEvidenceInput {
  fieldPath: string;
  value: unknown;
  sourceUrl: string;
  evidenceText: string;
  extractor: string;
  extractionRoute: string;
  crawlTimestamp: string;
  confidence: number;
  canonicalUrl?: string;
  pageType?: string;
  sectionHeading?: string;
  domLocatorOrBlockId?: string;
}

export function makeEvidence(i: MakeEvidenceInput): FieldEvidence {
  return {
    fieldPath: i.fieldPath,
    value: i.value,
    sourceUrl: i.sourceUrl,
    canonicalUrl: i.canonicalUrl,
    pageType: i.pageType,
    sectionHeading: i.sectionHeading,
    evidenceText: i.evidenceText.slice(0, 2000),
    evidenceHash: evidenceHash(i.evidenceText),
    domLocatorOrBlockId: i.domLocatorOrBlockId,
    crawlTimestamp: i.crawlTimestamp,
    extractionRoute: i.extractionRoute,
    extractor: i.extractor,
    confidence: i.confidence,
    firstSeenAt: i.crawlTimestamp,
    lastSeenAt: i.crawlTimestamp,
    version: 1,
    status: "current",
  };
}

/** Source-authority weight for ranking conflicting candidates (deterministic). */
const AUTHORITY: Record<string, number> = {
  jsonld: 1.0,
  microdata: 0.9,
  "meta:og": 0.85,
  api: 1.0,
  adapter: 1.0,
  "regex:email": 0.7,
  "regex:phone": 0.6,
  heuristic: 0.5,
  llm: 0.4, // an LLM assertion never outranks concrete evidence
};

function rankScore(e: FieldEvidence): number {
  const auth = AUTHORITY[e.extractor.split(":")[0] === "regex" ? e.extractor : e.extractor] ?? AUTHORITY[e.extractor.split(":")[0]!] ?? 0.5;
  const t = Date.parse(e.lastSeenAt);
  const freshness = Number.isFinite(t) ? t / 1e13 : 0; // small tiebreaker toward newer
  return e.confidence * 0.6 + auth * 0.4 + freshness * 0.001;
}

const norm = (v: unknown): string => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Resolve a field from all its candidate evidences. Distinct values ⇒ conflicting
 * (all preserved, ranked). Same value from multiple sources ⇒ confirmed (higher
 * confidence). The best-ranked candidate becomes the current value.
 */
export function resolveField<T = unknown>(fieldPath: string, candidates: FieldEvidence[]): ResolvedField<T> {
  if (candidates.length === 0) return { fieldPath, candidates: [], conflicting: false, status: "unverified" };
  const ranked = [...candidates].sort((a, b) => rankScore(b) - rankScore(a));
  const distinctValues = new Set(ranked.map(c => norm(c.value)));
  const conflicting = distinctValues.size > 1;
  const status: EvidenceStatus = conflicting ? "conflicting" : "current";
  for (const c of ranked) c.status = conflicting && norm(c.value) !== norm(ranked[0]!.value) ? "superseded" : status;
  return { fieldPath, value: ranked[0]!.value as T, candidates: ranked, conflicting, status };
}

/**
 * Provenance store: accumulate evidence across pages/crawls, merge identical spans
 * (updating lastSeen/version), and expose resolved fields. In-memory here; the
 * intelligence DB (WS16) can back it in production. The crawler core never holds
 * these records.
 */
export class ProvenanceStore {
  private byField = new Map<string, FieldEvidence[]>();

  add(e: FieldEvidence): void {
    const arr = this.byField.get(e.fieldPath) ?? [];
    // Same value from the same source+span ⇒ re-confirmation: bump lastSeen/version.
    const existing = arr.find(x => x.evidenceHash === e.evidenceHash && norm(x.value) === norm(e.value));
    if (existing) {
      existing.lastSeenAt = e.crawlTimestamp;
      existing.version += 1;
      existing.confidence = Math.max(existing.confidence, e.confidence);
    } else {
      arr.push(e);
    }
    this.byField.set(e.fieldPath, arr);
  }

  resolve<T = unknown>(fieldPath: string): ResolvedField<T> {
    return resolveField<T>(fieldPath, this.byField.get(fieldPath) ?? []);
  }

  /** All fields that currently hold conflicting candidate values. */
  conflicts(): ResolvedField[] {
    return [...this.byField.keys()].map(f => this.resolve(f)).filter(r => r.conflicting);
  }

  allEvidence(): FieldEvidence[] {
    return [...this.byField.values()].flat();
  }

  /** Fraction of material fields that have at least one evidence span (WS: 100% target). */
  provenanceCoverage(materialFields: string[]): number {
    if (materialFields.length === 0) return 1;
    const covered = materialFields.filter(f => (this.byField.get(f)?.length ?? 0) > 0).length;
    return covered / materialFields.length;
  }
}
