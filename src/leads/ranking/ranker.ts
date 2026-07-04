// Phase-7 Move 3 — deterministic ranking engine v1 + Move 4 source profiles.
//
// Ranks article/document candidates BEFORE fetch using explainable, versioned
// rules. Ranking decides FETCH PRIORITY ONLY — it never creates a relationship,
// never creates a lead, and never alters downstream evidence acceptance or
// promotion thresholds. No opaque model scalar: every score has visible
// components + reasons.

import type { CommercialRelevanceFeatures } from "./features";
import { preFetchVocabScore } from "./features";

export const RANKER_VERSION = "commercial-ranker-v1.0";

export type PriorityBand = "fetch_first" | "high" | "medium" | "exploration" | "defer" | "reject";

export interface CommercialRankResult {
  candidateId: string;
  totalScore: number;
  priorityBand: PriorityBand;
  componentScores: {
    lexical: number; entity: number; sourceAuthority: number; temporal: number;
    structure: number; historicalYield: number; negativePenalty: number; duplicatePenalty: number;
  };
  reasons: string[];
  negativeReasons: string[];
  expectedRelationshipTypes: string[];
  expectedCommercialValue: string[];
  confidence: number;
  rankerVersion: string;
}

export interface SourceRankingProfile {
  sourceId: string;
  positivePathPatterns: string[];
  negativePathPatterns: string[];
  positiveTitlePatterns: string[];
  negativeTitlePatterns: string[];
  preferredCategories: string[];
  lowValueCategories: string[];
  preferredDocumentTypes: string[];
  sourceSpecificTerms: Record<string, number>;
  dateWindowDays?: number;
  sourceAuthorityWeight: number;
  historicYieldWeight: number;
  explorationRate: number;
}

export function defaultSourceProfile(sourceId: string, over: Partial<SourceRankingProfile> = {}): SourceRankingProfile {
  return {
    sourceId,
    positivePathPatterns: ["/news", "/media", "/press", "/tender", "/award", "/procurement"],
    negativePathPatterns: ["/about", "/careers", "/values", "/csr", "/sustainability", "/governance"],
    positiveTitlePatterns: ["award", "contract", "appointed", "epc", "tender", "bidder"],
    negativeTitlePatterns: ["partnership", "invest", "vision", "values", "csr"],
    preferredCategories: ["projects", "procurement", "awards"],
    lowValueCategories: ["corporate", "csr", "people"],
    preferredDocumentTypes: ["pdf", "xlsx"],
    sourceSpecificTerms: {},
    sourceAuthorityWeight: 1,
    historicYieldWeight: 1,
    explorationRate: 0.1,
    ...over,
  };
}

const AUTHORITY_SCORE: Record<string, number> = { portal_sourced: 6, document_sourced: 5, developer: 4, government: 6, inferred_from_similar: 2, operator_assumed: 1 };

function matchAny(patterns: string[], text: string): boolean { return patterns.some((p) => new RegExp(p, "i").test(text)); }

