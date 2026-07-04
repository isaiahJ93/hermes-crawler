// Phase-7 Move 5 — fetch-budget allocation.
//
// Allocates a bounded fetch budget to the highest-value candidates while
// preserving a controlled exploration lane so ranking mistakes stay detectable.
// No single high-volume sitemap may consume the whole budget (source-diversity
// floor). Reports unused budget + skipped candidates.

import type { CommercialRankResult, PriorityBand } from "./ranker";

export interface BudgetPolicy {
  totalBodies: number;
  exploitPct: number; // fetch_first + high
  mediumPct: number; // medium
  explorationPct: number; // exploration / under-sampled
  maxPerSource: number; // source-diversity floor
  maxDocuments?: number;
}

export function defaultBudgetPolicy(totalBodies: number, over: Partial<BudgetPolicy> = {}): BudgetPolicy {
  return { totalBodies, exploitPct: 0.7, mediumPct: 0.2, explorationPct: 0.1, maxPerSource: Math.max(3, Math.ceil(totalBodies * 0.4)), ...over };
}

export interface RankedCandidate extends CommercialRankResult {
  sourceId: string;
  candidateType: "article" | "document";
}

export interface Allocation {
  fetch: RankedCandidate[];
  skippedByBudget: RankedCandidate[];
  skippedByBand: RankedCandidate[]; // reject/defer
  bySource: Record<string, number>;
  laneCounts: { exploit: number; medium: number; exploration: number };
  unusedBudget: number;
}

const EXPLOIT_BANDS: PriorityBand[] = ["fetch_first", "high"];

/** Allocate the budget: 70% exploit / 20% medium / 10% exploration, with a
 *  per-source cap. reject/defer are never fetched. Deterministic. */
export function allocateBudget(candidates: RankedCandidate[], policy: BudgetPolicy): Allocation {
  const eligible = candidates.filter((c) => c.priorityBand !== "reject" && c.priorityBand !== "defer");
  const skippedByBand = candidates.filter((c) => c.priorityBand === "reject" || c.priorityBand === "defer");

  const exploitQuota = Math.round(policy.totalBodies * policy.exploitPct);
  const mediumQuota = Math.round(policy.totalBodies * policy.mediumPct);
  const explorationQuota = policy.totalBodies - exploitQuota - mediumQuota;

  const exploit = eligible.filter((c) => EXPLOIT_BANDS.includes(c.priorityBand)).sort((a, b) => b.totalScore - a.totalScore);
  const medium = eligible.filter((c) => c.priorityBand === "medium").sort((a, b) => b.totalScore - a.totalScore);
  const exploration = eligible.filter((c) => c.priorityBand === "exploration").sort((a, b) => a.candidateId.localeCompare(b.candidateId)); // unbiased order

  const fetch: RankedCandidate[] = [];
  const bySource: Record<string, number> = {};
  const laneCounts = { exploit: 0, medium: 0, exploration: 0 };

  const take = (pool: RankedCandidate[], quota: number, lane: keyof typeof laneCounts): void => {
    for (const c of pool) {
      if (laneCounts[lane] >= quota) break;
      if ((bySource[c.sourceId] ?? 0) >= policy.maxPerSource) continue; // source-diversity floor
      fetch.push(c);
      bySource[c.sourceId] = (bySource[c.sourceId] ?? 0) + 1;
      laneCounts[lane]++;
    }
  };
  take(exploit, exploitQuota, "exploit");
  take(medium, mediumQuota, "medium");
  take(exploration, explorationQuota, "exploration");

  // Backfill unused exploit/medium quota with the next-best eligible (still capped).
  const chosen = new Set(fetch.map((c) => c.candidateId));
  const remaining = policy.totalBodies - fetch.length;
  if (remaining > 0) {
    for (const c of [...exploit, ...medium].filter((c) => !chosen.has(c.candidateId))) {
      if (fetch.length >= policy.totalBodies) break;
      if ((bySource[c.sourceId] ?? 0) >= policy.maxPerSource) continue;
      fetch.push(c); chosen.add(c.candidateId); bySource[c.sourceId] = (bySource[c.sourceId] ?? 0) + 1;
    }
  }

  const fetchedIds = new Set(fetch.map((c) => c.candidateId));
  const skippedByBudget = eligible.filter((c) => !fetchedIds.has(c.candidateId));
  return { fetch, skippedByBudget, skippedByBand, bySource, laneCounts, unusedBudget: Math.max(0, policy.totalBodies - fetch.length) };
}
