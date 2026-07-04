// Phase-6 Moves 8+9 — opportunity linkage v3 + body-driven near-miss conversion.

import { describe, expect, it } from "vitest";
import { evaluateLinkageV3, isPromotable, type LinkageV3Input } from "../../../src/leads/engines/opportunityLinkageV3";
import { applyBodyConversion, planBodyConversion, summariseBodyConversions } from "../../../src/leads/engines/nearMissBodyConversion";
import type { AcceptedEdge } from "../../../src/leads/graph/edgeAcceptance";
import type { RelationshipEvidenceV2 } from "../../../src/leads/discovery/relationshipV2";

const NOW = "2026-07-05T00:00:00.000Z";

function acceptedEdge(over: Partial<AcceptedEdge> = {}): AcceptedEdge {
  const ev: RelationshipEvidenceV2 = { subjectRaw: "Alpha LLC", subjectId: "company.alpha", predicate: "BID_FOR", objectRaw: "opp1", objectId: "opp.1", role: "bidder", sentence: "Alpha LLC bid for the tender", sourceUrl: "https://buyer/award", extractionMethod: "lexical_rule", direct: true, confidence: 0.7, sourceAuthority: "document_sourced", reviewRequired: false };
  return { subjectId: "company.alpha", subjectRaw: "Alpha LLC", predicate: "BID_FOR", objectId: "opp.1", objectRaw: "opp1", role: "bidder", status: "accepted_direct", evidence: ev, acceptedAt: NOW, reasons: [], ...over };
}

function input(over: Partial<LinkageV3Input> = {}): LinkageV3Input {
  return { companyId: "company.alpha", directCapability: { kind: "capability", ref: "cap-tax.mep" }, matchedPackage: "HVAC package", relationshipEdges: [acceptedEdge()], currentTiming: { kind: "timing", ref: "tender closes 2026-09" }, sourceCoverage: { sources: 2, authoritative: true }, conflicts: [], ...over };
}

describe("opportunity linkage engine v3 (Move 8)", () => {
  it("all conditions + accepted_direct edge → direct path (promotable) with visible edges + why-now", () => {
    const p = evaluateLinkageV3(input());
    expect(p.pathStrength).toBe("direct");
    expect(isPromotable(p)).toBe(true);
    expect(p.edges.length).toBeGreaterThan(0);
    expect(p.whyNow.length).toBeGreaterThan(0);
    expect(p.pathType).toBe("direct_public_bidder_on_active_opportunity");
  });

  it("sector/geography similarity ALONE is unsupported — never promoted", () => {
    const p = evaluateLinkageV3(input({ sectorOnly: true, relationshipEdges: [] }));
    expect(p.pathStrength).toBe("unsupported");
    expect(isPromotable(p)).toBe(false);
  });

  it("accepted_inferred relationship cannot promote (stays research/strong)", () => {
    const p = evaluateLinkageV3(input({ relationshipEdges: [acceptedEdge({ status: "accepted_inferred" })] }));
    expect(p.pathStrength).not.toBe("direct");
    expect(p.missingLinks).toContain("evidenced_direct_relationship");
  });

  it("missing timing keeps it a strong research candidate (structural-fit retained, not promoted)", () => {
    const p = evaluateLinkageV3(input({ currentTiming: undefined }));
    expect(p.pathStrength).toBe("strong");
    expect(isPromotable(p)).toBe(false);
    expect(p.missingLinks).toContain("current_timing");
  });

  it("a conflict makes the path unsupported and flags review", () => {
    const p = evaluateLinkageV3(input({ conflicts: ["company dissolved per register"] }));
    expect(p.pathStrength).toBe("unsupported");
    expect(p.operatorReviewRequired).toBe(true);
  });
});

describe("body-driven near-miss conversion (Move 9)", () => {
  it("plans ONE follow-up on the highest-value missing link; skips direct/unsupported", () => {
    const strong = evaluateLinkageV3(input({ currentTiming: undefined }));
    const task = planBodyConversion(strong)!;
    expect(task.targetLink).toBe("current_timing");
    expect(task.fetchBudget).toBe(1);
    expect(planBodyConversion(evaluateLinkageV3(input()))).toBeUndefined(); // already direct
  });

  it("outcome is READ from the re-evaluated path, never forced", () => {
    const strong = evaluateLinkageV3(input({ currentTiming: undefined }));
    const task = planBodyConversion(strong)!;
    // Re-evaluation now finds the timing evidence → becomes direct.
    const reEval = evaluateLinkageV3(input());
    const converted = applyBodyConversion(task, { improved: true, sourceUsed: "src.buyer_tender", fetches: 1 }, reEval);
    expect(converted.outcome).toBe("converted_opportunity_linked");
    // No improvement → stays research candidate.
    const noImprove = applyBodyConversion(task, { improved: false, sourceUsed: "s", fetches: 1 }, strong);
    expect(noImprove.outcome).toBe("remained_research_candidate");
  });

  it("summarises conversions with source attribution", () => {
    const strong = evaluateLinkageV3(input({ currentTiming: undefined }));
    const task = planBodyConversion(strong)!;
    const results = [
      applyBodyConversion(task, { improved: true, sourceUsed: "src.a", fetches: 1 }, evaluateLinkageV3(input())),
      applyBodyConversion(task, { improved: false, sourceUsed: "s", fetches: 1 }, strong),
    ];
    const m = summariseBodyConversions(results);
    expect(m.convertedOpportunityLinked).toBe(1);
    expect(m.remainedResearchCandidate).toBe(1);
    expect(m.bySource["src.a"]).toBe(1);
  });
});
