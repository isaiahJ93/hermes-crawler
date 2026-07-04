// Phase-8 Move 4 — enriched ranker v2 + Move 5 enrichment economics.
//
// Uses enriched metadata (title/heading/JSON-LD/date/doc-links + index quality +
// conflict penalty) to separate award/appointment/procurement content BEFORE full
// fetch — the fix for the Phase-7 medium-band collapse. Ranking still controls
// fetch ORDER only; the Phase-7 score is retained alongside the enriched score
// for a fair before/after comparison. No downstream threshold changes.

import type { CandidateInput } from "./features";
import { computeFeatures } from "./features";
import { rankCandidate, type CommercialRankResult, type SourceRankingProfile } from "./ranker";
import type { CandidateMetadataEnvelope } from "./metadataEnrichment";
import { bestTitle } from "./metadataEnrichment";

export const ENRICHED_RANKER_VERSION = "commercial-ranker-v2.0";

// High-value combinations that lift a candidate; weak combos stay weak.
const HIGH_VALUE_COMBOS: Array<{ a: RegExp; b: RegExp; label: string; boost: number }> = [
  { a: /\bproject\b/i, b: /\bawarded?\b/i, label: "project+awarded", boost: 4 },
  { a: /\bbuyer|authority|ADNOC|EWEC|DEWA|RCU|Mubadala\b/i, b: /\bcontract\b/i, label: "buyer+contract", boost: 4 },
  { a: /\b(?:LLC|WLL|company|contracting)\b/i, b: /\bappointed?\b/i, label: "company+appointed", boost: 4 },
  { a: /\bproject|scheme\b/i, b: /\bEPC\b/i, label: "project+EPC", boost: 4 },
  { a: /\bproject|scheme\b/i, b: /\bconsultant\b/i, label: "project+consultant", boost: 3 },
  { a: /\btender\b/i, b: /\bresult\b/i, label: "tender+result", boost: 4 },
  { a: /\bbid\b/i, b: /\bshortlisted?\b/i, label: "bid+shortlisted", boost: 3 },
  { a: /\bprequalif/i, b: /\bresult\b/i, label: "prequalification+result", boost: 3 },
  { a: /\bframework\b/i, b: /\bawarded?\b/i, label: "framework+award", boost: 3 },
  { a: /\bpackage\b/i, b: /\bcontractor\b/i, label: "package+contractor", boost: 3 },
  { a: /\blot\b/i, b: /\bwinner\b/i, label: "lot+winner", boost: 3 },
  { a: /\bprocurement\b/i, b: /\bplan\b/i, label: "procurement+plan", boost: 3 },
];
// Weak combos explicitly given NO boost (documented for auditability).
const WEAK_COMBOS = ["company+partnership", "company+invests", "company+innovation", "project+supports", "project+collaboration"];

export interface EnrichedRankResult {
  candidateId: string;
  phase7Score: number; // un-enriched score (retained for comparison)
  phase7Band: string;
  enrichedScore: number;
  enrichedBand: string;
  bandMovement: "up" | "down" | "same";
  enrichedReasons: string[];
  highValueCombos: string[];
  metadataPenalty: number;
  rankerVersion: string;
}

export interface EnrichedRankInput {
  base: CandidateInput; // original Phase-7 candidate (may have no title)
  envelope?: CandidateMetadataEnvelope; // enrichment result, if any
  indexTitle?: string;
  indexQualityRank?: number; // 0..5 from IndexQualityAssessment
  metadataConflict?: boolean;
  profile?: SourceRankingProfile;
}

const BAND_ORDER = ["reject", "defer", "exploration", "medium", "high", "fetch_first"];

/** Rank with enrichment. Computes the Phase-7 (un-enriched) score first, then
 *  re-computes using the best available enriched title/heading + combos. */