/** Rank a candidate. Deterministic; reproducible from the features + profile. */
export function rankCandidate(features: CommercialRelevanceFeatures, profile?: SourceRankingProfile): CommercialRankResult {
  const reasons: string[] = [];
  const negativeReasons: string[] = [];
  const expectedRelationshipTypes: string[] = [];

  // Lexical: positive vocab minus negative vocab (pre-fetch text).
  const vocab = preFetchVocabScore(features);
  let lexical = vocab.positive;
  const negativePenalty = vocab.negative; // already negative
  const posClasses = [...features.lexicalSignals.awardTerms, ...features.lexicalSignals.epcTerms, ...features.lexicalSignals.consultantTerms, ...features.lexicalSignals.tenderTerms, ...features.lexicalSignals.bidderTerms];
  if (posClasses.length) reasons.push(`commercial signals: ${[...new Set(posClasses)].join(", ")}`);
  if (features.lexicalSignals.negativeTerms.length) negativeReasons.push(`negative signals: ${[...new Set(features.lexicalSignals.negativeTerms)].join(", ")}`);

  // Entity: exact known buyer/project/company matches boost priority.
  const entityHits = features.entitySignals.knownBuyerIds.length + features.entitySignals.knownProjectIds.length + features.entitySignals.knownCompanyIds.length + features.entitySignals.knownEpcIds.length;
  const entity = entityHits * 4;
  if (entityHits) reasons.push(`${entityHits} known-entity match(es)`);

  // Source authority.
  const sourceAuthority = (AUTHORITY_SCORE[features.sourceAuthority] ?? 2) * (profile?.sourceAuthorityWeight ?? 1);

  // Temporal: within window good; stale decays.
  let temporal = 0;
  if (features.temporalSignals.ageDays !== undefined) {
    if (!features.temporalSignals.withinMissionWindow) { temporal = -4; negativeReasons.push(`stale (${features.temporalSignals.ageDays}d)`); }
    else if (features.temporalSignals.ageDays < 90) { temporal = 3; reasons.push("recent"); }
    else if (features.temporalSignals.ageDays < 365) temporal = 1;
  }

  // Structure: award notice / bid result / procurement plan / PDF/XLSX boost;
  // corporate/about/careers penalise hard.
  let structure = 0;
  const s = features.structureSignals;
  if (s.likelyAwardNotice) { structure += 6; expectedRelationshipTypes.push("AWARDED_CONTRACT_FOR"); reasons.push("likely award notice"); }
  if (s.likelyBidResult) { structure += 5; expectedRelationshipTypes.push("BID_FOR", "PREQUALIFIED_FOR"); }
  if (s.likelyProcurementPlan) { structure += 5; expectedRelationshipTypes.push("ISSUED_TENDER"); }
  if (s.likelyPdf || s.likelySpreadsheet) { structure += 3; reasons.push("structured document (PDF/spreadsheet)"); }
  if (s.likelyPressRelease) structure += 1;
  if (s.likelyAboutPage) { structure -= 8; negativeReasons.push("about/values page"); }
  if (s.likelyCareersPage) { structure -= 9; negativeReasons.push("careers page"); }
  if (s.likelyCorporatePage) { structure -= 5; negativeReasons.push("corporate page"); }

  // Historical yield of the source (if known).
  const historicalYield = (features.sourceHistoricalYield ?? 0) * (profile?.historicYieldWeight ?? 1);

  // Duplicate / already-fetched penalty.
  let duplicatePenalty = 0;
  if (features.priorSignals.duplicateKnown) { duplicatePenalty -= 10; negativeReasons.push("known duplicate"); }
  if (features.priorSignals.fetchedPreviously && features.priorSignals.priorBodyRelevant === false) { duplicatePenalty -= 6; negativeReasons.push("previously fetched, was irrelevant"); }

  // Source-profile path/title adjustments.
  if (profile) {
    if (matchAny(profile.positivePathPatterns, features.url)) { structure += 2; reasons.push("source-preferred path"); }
    if (matchAny(profile.negativePathPatterns, features.url)) { structure -= 4; negativeReasons.push("source-low-value path"); }
    if (features.title && matchAny(profile.positiveTitlePatterns, features.title)) lexical += 2;
    if (features.title && matchAny(profile.negativeTitlePatterns, features.title)) lexical -= 2;
  }
  void lexical;

  const totalScore = lexical + entity + sourceAuthority + temporal + structure + historicalYield + negativePenalty + duplicatePenalty;
  const priorityBand = bandFor(totalScore, s);
  const expectedCommercialValue = expectedRelationshipTypes.length ? ["evidence-backed relationship candidate"] : posClasses.length ? ["possible commercial signal — verify in body"] : [];

  return {
    candidateId: features.candidateId,
    totalScore: Number(totalScore.toFixed(2)),
    priorityBand,
    componentScores: { lexical: Number(lexical.toFixed(2)), entity, sourceAuthority: Number(sourceAuthority.toFixed(2)), temporal, structure, historicalYield: Number(historicalYield.toFixed(2)), negativePenalty, duplicatePenalty },
    reasons, negativeReasons,
    expectedRelationshipTypes: [...new Set(expectedRelationshipTypes)],
    expectedCommercialValue,
    confidence: Math.min(0.9, 0.4 + (posClasses.length + entityHits) * 0.1),
    rankerVersion: RANKER_VERSION,
  };
}

function bandFor(score: number, s: CommercialRelevanceFeatures["structureSignals"]): PriorityBand {
  // Hard reject: careers pages are never worth fetching for commercial intel.
  if (s.likelyCareersPage) return "reject";
  if (score >= 18) return "fetch_first";
  if (score >= 10) return "high";
  if (score >= 4) return "medium";
  if (score >= 0) return "exploration";
  if (score >= -6) return "defer";
  return "reject";
}

/** Rank a batch; returns candidates in descending fetch priority (stable). */
export function rankBatch(items: Array<{ features: CommercialRelevanceFeatures; profile?: SourceRankingProfile }>): CommercialRankResult[] {
  return items.map((i) => rankCandidate(i.features, i.profile)).sort((a, b) => b.totalScore - a.totalScore || a.candidateId.localeCompare(b.candidateId));
}
