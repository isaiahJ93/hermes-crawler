// D4/D5 — home-market signal generalisation + Australian table columns.
// Gulf stop condition: scoring with the deprecated Gulf field is byte-identical,
// and no Gulf header changes role.

import { describe, expect, it } from "vitest";
import { classifyLead, type OpportunitySignals, type StructuralSignals } from "../../../src/leads/engines/leadType";
import type { LeadAssessment, ScoredDimension } from "../../../src/leads/engines/assessment";
import { extractProcurementRecords } from "../../../src/leads/discovery/procurementTableV3";

function sd(score: number): ScoredDimension {
  return { score, reason: "r", evidence: [], confidence: 0.7, missingEvidence: [] };
}
const assessment: LeadAssessment = {
  leadId: "lead.x", companyId: "company.x",
  icpFit: sd(0.6), sectorFit: sd(0.5), geographyFit: sd(0.6), buyerFit: sd(0.2),
  projectFit: sd(0.2), opportunityProximity: sd(0.2), triggerStrength: sd(0.1),
  evidenceGapRelevance: sd(0.4), crossBorderPotential: sd(0.4), contactability: sd(0.8),
  sourceConfidence: sd(0.6), freshness: sd(0.8),
  priorityBand: "watch", whyThisLead: [], whyNow: [], disqualifiers: [],
  unresolvedQuestions: [], nextActions: [], provenance: [],
};
const opp: OpportunitySignals = { promotableMatchCount: 1, buyerOrProjectRelationshipEvidenced: true, currentOrEmergingTiming: true };
const base: StructuralSignals = {
  directCapabilityCount: 2, buyerEcosystemCount: 2, gulfOperationsEvidenced: true,
  evidenceHeavyIndustry: true, recurringTenderExposure: true, publicProjectHistoryCount: 2,
  fragmentedPublicEvidence: true, crossBorderExpansion: false, buyerRegistrationComplexity: true,
};

describe("D4 — homeMarketOperationsEvidenced generalisation", () => {
  it("legacy Gulf callers score BYTE-IDENTICALLY (deprecated field honoured)", () => {
    const legacy = classifyLead(assessment, opp, base);
    const explicit = classifyLead(assessment, opp, { ...base, homeMarketOperationsEvidenced: true });
    expect(explicit.structuralVaultryFit.score).toBe(legacy.structuralVaultryFit.score);
    expect(explicit.leadType).toBe(legacy.leadType);
  });

  it("an Australian company evidenced in ITS home market earns the same structural weight", () => {
    const auSignals: StructuralSignals = { ...base, gulfOperationsEvidenced: false, homeMarketOperationsEvidenced: true };
    const gulfEquivalent = classifyLead(assessment, opp, base);
    const au = classifyLead(assessment, opp, auSignals);
    expect(au.structuralVaultryFit.score).toBe(gulfEquivalent.structuralVaultryFit.score);
  });

  it("no home-market evidence loses exactly the same weight either way", () => {
    const none = classifyLead(assessment, opp, { ...base, gulfOperationsEvidenced: false });
    const noneExplicit = classifyLead(assessment, opp, { ...base, gulfOperationsEvidenced: true, homeMarketOperationsEvidenced: false });
    expect(none.structuralVaultryFit.score).toBe(noneExplicit.structuralVaultryFit.score);
  });
});

describe("D5 — AUD + Australian table columns (additive)", () => {
  it("captures ABN, agency, ATM/CN ids, state and an AUD value from an AU award table", () => {
    const records = extractProcurementRecords({
      documentId: "d1", tableId: "t1",
      headers: ["Supplier Name", "ABN", "Agency", "CN ID", "ATM ID", "State", "Contract Value", "Status"],
      rows: [
        ["Acme Civil Pty Ltd", "51 824 753 556", "Department of Infrastructure", "CN4056601", "ATM24/1881", "NSW", "AUD 2,500,000", "Awarded"],
        ["Beta Water Pty Ltd", "53 004 085 616", "Sydney Water", "CN4056700", "ATM24/1990", "NSW", "AUD 900,000", "bidder"],
      ],
      contextText: "Contract notices awarded",
    });
    expect(records[0]!.abn).toBe("51824753556");
    expect(records[0]!.agency).toBe("Department of Infrastructure");
    expect(records[0]!.contractId).toBe("CN4056601");
    expect(records[0]!.atmId).toBe("ATM24/1881");
    expect(records[0]!.state).toBe("NSW");
    expect(records[0]!.amount).toBe(2_500_000);
    expect(records[0]!.currency).toBe("AUD");
    expect(records[0]!.recordType).toBe("winner"); // explicit status
    expect(records[1]!.recordType).toBe("bidder"); // frozen winner-vs-bidder rules untouched
  });

  it("Gulf tables extract exactly as before (no header role shifted, AED intact)", () => {
    const records = extractProcurementRecords({
      documentId: "d2", tableId: "t2",
      headers: ["Bidder", "Bid Price", "Lot", "Status"],
      rows: [["Alpha Contracting LLC", "AED 1,000,000", "Lot 3", "winner"]],
      contextText: "tender result",
    });
    expect(records[0]!.currency).toBe("AED");
    expect(records[0]!.lot).toBe("Lot 3");
    expect(records[0]!.recordType).toBe("winner");
    expect(records[0]!.abn).toBeUndefined();
    expect(records[0]!.agency).toBeUndefined();
  });

  it("an ABN is never scraped from a non-ABN column", () => {
    const records = extractProcurementRecords({
      documentId: "d3", tableId: "t3",
      headers: ["Supplier", "Value"],
      rows: [["Gamma Pty Ltd 51 824 753 556", "AUD 5,000"]],
    });
    expect(records[0]!.abn).toBeUndefined();
  });
});
