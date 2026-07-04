// Phase-7 Move 6 — pre-fetch ranking evaluation.
//
// Frozen comparison of selection strategies (A Phase-6 order, B random, C URL/
// title heuristic, D Phase-7 ranker, E ranker + source profile) over a labelled
// candidate set. Proves the ranker beats unranked/random BEFORE any live fetch.

import type { CommercialRelevanceFeatures } from "./features";
import { rankCandidate, type SourceRankingProfile } from "./ranker";

export interface LabelledCandidate {
  features: CommercialRelevanceFeatures;
  relevant: boolean; // ground truth: does the body contain an award/appointment/bidder relationship?
  phase6Order: number; // original Phase-6 selection index
}

export type Strategy = "phase6_order" | "random" | "url_title_heuristic" | "phase7_ranker" | "ranker_plus_profile";

export interface StrategyResult {
  strategy: Strategy;
  order: string[]; // candidateIds in fetch order
  recallAt: Record<number, number>; // relevant found in top K / total relevant
  precisionAt: Record<number, number>;
  genericFalsePositiveRate: number; // top-10 that are corporate/about
}

function heuristicScore(f: CommercialRelevanceFeatures): number {
  const text = `${f.title ?? ""} ${f.url}`.toLowerCase();
  let s = 0;
  if (/award|contract|tender|epc|appointed|bidder/.test(text)) s += 5;
  if (/about|values|careers|partnership|invest/.test(text)) s -= 5;
  return s;
}

function evaluateOrder(strategy: Strategy, ordered: LabelledCandidate[], ks: number[]): StrategyResult {
  const totalRelevant = ordered.filter((c) => c.relevant).length || 1;
  const recallAt: Record<number, number> = {};
  const precisionAt: Record<number, number> = {};
  for (const k of ks) {
    const top = ordered.slice(0, k);
    const relevantInTop = top.filter((c) => c.relevant).length;
    recallAt[k] = Number((relevantInTop / totalRelevant).toFixed(3));
    precisionAt[k] = Number((relevantInTop / Math.min(k, ordered.length || 1)).toFixed(3));
  }
  // Generic FP over the FETCH-FIRST window (top-5): corporate/about/careers
  // pages that survived into the highest-priority band are the real failure.
  const fetchFirstN = Math.min(5, ordered.length || 1);
  const topFF = ordered.slice(0, fetchFirstN);
  const genericFP = topFF.filter((c) => !c.relevant && (c.features.structureSignals.likelyAboutPage || c.features.structureSignals.likelyCorporatePage || c.features.structureSignals.likelyCareersPage)).length / fetchFirstN;
  return { strategy, order: ordered.map((c) => c.features.candidateId), recallAt, precisionAt, genericFalsePositiveRate: Number(genericFP.toFixed(3)) };
}

// Deterministic pseudo-shuffle (no Math.random — seeded by candidateId hash).
function seededOrder(cands: LabelledCandidate[]): LabelledCandidate[] {
  const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  return [...cands].sort((a, b) => h(a.features.candidateId) - h(b.features.candidateId));
}

export function evaluateStrategies(candidates: LabelledCandidate[], ks: number[] = [10, 25, 50, 100], profile?: SourceRankingProfile): StrategyResult[] {
  const byPhase6 = [...candidates].sort((a, b) => a.phase6Order - b.phase6Order);
  const random = seededOrder(candidates);
  const heuristic = [...candidates].sort((a, b) => heuristicScore(b.features) - heuristicScore(a.features));
  const ranker = [...candidates].map((c) => ({ c, r: rankCandidate(c.features) })).sort((a, b) => b.r.totalScore - a.r.totalScore).map((x) => x.c);
  const rankerProfile = [...candidates].map((c) => ({ c, r: rankCandidate(c.features, profile) })).sort((a, b) => b.r.totalScore - a.r.totalScore).map((x) => x.c);

  return [
    evaluateOrder("phase6_order", byPhase6, ks),
    evaluateOrder("random", random, ks),
    evaluateOrder("url_title_heuristic", heuristic, ks),
    evaluateOrder("phase7_ranker", ranker, ks),
    evaluateOrder("ranker_plus_profile", rankerProfile, ks),
  ];
}

/** Does the Phase-7 ranker beat Phase-6 order AND random at the given K? */
export function rankerBeatsBaselines(results: StrategyResult[], k = 10): boolean {
  const get = (s: Strategy) => results.find((r) => r.strategy === s)!;
  const ranker = get("phase7_ranker").recallAt[k] ?? 0;
  return ranker >= (get("phase6_order").recallAt[k] ?? 0) && ranker >= (get("random").recallAt[k] ?? 0);
}
