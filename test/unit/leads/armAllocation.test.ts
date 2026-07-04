// Phase-8.1 Move 7 — distinct article evaluation arms tests.

import { describe, expect, it } from "vitest";
import { allocateArms, type AllocationCandidate } from "../../../src/leads/ranking/armAllocation";

function cand(i: number, sourceId = "s"): AllocationCandidate {
  return { candidateId: `c${i}`, sourceId, phase6Order: i, phase7Score: 100 - i, enrichedScore: (i * 7) % 100, enrichedProfileScore: (i * 13) % 100 };
}

describe("distinct article evaluation arms (Move 7)", () => {
  it("allocates 5 arms with ZERO cross-arm item overlap (the Phase-8 fix)", () => {
    const candidates = Array.from({ length: 50 }, (_, i) => cand(i));
    const result = allocateArms(candidates, 8);
    expect(result.valid).toBe(true);
    expect(result.overlapRate).toBe(0);
    expect(result.overlappingIds).toHaveLength(0);
    // Every arm got its equal budget (enough candidates).
    for (const arm of result.arms) expect(arm.candidateIds.length).toBe(8);
    // Union of arm ids has no duplicates.
    const all = result.arms.flatMap((a) => a.candidateIds);
    expect(new Set(all).size).toBe(all.length);
  });

  it("reports excluded (budget) + unused candidates", () => {
    const result = allocateArms(Array.from({ length: 50 }, (_, i) => cand(i)), 5);
    expect(result.arms.every((a) => a.candidateIds.length === 5)).toBe(true);
    expect(result.unusedCandidates).toBe(25); // 50 - 5*5
    expect(result.excludedIds.length).toBe(25);
  });

  it("handles a source-limited universe (fewer candidates than 5×budget)", () => {
    const result = allocateArms(Array.from({ length: 12 }, (_, i) => cand(i)), 5);
    expect(result.valid).toBe(true); // still zero overlap
    const total = result.arms.reduce((a, arm) => a + arm.candidateIds.length, 0);
    expect(total).toBe(12); // all allocated, disjoint
  });

  it("records per-source distribution per arm (stratification visibility)", () => {
    const candidates = [...Array.from({ length: 10 }, (_, i) => cand(i, "s1")), ...Array.from({ length: 10 }, (_, i) => cand(i + 10, "s2"))];
    const result = allocateArms(candidates, 4);
    for (const arm of result.arms) expect(Object.keys(arm.bySource).length).toBeGreaterThan(0);
  });
});