export function rankEnriched(input: EnrichedRankInput): EnrichedRankResult {
  // Phase-7 baseline (original features, possibly title-less).
  const phase7 = rankCandidate(computeFeatures(input.base), input.profile);

  // Build the enriched candidate: inject the best title + heading + date.
  const enrichedTitle = input.envelope ? bestTitle(input.envelope, input.indexTitle).title : input.indexTitle;
  const enrichedBase: CandidateInput = {
    ...input.base,
    title: enrichedTitle ?? input.base.title,
    teaser: input.envelope?.description ?? input.envelope?.openGraphDescription ?? input.base.teaser,
    publishedAt: input.envelope?.publishedAt ?? input.base.publishedAt,
  };
  const enriched: CommercialRankResult = rankCandidate(computeFeatures(enrichedBase), input.profile);

  // High-value combinations over the enriched text.
  const comboText = `${enrichedTitle ?? ""} ${input.envelope?.heading ?? ""} ${input.envelope?.jsonLdHeadline ?? ""}`;
  const highValueCombos: string[] = [];
  let comboBoost = 0;
  for (const combo of HIGH_VALUE_COMBOS) {
    if (combo.a.test(comboText) && combo.b.test(comboText)) { highValueCombos.push(combo.label); comboBoost += combo.boost; }
  }

  // Penalties: metadata conflict, shell, enrichment failure, low index quality.
  let metadataPenalty = 0;
  const enrichedReasons: string[] = [...enriched.reasons];
  if (input.metadataConflict) { metadataPenalty -= 3; enrichedReasons.push("metadata conflict (review)"); }
  if (input.envelope?.quality === "shell") { metadataPenalty -= 6; enrichedReasons.push("shell page"); }
  if (input.envelope?.quality === "blocked") { metadataPenalty -= 4; enrichedReasons.push("blocked/paywall"); }
  if (input.envelope?.quality === "failed") { metadataPenalty -= 2; enrichedReasons.push("enrichment failed"); }
  if (input.indexQualityRank !== undefined && input.indexQualityRank <= 2) metadataPenalty -= 1;
  if (highValueCombos.length) enrichedReasons.push(`high-value combos: ${highValueCombos.join(", ")}`);

  const enrichedScore = Number((enriched.totalScore + comboBoost + metadataPenalty).toFixed(2));
  const enrichedBand = rebandForScore(enrichedScore, enriched.priorityBand);
  const movement = BAND_ORDER.indexOf(enrichedBand) - BAND_ORDER.indexOf(phase7.priorityBand);

  return {
    candidateId: input.base.candidateId,
    phase7Score: phase7.totalScore, phase7Band: phase7.priorityBand,
    enrichedScore, enrichedBand,
    bandMovement: movement > 0 ? "up" : movement < 0 ? "down" : "same",
    enrichedReasons, highValueCombos, metadataPenalty,
    rankerVersion: ENRICHED_RANKER_VERSION,
  };
}

// Re-band with the enriched score, but never override a hard reject (careers).
function rebandForScore(score: number, originalBand: string): string {
  if (originalBand === "reject") return "reject";
  if (score >= 18) return "fetch_first";
  if (score >= 10) return "high";
  if (score >= 4) return "medium";
  if (score >= 0) return "exploration";
  if (score >= -6) return "defer";
  return "reject";
}

export function weakCombosDocumented(): string[] { return WEAK_COMBOS; }

// ── Move 5 — metadata enrichment economics ──────────────────────────────────

export interface EnrichmentEconomics {
  candidatesEnriched: number;
  successfulEnvelopes: number;
  titleCoverageBefore: number;
  titleCoverageAfter: number;
  headingCoverageAfter: number;
  dateCoverageAfter: number;
  totalEnrichBytes: number;
  totalEnrichLatencyMs: number;
  bandMovementUp: number;
  mediumBandBefore: number;
  mediumBandAfter: number;
  fullBodyFetchesAvoided: number; // shell/blocked candidates NOT full-fetched
  avgEnrichBytesPerCandidate: number;
  // Cost/yield (filled once bodies/edges are known downstream).
  relevantBodiesGained?: number;
  costPerAdditionalRelevantBody?: number;
}

export function computeEconomics(input: {
  results: EnrichedRankResult[];
  envelopes: CandidateMetadataEnvelope[];
  titleBeforeCount: number;
  totalCandidates: number;
}): EnrichmentEconomics {
  const env = input.envelopes;
  const successful = env.filter((e) => e.quality === "rich" || e.quality === "usable");
  const titleAfter = env.filter((e) => e.title || e.jsonLdHeadline || e.openGraphTitle).length;
  const heading = env.filter((e) => e.heading).length;
  const dated = env.filter((e) => e.publishedAt).length;
  const mediumBefore = input.results.filter((r) => r.phase7Band === "medium").length;
  const mediumAfter = input.results.filter((r) => r.enrichedBand === "medium").length;
  const bytes = env.reduce((a, e) => a + e.bytesRead, 0);
  return {
    candidatesEnriched: env.length,
    successfulEnvelopes: successful.length,
    titleCoverageBefore: input.totalCandidates ? Number((input.titleBeforeCount / input.totalCandidates).toFixed(3)) : 0,
    titleCoverageAfter: env.length ? Number((titleAfter / env.length).toFixed(3)) : 0,
    headingCoverageAfter: env.length ? Number((heading / env.length).toFixed(3)) : 0,
    dateCoverageAfter: env.length ? Number((dated / env.length).toFixed(3)) : 0,
    totalEnrichBytes: bytes,
    totalEnrichLatencyMs: env.reduce((a, e) => a + e.latencyMs, 0),
    bandMovementUp: input.results.filter((r) => r.bandMovement === "up").length,
    mediumBandBefore: mediumBefore, mediumBandAfter: mediumAfter,
    fullBodyFetchesAvoided: env.filter((e) => e.quality === "shell" || e.quality === "blocked").length,
    avgEnrichBytesPerCandidate: env.length ? Math.round(bytes / env.length) : 0,
  };
}
