// Phase-5 Moves 7+8 — opportunity linkage v2 + near-miss conversion tests.

import { describe, expect, it } from "vitest";
import { evaluateLinkage, type LinkageEdge } from "../../../src/leads/engines/opportunityLinkageV2";
import { applyConversion, planConversion, summariseConversions, type NearMissCandidate } from "../../../src/leads/engines/nearMissConversion";
import type { SourceRef } from "../../../src/contracts/types";

const NOW = "2026-07-04T20:00:00.000Z";
const REF: SourceRef = { sourceUrl: "https://buyer.gov.ae/award", retrievalTier: "headless_fetch", sourceTier: "document_sourced", fetchedAt: NOW };

function edge(over: Partial<LinkageEdge>): LinkageEdge {
  return { predicate: "PUBLIC_BIDDER_ON", fromId: "company.a", toId: "opp.1", direct: true, evidence: [REF], confidence: 0.8, ...over };
}

describe("opportunity linkage engine v2 (Move 7)", () => {
  it("all six conditions met → opportunity_linked with full path + why-now", () => {
    const r = evaluateLinkage({
      companyId: "company.a", hasDirectCapability: true, matchedWorkPackage: "HVAC package",
      relationshipEdges: [edge({})], currentTiming: true, sourceCoverageOk: true, now: NOW,
    });
    expect(r.outcome).toBe("opportunity_linked");
    expect(r.form).toBe("public_bidder_on_relevant_opportunity");
    expect(r.path).toHaveLength(1);
    expect(r.whyNow).toBeTruthy();
    expect(r.operatorReviewRequired).toBe(true);
  });

  it("fails CLOSED to research_candidate when a link is missing (no evidenced relationship)", () => {
    const r = evaluateLinkage({
      companyId: "company.a", hasDirectCapability: true, matchedWorkPackage: "HVAC package",
      relationshipEdges: [], currentTiming: true, sourceCoverageOk: true, now: NOW,
    });
    expect(r.outcome).toBe("research_candidate");
    expect(r.missingLinks).toContain("evidenced_buyer_or_project_relationship");
  });

  it("an inferred (non-direct) relationship edge does NOT promote", () => {
    const r = evaluateLinkage({
      companyId: "company.a", hasDirectCapability: true, matchedWorkPackage: "pkg",
      relationshipEdges: [edge({ direct: false })], currentTiming: true, sourceCoverageOk: true, now: NOW,
    });
    expect(r.outcome).toBe("research_candidate");
  });

  it("a disqualifying conflict → reject, never promoted", () => {
    const r = evaluateLinkage({
      companyId: "company.a", hasDirectCapability: true, matchedWorkPackage: "pkg",
      relationshipEdges: [edge({})], currentTiming: true, sourceCoverageOk: true,
      disqualifyingConflict: "company dissolved per register", now: NOW,
    });
    expect(r.outcome).toBe("reject");
    expect(r.disconfirmingEvidence.length).toBeGreaterThan(0);
  });

  it("missing timing keeps it a research candidate (historic relationship ≠ current)", () => {
    const r = evaluateLinkage({
      companyId: "company.a", hasDirectCapability: true, matchedWorkPackage: "pkg",
      relationshipEdges: [edge({ predicate: "REGISTERED_WITH" })], currentTiming: false, sourceCoverageOk: true, now: NOW,
    });
    expect(r.outcome).toBe("research_candidate");
    expect(r.missingLinks).toContain("current_timing");
  });
});

describe("near-miss conversion engine (Move 8)", () => {
  function nm(over: Partial<NearMissCandidate>): NearMissCandidate {
    return { companyId: "company.a", hasDirectCapability: true, missingDimensions: ["missing_buyer_epc_connection"], priorClassification: "research_candidate", classificationHistory: ["research_candidate:initial"], ...over };
  }

  it("plans exactly ONE bounded follow-up on the highest-value missing dimension", () => {
    const t = planConversion(nm({ missingDimensions: ["missing_current_trigger", "missing_buyer_epc_connection"] }))!;
    expect(t.targetDimension).toBe("missing_buyer_epc_connection"); // higher priority
    expect(t.fetchBudget).toBe(1);
  });

  it("never chases a non-capable company", () => {
    expect(planConversion(nm({ hasDirectCapability: false }))).toBeUndefined();
  });

  it("upgrades classification ONLY when evidence improves; preserves history", () => {
    const cand = nm({});
    const task = planConversion(cand)!;
    const noImprove = applyConversion(cand, task, { improved: false, resolvesDimension: false, nowOpportunityLinked: false, sourceId: "s", fetches: 1 });
    expect(noImprove.outcome).toBe("unresolved");
    expect(noImprove.newClassificationHistory).toContain("research_candidate:initial"); // preserved

    const converted = applyConversion(cand, task, { improved: true, resolvesDimension: true, nowOpportunityLinked: true, sourceId: "src.epc", fetches: 1 });
    expect(converted.outcome).toBe("converted_opportunity_linked");
    expect(converted.sourceResponsible).toBe("src.epc");
    expect(converted.newClassificationHistory.length).toBeGreaterThan(cand.classificationHistory.length);
  });

  it("summarises conversion metrics including source attribution", () => {
    const cand = nm({});
    const task = planConversion(cand)!;
    const results = [
      applyConversion(cand, task, { improved: true, resolvesDimension: true, nowOpportunityLinked: true, sourceId: "src.a", fetches: 1 }),
      applyConversion(cand, task, { improved: true, resolvesDimension: true, nowOpportunityLinked: false, sourceId: "src.b", fetches: 1 }),
      applyConversion(cand, task, { improved: false, resolvesDimension: false, nowOpportunityLinked: false, sourceId: "s", fetches: 1 }),
    ];
    const m = summariseConversions(results);
    expect(m.convertedOpportunityLinked).toBe(1);
    expect(m.convertedStructuralFit).toBe(1);
    expect(m.remainedUnresolved).toBe(1);
    expect(m.bySource["src.a"]).toBe(1);
  });
});
