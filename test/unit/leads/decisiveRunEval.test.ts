// Phase-8.1 Moves 15+16 — gold v6 ratification bundle + decisive-run eval.

import { describe, expect, it } from "vitest";
import { buildRatificationBundle, runDecisiveStage } from "../../../src/leads/ranking/decisiveRunEval";

describe("gold v6 ratification bundle (Move 15)", () => {
  it("bundles every staged case with rationale + evidence + regression consequence; does NOT assume ratification", () => {
    const b = buildRatificationBundle();
    expect(b.entries.length).toBeGreaterThan(0);
    expect(b.ratifiedCount).toBe(0); // all v6 staged
    expect(b.stagedCount).toBe(b.entries.length);
    expect(b.frozenBaseline).toMatch(/v5\.0.*immutable baseline/);
    expect(b.note).toMatch(/staged/);
    for (const e of b.entries) { expect(e.rationale.length).toBeGreaterThan(5); expect(e.regressionConsequence.length).toBeGreaterThan(5); }
  });
});

describe("production decisive-run eval (Move 16)", () => {
  it("1k / 5k stages: hidden-arm-overlap=0, identical-artifacts=0, deterministic, hard bars held", () => {
    for (const n of [1000, 5000]) {
      const r = runDecisiveStage(`stage-${n}`, n, { restartAt: Math.floor(n / 2) });
      expect(r.hiddenArmOverlap).toBe(0);
      expect(r.identicalPilotArtifacts).toBe(0);
      expect(r.duplicateBodies).toBe(0);
      expect(r.duplicateDocuments).toBe(0);
      expect(r.duplicateGraphEdges).toBe(0);
      expect(r.metadataOnlyRelationships).toBe(0);
      expect(r.winnerBidderConfusion).toBe(0);
      expect(r.lostCompletedWork).toBe(0);
      expect(r.armAllocationDeterministic).toBe(true);
      expect(r.ok).toBe(true);
    }
  });
});
