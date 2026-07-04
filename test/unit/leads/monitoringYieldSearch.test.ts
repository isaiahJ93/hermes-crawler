// Phase-5 Moves 9+10+11+13 — 2nd-cycle monitoring, search depth, yield analytics,
// source-depth learning tests.

import { describe, expect, it } from "vitest";
import { runSecondCycle, type CycleSource } from "../../../src/leads/live/monitoringSecondCycle";
import { buildYieldAnalytics, recommendDepthChanges, type YieldRecord } from "../../../src/leads/engines/yieldAnalytics";
import { buildDepthQuery } from "../../../src/leads/discovery/searchTemplates";
import { detectChange } from "../../../src/leads/live/monitoring";

const NOW = "2026-07-04T21:00:00.000Z";

function baseline(sourceId: string, content: string): CycleSource {
  const snap = detectChange(undefined, { rawContent: content }, NOW, sourceId, `https://x/${sourceId}`).newSnapshot;
  return { sourceId, url: `https://x/${sourceId}`, cadence: "weekly", baseline: snap };
}

describe("monitoring second cycle (Move 9)", () => {
  it("suppresses no-change + cosmetic, recomputes only on material, leaves no scheduler", () => {
    const unchanged = baseline("unchanged", "Tender A scope fixed. Generated 2026-07-01.");
    const cosmetic = baseline("cosmetic", "Tender B scope fixed. Generated 2026-07-01.");
    // Structured (field-bearing) monitoring baseline for the material source.
    const material = baseline("material", "Tender C deadline 2026-08-01.");
    material.baseline.fields = { deadline: "2026-08-01" };
    const m = runSecondCycle(
      [unchanged, cosmetic, material],
      (s) => {
        if (s.sourceId === "unchanged") return { sourceId: s.sourceId, check: { rawContent: "Tender A scope fixed. Generated 2026-07-01." } };
        if (s.sourceId === "cosmetic") return { sourceId: s.sourceId, check: { rawContent: "Tender B scope fixed. Generated 2026-07-09." }, injected: "cosmetic" };
        return { sourceId: s.sourceId, check: { fields: { deadline: "2026-08-15" }, rawContent: "Tender C deadline 2026-08-15." }, injected: "material" };
      },
      NOW,
      () => ({ nodes: 2, leads: 1 }),
    );
    expect(m.unchanged).toBe(1);
    expect(m.cosmeticOnly).toBe(1);
    expect(m.materialChanges).toBe(1);
    expect(m.falseMaterialChanges).toBe(0);
    expect(m.missedFixtureChanges).toBe(0);
    expect(m.pagesSkipped).toBe(1); // unchanged not refetched-for-processing
  });

  it("field-injected material change recomputes affected nodes+leads", () => {
    const s = baseline("t", "x");
    s.baseline.fields = { deadline: "2026-08-01" };
    const m = runSecondCycle([s], () => ({ sourceId: "t", check: { fields: { deadline: "2026-09-01" }, rawContent: "changed" }, injected: "material" }), NOW, () => ({ nodes: 3, leads: 2 }));
    expect(m.materialChanges).toBe(1);
    expect(m.graphNodesRecomputed).toBe(3);
    expect(m.leadsRecomputed).toBe(2);
  });
});

describe("search depth multiplier (Move 10)", () => {
  it("builds official-domain-preferring depth queries", () => {
    expect(buildDepthQuery({ purpose: "find_award_pdf", officialDomain: "adnoc.ae", project: "Hail Ghasha" })).toContain("site:adnoc.ae");
    expect(buildDepthQuery({ purpose: "find_award_pdf", officialDomain: "adnoc.ae", project: "Hail Ghasha" })).toContain("filetype:pdf");
    expect(buildDepthQuery({ purpose: "find_procurement_plan", officialDomain: "dewa.gov.ae" })).toContain("filetype:xlsx");
  });
});

describe("yield analytics (Move 11) + source-depth learning (Move 13)", () => {
  function rec(over: Partial<YieldRecord>): YieldRecord {
    return { sourceFamily: "newsroom.mubadala", articlesCrawled: 10, documentsExtracted: 2, projectChainEdges: 3, buyerEcosystemEdges: 1, awardRelationships: 2, bidderRelationships: 1, categoryCodes: 0, opportunityLinkedLeads: 1, structuralFitLeads: 2, nearMissConversions: 1, acceptedLeads: 1, operatorMinutes: 5, costUsd: 0, fetchedPages: 15, ...over };
  }
  const window = { from: "2026-06-01T00:00:00Z", to: NOW };

  it("every conclusion exposes sample size, evidence, window, uncertainty, coverage gaps", () => {
    const { conclusions } = buildYieldAnalytics([rec({ buyer: "ADNOC", articleType: "award_article", relationshipPredicate: "AWARDED_MAIN_CONTRACT_FOR", nearMissReason: "missing_buyer_epc_connection" })], window);
    expect(conclusions.length).toBeGreaterThan(0);
    for (const c of conclusions) {
      expect(c.sampleSize).toBeGreaterThan(0);
      expect(c.evidence.length).toBeGreaterThan(0);
      expect(c.timeWindow).toEqual(window);
      expect(c.uncertainty.length).toBeGreaterThan(0);
      expect(c.coverageGaps.length).toBeGreaterThan(0);
    }
  });

  it("recommends increase-depth for high-yield and reduce-depth for barren — proposal only", () => {
    const good = recommendDepthChanges([rec({ sourceFamily: "good", fetchedPages: 20, projectChainEdges: 10, acceptedLeads: 2 })]);
    expect(good.find((r) => r.kind === "increase_depth")!.autonomousActivation).toBe(false);
    const barren = recommendDepthChanges([rec({ sourceFamily: "barren", fetchedPages: 20, projectChainEdges: 0, awardRelationships: 0, acceptedLeads: 0, opportunityLinkedLeads: 0 })]);
    expect(barren.some((r) => r.kind === "reduce_depth")).toBe(true);
  });
});
