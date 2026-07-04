// Phase-6 Moves 13+14+15 — body handoff validation, gold v4, body scale eval.

import { describe, expect, it } from "vitest";
import { validateBodyDerivedHandoff, type BodyDerivedPackage } from "../../../src/leads/output/proposalValidation";
import { GOLD_V4_CASES, GOLD_V4_VERSION, goldV4Categories } from "../../../bench/leads/goldV4";
import { runBodyStage } from "../../../src/leads/live/bodyScaleEval";
import type { OpportunityLinkagePath } from "../../../src/leads/engines/opportunityLinkageV3";
import type { OpportunityProposalInput } from "../../../src/leads/output/vaultryClient";

function proposal(): OpportunityProposalInput { return { ocid: "hermes-x-1", sourcePortal: "adgpg", title: "HVAC works", buyerName: "ADGPG", status: "active" }; }
function path(over: Partial<OpportunityLinkagePath> = {}): OpportunityLinkagePath {
  return { companyId: "company.a", edges: [], directCapabilityRefs: [], timingRefs: [], sourceCoverage: { sources: 2, authoritative: true }, conflicts: { conflicts: [] }, pathStrength: "direct", missingLinks: [], whyNow: ["current package"], operatorReviewRequired: true, ...over };
}

describe("body-derived handoff validation (Move 13)", () => {
  it("a promotable, authoritative, boundary-clean package is eligible", () => {
    const r = validateBodyDerivedHandoff({ path: path(), proposal: proposal() });
    expect(r.eligible).toBe(true);
    expect(r.boundaryValid).toBe(true);
  });

  it("a non-direct path is retained internally (never handed off)", () => {
    expect(validateBodyDerivedHandoff({ path: path({ pathStrength: "strong" }), proposal: proposal() }).eligible).toBe(false);
    expect(validateBodyDerivedHandoff({ path: path({ pathStrength: "research_candidate" }), proposal: proposal() }).eligible).toBe(false);
  });

  it("non-authoritative coverage or a conflict blocks handoff", () => {
    expect(validateBodyDerivedHandoff({ path: path({ sourceCoverage: { sources: 1, authoritative: false } }), proposal: proposal() }).eligible).toBe(false);
    expect(validateBodyDerivedHandoff({ path: path({ conflicts: { conflicts: ["dispute"] } }), proposal: proposal() }).eligible).toBe(false);
  });

  it("a privilege-expanding proposal fails the boundary even from a direct path", () => {
    const bad = { ...proposal(), readiness: 0.9 } as unknown as OpportunityProposalInput;
    const r = validateBodyDerivedHandoff({ path: path(), proposal: bad } as BodyDerivedPackage);
    expect(r.eligible).toBe(false);
    expect(r.issues.some((i) => i.field === "readiness")).toBe(true);
  });
});

describe("gold corpus v4 (Move 14)", () => {
  it("versioned + ratified + rationale + evidence on every case", () => {
    expect(GOLD_V4_VERSION).toBe("leads-gold-v4.0");
    for (const g of GOLD_V4_CASES) { expect(g.ratified).toBe(true); expect(g.rationale.length).toBeGreaterThan(8); expect(g.evidence.length).toBeGreaterThan(0); }
  });
  it("covers the Phase-6 body/relationship/second-cycle categories", () => {
    const cats = goldV4Categories();
    for (const need of ["spa_vs_feed", "valid_rss_index", "invalid_guessed_feed", "body_vs_shell", "winner_sentence", "mou_sentence", "second_cycle_no_change", "material_change", "complete_opportunity_path", "incomplete_opportunity_path", "snippet_only_rejection", "unresolved_identity"]) {
      expect(cats).toContain(need);
    }
  });
});

describe("production body-and-relationship eval (Move 15)", () => {
  it("1k / 5k stages hold every hard bar", () => {
    for (const n of [1000, 5000]) {
      const r = runBodyStage(`stage-${n}`, n, { duplicateReplays: 1, syndicatedReplay: true, restartAt: Math.floor(n / 2), parserFailures: 2 });
      expect(r.duplicateArticleBodies).toBe(0);
      expect(r.duplicateGraphEdges).toBe(0);
      expect(r.lostCompletedWork).toBe(0);
      expect(r.winnerBidderConfusion).toBe(0);
      expect(r.mouAwardConfusion).toBe(0);
      expect(r.mentionParticipationConfusion).toBe(0);
      expect(r.unsupportedPromotion).toBe(0);
      expect(r.ok).toBe(true);
    }
  });
});
