// Phase-3 Move 1 — lead-type classification tests.

import { describe, expect, it } from "vitest";
import { classifyLead, isEvidenceHeavySector, PROMOTABLE_LEAD_TYPES } from "../../../src/leads/engines/leadType";
import type { LeadAssessment, ScoredDimension } from "../../../src/leads/engines/assessment";
import type { OpportunitySignals, StructuralSignals } from "../../../src/leads/engines/leadType";

function sd(score: number, missing: string[] = []): ScoredDimension {
  return { score, reason: "r", evidence: [], confidence: 0.7, missingEvidence: missing };
}

function assessmentOf(over: Partial<LeadAssessment> = {}): LeadAssessment {
  return {
    leadId: "lead.x", companyId: "company.x",
    icpFit: sd(0.6), sectorFit: sd(0.5), geographyFit: sd(0.6), buyerFit: sd(0.2),
    projectFit: sd(0.2), opportunityProximity: sd(0.2), triggerStrength: sd(0.1),
    evidenceGapRelevance: sd(0.4), crossBorderPotential: sd(0.4), contactability: sd(0.8),
    sourceConfidence: sd(0.6), freshness: sd(0.8),
    priorityBand: "watch", whyThisLead: [], whyNow: [], disqualifiers: [],
    unresolvedQuestions: [], nextActions: [], provenance: [],
    ...over,
  };
}

const noOpp: OpportunitySignals = { promotableMatchCount: 0, buyerOrProjectRelationshipEvidenced: false, currentOrEmergingTiming: false };
const thinStruct: StructuralSignals = {
  directCapabilityCount: 0, buyerEcosystemCount: 0, gulfOperationsEvidenced: false,
  evidenceHeavyIndustry: false, recurringTenderExposure: false, publicProjectHistoryCount: 0,
  fragmentedPublicEvidence: false, crossBorderExpansion: false, buyerRegistrationComplexity: false,
};

describe("lead-type classification", () => {
  it("opportunity_linked requires direct-cap match + relationship + timing", () => {
    const c = classifyLead(
      assessmentOf({ triggerStrength: sd(0.6) }),
      { promotableMatchCount: 2, buyerOrProjectRelationshipEvidenced: true, currentOrEmergingTiming: true },
      { ...thinStruct, directCapabilityCount: 2 },
    );
    expect(c.leadType).toBe("opportunity_linked");
    expect(c.opportunityPriority.score).toBeGreaterThanOrEqual(0.5);
  });

  it("a capability match WITHOUT relationship/timing is NOT opportunity_linked", () => {
    const c = classifyLead(
      assessmentOf(),
      { promotableMatchCount: 1, buyerOrProjectRelationshipEvidenced: false, currentOrEmergingTiming: false },
      { ...thinStruct, directCapabilityCount: 1 },
    );
    expect(c.leadType).not.toBe("opportunity_linked");
  });

  it("structural_vaultry_fit qualifies WITHOUT a current opportunity, and is labelled non-opportunity", () => {
    const c = classifyLead(
      assessmentOf(),
      noOpp,
      {
        ...thinStruct, directCapabilityCount: 3, buyerEcosystemCount: 2,
        evidenceHeavyIndustry: true, fragmentedPublicEvidence: true, publicProjectHistoryCount: 3,
        gulfOperationsEvidenced: true, recurringTenderExposure: true,
      },
    );
    expect(c.leadType).toBe("structural_vaultry_fit");
    expect(c.rationale.join(" ").toLowerCase()).toContain("not a current opportunity");
    expect(c.opportunityPriority.score).toBeLessThan(0.5); // never dressed as opportunity
  });

  it("does not misrepresent structural fit as an active opportunity when timing exists but no cap match", () => {
    const c = classifyLead(
      assessmentOf(),
      { promotableMatchCount: 0, buyerOrProjectRelationshipEvidenced: false, currentOrEmergingTiming: true },
      { ...thinStruct, directCapabilityCount: 3, buyerEcosystemCount: 2, evidenceHeavyIndustry: true, publicProjectHistoryCount: 2, fragmentedPublicEvidence: true },
    );
    expect(c.leadType).toBe("structural_vaultry_fit");
    expect(c.rationale.join(" ")).toContain("not opportunity-linked");
  });

  it("triggered_prospect: active trigger, no qualified opportunity or full structural fit", () => {
    const c = classifyLead(
      assessmentOf({ triggerStrength: sd(0.9), icpFit: sd(0.3) }),
      noOpp,
      { ...thinStruct, directCapabilityCount: 1 },
    );
    expect(c.leadType).toBe("triggered_prospect");
  });

  it("research_candidate: promising but a required dimension missing (not promoted)", () => {
    const c = classifyLead(
      assessmentOf({ icpFit: sd(0.3, ["direct capability"]) , evidenceGapRelevance: sd(0.4) }),
      noOpp,
      { ...thinStruct, directCapabilityCount: 1 },
    );
    expect(c.leadType).toBe("research_candidate");
    expect(PROMOTABLE_LEAD_TYPES.includes(c.leadType)).toBe(false);
  });

  it("reject for thin, low-relevance companies", () => {
    const c = classifyLead(assessmentOf({ icpFit: sd(0.1), evidenceGapRelevance: sd(0.15) }), noOpp, thinStruct);
    expect(c.leadType).toBe("reject");
  });

  it("no fused score: classification exposes 4 separate dimensions", () => {
    const c = classifyLead(assessmentOf(), noOpp, thinStruct);
    expect(c).toHaveProperty("opportunityPriority");
    expect(c).toHaveProperty("structuralVaultryFit");
    expect(c).toHaveProperty("commercialTiming");
    expect(c).toHaveProperty("evidenceMaturityNeed");
    expect(c).not.toHaveProperty("overallScore");
  });

  it("evidence-heavy sectors are recognised", () => {
    expect(isEvidenceHeavySector(["oil_gas"])).toBe(true);
    expect(isEvidenceHeavySector(["retail"])).toBe(false);
  });
});
