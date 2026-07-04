// Phase-5 Move 4 — buyer ecosystem deep population tests.

import { describe, expect, it } from "vitest";
import {
  ecosystemCompleteness, mergeSupplierStatus, validateDeepEcosystem,
  type DeepBuyerEcosystem, type DeepSupplier,
} from "../../../src/leads/graph/ecosystemDeep";
import type { SourceRef } from "../../../src/contracts/types";

const NOW = "2026-07-04T19:00:00.000Z";
const PORTAL: SourceRef = { sourceUrl: "https://buyer.gov.ae/suppliers", retrievalTier: "headless_fetch", sourceTier: "portal_sourced", fetchedAt: NOW };

function eco(over: Partial<DeepBuyerEcosystem> = {}): DeepBuyerEcosystem {
  return {
    buyerId: "buyer.x", buyerName: "Buyer X", jurisdiction: "UAE",
    portals: [], workGroups: [], categoryCodes: [], knownProjects: [], knownConsultants: [], knownEpcs: [],
    historicAwards: [], registrationPathways: [], prequalificationPathways: [], recurringRequirements: [],
    likelyFuturePackages: [], provenance: [PORTAL], firstSeenAt: NOW, lastConfirmedAt: NOW,
    cpvUnspscMappings: [], localContentRequirements: [], recurringDocumentRequirements: [], contactRoutes: [], guidanceDocuments: [],
    suppliers: [], ...over,
  } as DeepBuyerEcosystem;
}
function supplier(over: Partial<DeepSupplier>): DeepSupplier {
  return { companyId: "c1", name: "C1", status: "unknown_status", evidence: [], firstSeenAt: NOW, lastConfirmedAt: NOW, ...over };
}

describe("buyer ecosystem deep population (Move 4)", () => {
  it("registered_supplier requires portal/document evidence — never inferred", () => {
    const bad = eco({ suppliers: [supplier({ status: "registered_supplier", evidence: [] })] });
    expect(validateDeepEcosystem(bad).some((i) => /requires evidence|never inferred/.test(i.message))).toBe(true);
    const inferred = eco({ suppliers: [supplier({ status: "registered_supplier", evidence: [{ ...PORTAL, sourceTier: "inferred_from_similar" }] })] });
    expect(validateDeepEcosystem(inferred).some((i) => /portal\/document/.test(i.message))).toBe(true);
    const good = eco({ suppliers: [supplier({ status: "registered_supplier", evidence: [PORTAL] })] });
    expect(validateDeepEcosystem(good)).toHaveLength(0);
  });

  it("the 10 status semantics are not collapsed (project_participant ≠ registered)", () => {
    const e = eco({ suppliers: [supplier({ status: "project_participant", evidence: [PORTAL] })] });
    expect(validateDeepEcosystem(e)).toHaveLength(0); // participant with evidence is fine
    expect(e.suppliers[0]!.status).toBe("project_participant"); // not silently upgraded
  });

  it("completeness metrics rise as ecosystem is populated", () => {
    const sparse = ecosystemCompleteness(eco(), NOW);
    const dense = ecosystemCompleteness(eco({
      registrationPathways: ["https://buyer/register"], categoryCodes: ["45310000"], cpvUnspscMappings: ["45310000-3"],
      likelyFuturePackages: ["HVAC package"], historicAwards: ["award-1"], knownProjects: ["proj-1"],
      recurringRequirements: ["ISO 9001"], guidanceDocuments: ["guide.pdf"], contactRoutes: ["procurement@buyer.gov.ae"],
      suppliers: [supplier({ status: "historic_contractor", evidence: [PORTAL] })],
    }), NOW);
    expect(dense.overall).toBeGreaterThan(sparse.overall);
    expect(dense.registrationCoverage).toBe(1);
    expect(dense.awardCoverage).toBe(1);
  });

  it("merge keeps the strongest EVIDENCED status, never upgrades on zero evidence", () => {
    const existing = supplier({ status: "project_participant", evidence: [PORTAL] });
    const strongerNoEvidence = supplier({ status: "registered_supplier", evidence: [] });
    expect(mergeSupplierStatus(existing, strongerNoEvidence).status).toBe("project_participant"); // no evidence → no upgrade
    const strongerWithEvidence = supplier({ status: "registered_supplier", evidence: [PORTAL] });
    expect(mergeSupplierStatus(existing, strongerWithEvidence).status).toBe("registered_supplier");
    // never downgrades:
    const weaker = supplier({ status: "public_bidder", evidence: [PORTAL] });
    expect(mergeSupplierStatus(strongerWithEvidence, weaker).status).toBe("registered_supplier");
  });
});
