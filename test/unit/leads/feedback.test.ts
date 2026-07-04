// Phase-3 Move 11 — feedback/outcome learning tests (no autonomous mutation).

import { describe, expect, it } from "vitest";
import { attributeOutcomes, proposeRuleChanges, type LeadOutcome } from "../../../src/leads/engines/feedback";

const NOW = "2026-07-04T10:00:00.000Z";

function outcome(over: Partial<LeadOutcome>): LeadOutcome {
  return {
    leadId: "lead.x", companyId: "company.x", outcome: "accepted", leadType: "opportunity_linked",
    sourceFamilies: ["src.adapter.abudhabi_adgpg"], triggerTypes: [], opportunityAngleTypes: [],
    capabilityMatches: ["cap-tax.mep"], recordedBy: "operator", recordedAt: NOW, ...over,
  };
}

describe("outcome attribution (Move 11)", () => {
  it("attributes positive/negative outcomes to source families, lead types, capabilities", () => {
    const stats = attributeOutcomes([
      outcome({ outcome: "paid_conversion", sourceFamilies: ["src.adapter.abudhabi_adgpg"] }),
      outcome({ outcome: "accepted", sourceFamilies: ["src.adapter.abudhabi_adgpg"] }),
      outcome({ outcome: "rejected", sourceFamilies: ["src.directory.adcci"] }),
    ]);
    const adgpg = stats.find((s) => s.dimension === "source_family" && s.key === "src.adapter.abudhabi_adgpg")!;
    expect(adgpg.positive).toBe(2);
    expect(adgpg.positiveRate).toBe(1);
    const adcci = stats.find((s) => s.key === "src.directory.adcci")!;
    expect(adcci.negative).toBe(1);
  });

  it("neutral labels do not attribute", () => {
    const stats = attributeOutcomes([outcome({ outcome: "outreach_not_approved" })]);
    expect(stats).toEqual([]);
  });

  it("proposes rule changes but NEVER activates them autonomously", () => {
    const outcomes = Array.from({ length: 6 }, () => outcome({ outcome: "accepted", sourceFamilies: ["src.project.ewec"] }));
    const stats = attributeOutcomes(outcomes);
    const proposals = proposeRuleChanges(stats, 5);
    const p = proposals.find((x) => x.target === "src.project.ewec")!;
    expect(p.kind).toBe("prioritise_source_family");
    expect(p.autonomousActivation).toBe(false);
    expect(p.requiresOperatorApproval).toBe(true);
    expect(p.requiresOfflineEval).toBe(true);
    expect(p.requiresRegressionTest).toBe(true);
  });

  it("does not propose from a below-threshold sample", () => {
    const stats = attributeOutcomes([outcome({ outcome: "accepted", sourceFamilies: ["src.tiny"] })]);
    expect(proposeRuleChanges(stats, 5)).toEqual([]);
  });

  it("proposes deprioritisation for consistently negative source families", () => {
    const outcomes = Array.from({ length: 6 }, () => outcome({ outcome: "no_fit", sourceFamilies: ["src.bad"] }));
    const proposals = proposeRuleChanges(attributeOutcomes(outcomes), 5);
    expect(proposals.some((p) => p.kind === "deprioritise_source_family" && p.target === "src.bad")).toBe(true);
  });
});
