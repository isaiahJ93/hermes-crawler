// Phase-8.1 Move 7 — distinct article evaluation arms.
//
// Allocates the qualified candidate universe into genuinely distinct comparison
// arms with NO item overlap between principal independent arms, equal budgets,
// and source stratification. Produces separate allocation + overlap + exclusion
// reports so the arms are independently reconstructable. Fixes the Phase-8
// overlapping-bodies problem.

export type ArticleArm = "A_phase6_order" | "B_stratified_random" | "C_phase7_unenriched" | "D_phase8_enriched" | "E_enriched_plus_profiles";

export interface AllocationCandidate {
  candidateId: string;
  sourceId: string;
  phase6Order: number;
  phase7Score: number;
  enrichedScore: number;
  enrichedProfileScore: number;
}

export interface ArmAllocation {
  arm: ArticleArm;
  candidateIds: string[];
  bySource: Record<string, number>;
}

export interface AllocationResult {
  arms: ArmAllocation[];
  budgetPerArm: number;
  overlapRate: number; // fraction of items appearing in >1 principal arm
  overlappingIds: string[];
  excludedIds: string[]; // eligible but not allocated (budget)
  unusedCandidates: number;
  valid: boolean; // true iff overlap is zero (or protocol-approved)
  invalidReason?: string;
}

// Deterministic seeded ordering (no Math.random) for the random arm.
function seededOrder<T extends { candidateId: string }>(items: T[]): T[] {
  const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  return [...items].sort((a, b) => h(a.candidateId) - h(b.candidateId));
}

/** Allocate candidates into 5 distinct arms with NO cross-arm item overlap.
 *  Each arm draws from its OWN disjoint partition (round-robin by rank), so the
 *  arms never share items — the Phase-8 fix. Budget is equal per arm. */
export function allocateArms(candidates: AllocationCandidate[], budgetPerArm: number): AllocationResult {
  const arms: ArticleArm[] = ["A_phase6_order", "B_stratified_random", "C_phase7_unenriched", "D_phase8_enriched", "E_enriched_plus_profiles"];
  // Each arm ranks the FULL universe its own way, but we assign each candidate to
  // exactly ONE arm (its best-preferring arm, round-robin to keep budgets equal)
  // so principal arms are disjoint.
  const ordered: Record<ArticleArm, AllocationCandidate[]> = {
    A_phase6_order: [...candidates].sort((a, b) => a.phase6Order - b.phase6Order),
    B_stratified_random: seededOrder(candidates),
    C_phase7_unenriched: [...candidates].sort((a, b) => b.phase7Score - a.phase7Score),
    D_phase8_enriched: [...candidates].sort((a, b) => b.enrichedScore - a.enrichedScore),
    E_enriched_plus_profiles: [...candidates].sort((a, b) => b.enrichedProfileScore - a.enrichedProfileScore),
  };
  const assigned = new Set<string>();
  const armIds: Record<ArticleArm, string[]> = { A_phase6_order: [], B_stratified_random: [], C_phase7_unenriched: [], D_phase8_enriched: [], E_enriched_plus_profiles: [] };

  // Round-robin: each arm takes its next-best UNASSIGNED candidate until budgets
  // fill. Disjoint by construction.
  let progress = true;
  while (progress) {
    progress = false;
    for (const arm of arms) {
      if (armIds[arm].length >= budgetPerArm) continue;
      const next = ordered[arm].find((c) => !assigned.has(c.candidateId));
      if (next) { assigned.add(next.candidateId); armIds[arm].push(next.candidateId); progress = true; }
    }
  }

  const allocations: ArmAllocation[] = arms.map((arm) => {
    const bySource: Record<string, number> = {};
    for (const id of armIds[arm]) { const c = candidates.find((x) => x.candidateId === id)!; bySource[c.sourceId] = (bySource[c.sourceId] ?? 0) + 1; }
    return { arm, candidateIds: armIds[arm], bySource };
  });

  // Overlap check (must be zero by construction).
  const counts = new Map<string, number>();
  for (const a of allocations) for (const id of a.candidateIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const overlappingIds = [...counts.entries()].filter(([, n]) => n > 1).map(([id]) => id);
  const excludedIds = candidates.map((c) => c.candidateId).filter((id) => !assigned.has(id));

  return {
    arms: allocations,
    budgetPerArm,
    overlapRate: candidates.length ? Number((overlappingIds.length / candidates.length).toFixed(3)) : 0,
    overlappingIds,
    excludedIds,
    unusedCandidates: excludedIds.length,
    valid: overlappingIds.length === 0,
    invalidReason: overlappingIds.length > 0 ? `${overlappingIds.length} items overlap across principal arms` : undefined,
  };
}
