// Phase-8.1 Moves 9+10 — power/sample-size gate + label protocol tests.

import { describe, expect, it } from "vitest";
import { computePowerVerdict, LABEL_DEFINITIONS, labelIsCredible, type PowerInput, type LabelRecord } from "../../../src/leads/ranking/powerGate";

function base(over: Partial<PowerInput> = {}): PowerInput {
  return {
    articleFetchesPerArm: { A: 120, B: 120, C: 120, D: 120, E: 120 },
    documentsPerArm: { F: 60 },
    minArticleFetchesPerArm: 100, minDocumentsPerArm: 50,
    requiredArticleArms: ["A", "B", "C", "D", "E"], requiredDocumentArms: ["F"],
    armOverlapCount: 0, availableArticleUniverse: 1000, availableDocumentUniverse: 200, protocolDeviations: [],
    ...over,
  };
}

describe("power and sample-size gate (Move 9)", () => {
  it("adequately_powered only when ALL arms meet targets with no overlap/deviation", () => {
    const r = computePowerVerdict(base());
    expect(r.verdict).toBe("adequately_powered");
    expect(r.decisiveClaimAllowed).toBe(true);
  });

  it("underpowered_source_limited when the qualified universe is too small (honest, valid)", () => {
    const r = computePowerVerdict(base({ articleFetchesPerArm: { A: 11, B: 11, C: 11, D: 11, E: 11 }, availableArticleUniverse: 40 }));
    expect(r.verdict).toBe("underpowered_source_limited");
    expect(r.decisiveClaimAllowed).toBe(false);
  });

  it("underpowered_resource_limited when the universe was adequate but sample fell short", () => {
    const r = computePowerVerdict(base({ articleFetchesPerArm: { A: 40, B: 40, C: 40, D: 40, E: 40 }, availableArticleUniverse: 1000, availableDocumentUniverse: 200 }));
    expect(r.verdict).toBe("underpowered_resource_limited");
    expect(r.decisiveClaimAllowed).toBe(false);
  });

  it("invalid_arm_overlap when principal arms share items", () => {
    expect(computePowerVerdict(base({ armOverlapCount: 5 })).verdict).toBe("invalid_arm_overlap");
  });

  it("invalid_protocol_deviation when a required arm was not executed (no completion claim)", () => {
    const r = computePowerVerdict(base({ articleFetchesPerArm: { A: 120, B: 120, C: 120 } })); // D,E missing
    expect(r.verdict).toBe("invalid_protocol_deviation");
    expect(r.decisiveClaimAllowed).toBe(false);
    expect(r.reason).toMatch(/not executed/);
  });

  it("no post-hoc target reduction: 99 fetches with a 100 target is NOT adequately powered", () => {
    const r = computePowerVerdict(base({ articleFetchesPerArm: { A: 99, B: 120, C: 120, D: 120, E: 120 } }));
    expect(r.verdict).not.toBe("adequately_powered");
    expect(r.perArmArticleShortfall["A"]).toBe(1);
  });
});

describe("label protocol (Move 10)", () => {
  it("pre-registers definitions incl. 'metadata never qualifies' for accepted edges", () => {
    expect(LABEL_DEFINITIONS.accepted_edge).toMatch(/metadata never qualifies/);
    expect(LABEL_DEFINITIONS.opportunity_linked_lead).toMatch(/evidenced direct relationship/);
  });

  it("high-impact same-family LLM label needs human ratification without an independent auditor", () => {
    const rec: LabelRecord = { itemId: "e1", labelType: "accepted_edge", value: true, reviewerClass: "openai_llm", blindToArm: true, ratified: false };
    expect(labelIsCredible(rec, false).credible).toBe(false);
    expect(labelIsCredible({ ...rec, ratified: true }, false).credible).toBe(true);
    expect(labelIsCredible({ ...rec, reviewerClass: "deterministic" }, false).credible).toBe(true);
  });
});
