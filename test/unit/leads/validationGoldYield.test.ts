// Phase-5 Moves 12+14+15 — proposal validation, gold v3, yield scale eval tests.

import { describe, expect, it } from "vitest";
import { buildIntegrationReport, validateProposalBoundary } from "../../../src/leads/output/proposalValidation";
import { GOLD_V3_CASES, GOLD_V3_VERSION, goldV3Categories } from "../../../bench/leads/goldV3";
import { runYieldStage } from "../../../src/leads/live/yieldScaleEval";
import type { OpportunityProposalInput } from "../../../src/leads/output/vaultryClient";

function proposal(over: Partial<OpportunityProposalInput> = {}): OpportunityProposalInput {
  return { ocid: "hermes-adgpg-1", sourcePortal: "adgpg", title: "HVAC works", buyerName: "ADGPG", status: "active", ...over };
}

describe("proposal handoff validation (Move 12)", () => {
  it("a clean propose-only package passes boundary validation", () => {
    expect(validateProposalBoundary(proposal()).valid).toBe(true);
  });

  it("privilege-expanding fields are rejected at the boundary", () => {
    const bad = { ...proposal(), readiness: 0.9, clientId: "c1" } as unknown as OpportunityProposalInput;
    const v = validateProposalBoundary(bad);
    expect(v.valid).toBe(false);
    expect(v.issues.some((i) => i.field === "readiness")).toBe(true);
    expect(v.issues.some((i) => i.field === "clientId")).toBe(true);
  });

  it("integration report: at least one package passes end-to-end, dups suppressed", () => {
    const r = buildIntegrationReport([proposal(), proposal(), proposal({ ocid: "hermes-adgpg-2" })], "dry_run");
    expect(r.validPackages).toBeGreaterThanOrEqual(1);
    expect(r.duplicatesSuppressed).toBe(1);
    expect(r.boundaryClean).toBe(true);
    expect(r.mode).toBe("dry_run");
  });
});

describe("gold corpus v3 (Move 14)", () => {
  it("versioned + ratified + rationale + evidence on every case", () => {
    expect(GOLD_V3_VERSION).toBe("leads-gold-v3.0");
    for (const g of GOLD_V3_CASES) {
      expect(g.ratified).toBe(true);
      expect(g.rationale.length).toBeGreaterThan(10);
      expect(g.evidence.length).toBeGreaterThan(0);
    }
  });

  it("covers the Phase-5 difficult categories incl. role confusion + landing-no-evidence", () => {
    const cats = goldV3Categories();
    for (const need of ["article_award", "landing_no_evidence", "winner_vs_bidder", "consultant_vs_epc", "mou_vs_award", "mention_vs_role", "unsupported_chain", "near_miss_conversion", "search_followthrough"]) {
      expect(cats).toContain(need);
    }
  });
});

describe("production opportunity-yield evaluation (Move 15)", () => {
  it("100 / 1000 / 5000-unit stages hold every hard bar", () => {
    for (const n of [100, 1000, 5000]) {
      const r = runYieldStage(`stage-${n}`, n, { duplicateReplays: 1, amendmentReplay: true, restartAt: Math.floor(n / 2), parserFailures: 2 });
      expect(r.duplicateArticleRecords).toBe(0);
      expect(r.duplicateGraphEdges).toBe(0);
      expect(r.lostCompletedWork).toBe(0);
      expect(r.winnerBidderConfusion).toBe(0);
      expect(r.unsupportedOpportunityPromotion).toBe(0);
      expect(r.snippetOnlyEvidence).toBe(0);
      expect(r.fuzzyOnlyMerges).toBe(0);
      expect(r.ok).toBe(true);
    }
  });
});
