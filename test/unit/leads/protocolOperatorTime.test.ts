// Phase-8 Moves 9+10 — powered protocol + operator-time instrumentation.

import { describe, expect, it } from "vitest";
import { armMetrics, buildComparison, freezeProtocol, PROTOCOL_VERSION, type ArmOutcome } from "../../../src/leads/ranking/poweredProtocol";
import { computeOperatorEconomics, makeWorkRecord, type OperatorWorkRecord } from "../../../src/leads/output/operatorTime";

const NOW = "2026-07-05T18:00:00.000Z";

describe("powered evaluation protocol (Move 9)", () => {
  it("freezes the protocol with fixed arms, budgets, and pre-registered definitions", () => {
    const p = freezeProtocol(NOW);
    expect(p.protocolVersion).toBe(PROTOCOL_VERSION);
    expect(p.arms).toContain("phase8_enriched");
    expect(p.arms).toContain("ranked_documents");
    expect(p.definitions.edgeAcceptance).toMatch(/metadata alone never qualifies/);
    expect(p.minArticleFetchesForPowered).toBe(100);
  });

  it("an UNDERPOWERED run is reported as 'validated_direction_pending_a_powered_run', never decisive", () => {
    const p = freezeProtocol(NOW);
    const outcomes: ArmOutcome[] = [
      { arm: "phase6_order", fetches: 10, relevantBodies: 4, relationshipCandidates: 2, acceptedEdges: 1, opportunityLinkedLeads: 0, structuralFitLeads: 0 },
      { arm: "phase7_unenriched", fetches: 18, relevantBodies: 11, relationshipCandidates: 0, acceptedEdges: 0, opportunityLinkedLeads: 0, structuralFitLeads: 0 },
      { arm: "phase8_enriched", fetches: 20, relevantBodies: 15, relationshipCandidates: 3, acceptedEdges: 1, opportunityLinkedLeads: 0, structuralFitLeads: 1 },
    ];
    const report = buildComparison(outcomes, p);
    expect(report.overallPowered).toBe(false); // <100 fetches per arm
    expect(report.verdict).toBe("validated_direction_pending_a_powered_run");
  });

  it("reports Wilson confidence intervals (honest on small samples)", () => {
    const m = armMetrics({ arm: "phase8_enriched", fetches: 20, relevantBodies: 15, relationshipCandidates: 0, acceptedEdges: 0, opportunityLinkedLeads: 0, structuralFitLeads: 0 }, freezeProtocol(NOW));
    expect(m.relevantBodyRate).toBe(0.75);
    expect(m.relevantBodyCI[0]).toBeGreaterThan(0);
    expect(m.relevantBodyCI[1]).toBeLessThanOrEqual(1);
    expect(m.relevantBodyCI[0]).toBeLessThan(m.relevantBodyRate); // CI brackets the estimate
    expect(m.adequatelyPowered).toBe(false);
  });

  it("an adequately-powered run (≥100/arm) reports 'adequately_powered'", () => {
    const p = freezeProtocol(NOW);
    const big: ArmOutcome[] = ["phase6_order", "stratified_random", "phase7_unenriched", "phase8_enriched"].map((arm) => ({ arm: arm as ArmOutcome["arm"], fetches: 120, relevantBodies: 60, relationshipCandidates: 20, acceptedEdges: 10, opportunityLinkedLeads: 2, structuralFitLeads: 5 }));
    expect(buildComparison(big, p).verdict).toBe("adequately_powered");
  });

  it("computes absolute lift of enriched vs Phase-7 and Phase-6", () => {
    const p = freezeProtocol(NOW);
    const report = buildComparison([
      { arm: "phase6_order", fetches: 100, relevantBodies: 40, relationshipCandidates: 5, acceptedEdges: 2, opportunityLinkedLeads: 0, structuralFitLeads: 1 },
      { arm: "phase7_unenriched", fetches: 100, relevantBodies: 55, relationshipCandidates: 5, acceptedEdges: 2, opportunityLinkedLeads: 0, structuralFitLeads: 1 },
      { arm: "phase8_enriched", fetches: 100, relevantBodies: 70, relationshipCandidates: 8, acceptedEdges: 4, opportunityLinkedLeads: 1, structuralFitLeads: 2 },
    ], p);
    expect(report.absoluteLift!.enrichedMinusPhase7).toBeCloseTo(0.15, 2);
    expect(report.absoluteLift!.enrichedMinusPhase6).toBeCloseTo(0.30, 2);
  });
});

describe("operator-time instrumentation (Move 10)", () => {
  function rec(over: Partial<OperatorWorkRecord>): OperatorWorkRecord {
    return { workItemId: "w", workType: "relationship_acceptance", startedAt: NOW, completedAt: NOW, activeSeconds: 120, outcome: "accepted", ...over };
  }
  it("computes accepted edges/leads per operator hour", () => {
    const econ = computeOperatorEconomics([rec({ activeSeconds: 1800 }), rec({ activeSeconds: 1800, outcome: "rejected" })], { acceptedEdges: 3, acceptedLeads: 1, opportunityLinkedLeads: 1 });
    expect(econ.totalActiveHours).toBe(1); // 3600s
    expect(econ.acceptedEdgesPerOperatorHour).toBe(3);
  });

  it("distinguishes active time; never fabricates timing; reports missing coverage", () => {
    const missing = rec({ activeSeconds: 0 });
    const econ = computeOperatorEconomics([rec({}), missing], { acceptedEdges: 1, acceptedLeads: 0, opportunityLinkedLeads: 0 });
    expect(econ.missingTimingCoverage).toBe(1);
  });

  it("makeWorkRecord computes active seconds from a valid interval; rejects invalid", () => {
    const r = makeWorkRecord({ workItemId: "w", workType: "lead_acceptance", startedAt: "2026-07-05T18:00:00Z", completedAt: "2026-07-05T18:02:00Z", outcome: "accepted" });
    expect(r!.activeSeconds).toBe(120);
    expect(makeWorkRecord({ workItemId: "w", workType: "lead_acceptance", startedAt: "2026-07-05T18:02:00Z", completedAt: "2026-07-05T18:00:00Z", outcome: "accepted" })).toBeUndefined();
  });
});
