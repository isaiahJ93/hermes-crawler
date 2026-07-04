// Phase-4 Moves 9+10 — route learning + portfolio tests.

import { describe, expect, it } from "vitest";
import { aggregateMetrics, recommendRouteChanges, type RouteMetricSample } from "../../../src/leads/engines/routeLearning";
import { buildPortfolio, type PortfolioLead } from "../../../src/leads/engines/portfolio";

const NOW = "2026-07-04T16:00:00.000Z";

function sample(over: Partial<RouteMetricSample>): RouteMetricSample {
  return { dimension: "source", key: "src.x", success: true, meaningful: true, entityYield: 2, relevantLeadYield: 1, opportunityYield: 0, relationshipYield: 1, ...over };
}

describe("route learning (Move 9)", () => {
  it("aggregates metrics by dimension+key and computes accepted-leads-per-operator-minute", () => {
    const m = aggregateMetrics([
      sample({ operatorAccepted: true, operatorMinutes: 5 }),
      sample({ operatorAccepted: false, operatorMinutes: 5 }),
    ]);
    const src = m.find((x) => x.key === "src.x")!;
    expect(src.samples).toBe(2);
    expect(src.acceptedLeadsPerOperatorMinute).toBe(1 / 10);
  });

  it("recommends preferring high-yield sources and deprioritising low ones — never auto-activates", () => {
    const good = aggregateMetrics(Array.from({ length: 6 }, () => sample({ meaningful: true, relevantLeadYield: 1 })));
    const goodRec = recommendRouteChanges(good, 5).find((r) => r.kind === "prefer_source_order")!;
    expect(goodRec.autonomousActivation).toBe(false);
    expect(goodRec.requiresOperatorApproval).toBe(true);
    const bad = aggregateMetrics(Array.from({ length: 6 }, () => sample({ meaningful: false, relevantLeadYield: 0, falsePositive: true })));
    expect(recommendRouteChanges(bad, 5).some((r) => r.kind === "deprioritise_source")).toBe(true);
  });

  it("does not recommend below the sample threshold", () => {
    expect(recommendRouteChanges(aggregateMetrics([sample({})]), 5)).toEqual([]);
  });
});

describe("portfolio intelligence (Move 10)", () => {
  function lead(over: Partial<PortfolioLead>): PortfolioLead {
    return { leadId: "l1", companyId: "c1", leadType: "structural_vaultry_fit", sector: "data_centre", geography: "AE", buyerIds: ["buyer.a"], capabilityIds: ["cap-tax.mep"], triggerTypes: [], sourceFamilies: ["src.adapter.abudhabi_adgpg"], lastConfirmedAt: NOW, ...over };
  }
  const window = { from: "2026-06-01T00:00:00Z", to: NOW };

  it("every conclusion references supporting leads, sources, window, coverage and uncertainty", () => {
    const p = buildPortfolio([lead({}), lead({ leadId: "l2" }), lead({ leadId: "l3", sector: "energy" })], window, NOW);
    expect(p.conclusions.length).toBeGreaterThan(0);
    for (const c of p.conclusions) {
      expect(c.supportingLeadIds.length).toBeGreaterThan(0);
      expect(c.sources.length).toBeGreaterThan(0);
      expect(c.timeWindow).toEqual(window);
      expect(c.uncertainty.length).toBeGreaterThan(0);
    }
    expect(p.sectorDensity.data_centre).toBe(2);
  });

  it("identifies supplier concentration across buyer ecosystems", () => {
    const p = buildPortfolio([
      lead({ companyId: "c.multi", buyerIds: ["buyer.a"] }),
      lead({ leadId: "l2", companyId: "c.multi", buyerIds: ["buyer.b"] }),
    ], window, NOW);
    expect(p.supplierConcentration.some((s) => s.companyId === "c.multi" && s.buyerCount === 2)).toBe(true);
  });

  it("flags stale leads and near-miss / human-review backlogs", () => {
    const p = buildPortfolio([
      lead({ leadId: "old", lastConfirmedAt: "2025-01-01T00:00:00Z" }),
      lead({ leadId: "nm", nearMiss: { reasons: ["missing_trigger"] } }),
      lead({ leadId: "hr", humanReviewOpen: true }),
    ], window, NOW);
    expect(p.staleLeadInventory).toContain("old");
    expect(p.nearMissBacklog).toBe(1);
    expect(p.humanReviewBacklog).toBe(1);
  });

  it("high-yield source families ranked by accepted leads", () => {
    const p = buildPortfolio([
      lead({ accepted: true, sourceFamilies: ["src.good"] }),
      lead({ leadId: "l2", accepted: true, sourceFamilies: ["src.good"] }),
      lead({ leadId: "l3", accepted: false, sourceFamilies: ["src.meh"] }),
    ], window, NOW);
    expect(p.highYieldSourceFamilies[0]!.family).toBe("src.good");
    expect(p.highYieldSourceFamilies[0]!.acceptedLeads).toBe(2);
  });
});
