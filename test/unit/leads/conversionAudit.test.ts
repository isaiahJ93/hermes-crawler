// Phase-8 Moves 11+12 — live conversion + auditor-independence boundary.

import { describe, expect, it } from "vitest";
import { classifyLead, summariseConversions, type ConversionInput } from "../../../src/leads/ranking/liveConversion";
import { classifyPipelineAudit, resolveIndependence, PRODUCER_STAGES } from "../../../src/leads/output/auditIndependence";
import type { AcceptedEdge } from "../../../src/leads/graph/edgeAcceptance";
import type { RelationshipEvidenceV2 } from "../../../src/leads/discovery/relationshipV2";

const NOW = "2026-07-05T19:00:00.000Z";
function directEdge(): AcceptedEdge {
  const ev: RelationshipEvidenceV2 = { subjectRaw: "Alpha LLC", subjectId: "company.alpha", predicate: "BID_FOR", objectRaw: "opp1", objectId: "opp.1", role: "bidder", sentence: "Alpha LLC bid", sourceUrl: "https://buyer/x", extractionMethod: "lexical_rule", direct: true, confidence: 0.7, sourceAuthority: "document_sourced", reviewRequired: false };
  return { subjectId: "company.alpha", subjectRaw: "Alpha LLC", predicate: "BID_FOR", objectId: "opp.1", objectRaw: "opp1", role: "bidder", status: "accepted_direct", evidence: ev, acceptedAt: NOW, reasons: [] };
}
function input(over: Partial<ConversionInput> = {}): ConversionInput {
  return { companyId: "company.alpha", directCapability: { kind: "cap", ref: "cap-tax.mep" }, matchedPackage: "HVAC", relationshipEdges: [directEdge()], currentTiming: { kind: "timing", ref: "tender open" }, sourceCoverage: { sources: 2, authoritative: true }, conflicts: [], ...over };
}

describe("live edge/lead conversion (Move 11)", () => {
  it("full path → opportunity_linked", () => {
    expect(classifyLead(input()).leadClass).toBe("opportunity_linked");
  });
  it("metadata-only NEVER promotes (hard reject)", () => {
    const r = classifyLead(input({ metadataOnly: true }));
    expect(r.leadClass).toBe("reject");
    expect(r.reason).toMatch(/metadata-only/);
  });
  it("incomplete path retained as structural fit (not opportunity)", () => {
    const r = classifyLead(input({ currentTiming: undefined, hasStructuralFit: true }));
    expect(r.leadClass).toBe("structural_vaultry_fit");
  });
  it("accepted-inferred-only path cannot promote", () => {
    const inferred = { ...directEdge(), status: "accepted_inferred" as const };
    expect(classifyLead(input({ relationshipEdges: [inferred] })).leadClass).not.toBe("opportunity_linked");
  });
  it("summarises conversions", () => {
    const s = summariseConversions([classifyLead(input()), classifyLead(input({ metadataOnly: true }))]);
    expect(s.opportunity_linked).toBe(1);
    expect(s.reject).toBe(1);
  });
});

describe("auditor-independence boundary (Move 12)", () => {
  it("deterministic producer → Codex is a DETERMINISTIC CONSISTENCY CHECK, not independence", () => {
    const p = resolveIndependence("deterministic", "openai_family_llm");
    expect(p.independenceClaim).toBe("deterministic_consistency_check");
  });

  it("same-family LLM producing claims + OpenAI auditor is NOT model-family independence", () => {
    const p = resolveIndependence("openai_family_llm", "openai_family_llm");
    expect(p.independenceClaim).toBe("fresh_context_same_family");
    expect(p.allowedAuditorClasses).not.toContain("openai_family_llm"); // needs non-OpenAI or human
  });

  it("cross-family (OpenAI producer, non-OpenAI auditor) IS independent", () => {
    expect(resolveIndependence("openai_family_llm", "non_openai_family_llm").independenceClaim).toBe("independent_model_family");
  });

  it("current Hermes pipeline is all deterministic/rules → consistency-check claim, honest description", () => {
    const c = classifyPipelineAudit("openai_family_llm");
    expect(c.independenceClaim).toBe("deterministic_consistency_check");
    expect(c.honestAuditModeDescription).toMatch(/not.*model-family-independent|DETERMINISTIC CONSISTENCY CHECK/);
    expect(Object.values(c.perStage).includes("openai_family_llm")).toBe(false); // no LLM producers today
  });

  it("if a future stage becomes an OpenAI LLM producer, the claim collapses to same-family + human ratification", () => {
    const withLlm = { ...PRODUCER_STAGES, relationship_extraction: "openai_family_llm" as const };
    const c = classifyPipelineAudit("openai_family_llm", withLlm);
    expect(c.independenceClaim).toBe("fresh_context_same_family");
    expect(c.requiresHumanRatification).toBe(true);
  });
});
