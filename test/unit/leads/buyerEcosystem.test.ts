// Phase-3 Moves 4+5 — buyer ecosystem + source expansion tests.

import { describe, expect, it } from "vitest";
import {
  mergeEcosystem, validateEcosystem, type BuyerEcosystem, type EcosystemSupplier,
} from "../../../src/leads/graph/buyerEcosystem";
import { seedSources } from "../../../src/leads/registry/seed";
import { validateSources } from "../../../src/leads/registry/types";
import type { SourceRef } from "../../../src/contracts/types";

const NOW = "2026-07-04T07:00:00.000Z";
const PORTAL: SourceRef = { sourceUrl: "https://portal/x", retrievalTier: "browser_retrieval", sourceTier: "portal_sourced", fetchedAt: NOW };

function ecoOf(suppliers: EcosystemSupplier[]): BuyerEcosystem {
  return {
    buyerId: "buyer.adgpg.dmt", buyerName: "DMT",
    procurementPortals: [], workGroups: [], categoryCodes: [], knownProjects: [],
    knownConsultants: [], knownEPCs: [], knownSuppliers: suppliers, historicAwards: [],
    registrationPathways: [], prequalificationPathways: [], recurringRequirements: [],
    likelyFuturePackages: [], provenance: [], firstSeenAt: NOW, lastConfirmedAt: NOW,
  };
}

describe("buyer ecosystem (Move 4)", () => {
  it("registered_supplier status requires portal/document evidence", () => {
    const bad = ecoOf([{ companyId: "c1", name: "C1", status: "registered_supplier", evidence: [], firstSeenAt: NOW, lastConfirmedAt: NOW }]);
    expect(validateEcosystem(bad).length).toBeGreaterThan(0);
    const good = ecoOf([{ companyId: "c1", name: "C1", status: "registered_supplier", evidence: [PORTAL], firstSeenAt: NOW, lastConfirmedAt: NOW }]);
    expect(validateEcosystem(good)).toEqual([]);
  });

  it("distinguishes supplier statuses; unknown/likely need no evidence", () => {
    const eco = ecoOf([
      { companyId: "c2", name: "C2", status: "likely_relevant_supplier", evidence: [], firstSeenAt: NOW, lastConfirmedAt: NOW },
      { companyId: "c3", name: "C3", status: "unknown_status", evidence: [], firstSeenAt: NOW, lastConfirmedAt: NOW },
      { companyId: "c4", name: "C4", status: "award_recipient", evidence: [PORTAL], firstSeenAt: NOW, lastConfirmedAt: NOW },
    ]);
    expect(validateEcosystem(eco)).toEqual([]);
  });

  it("merge keeps the highest EVIDENCED status, never downgrades", () => {
    const existing = ecoOf([{ companyId: "c5", name: "C5", status: "award_recipient", evidence: [PORTAL], firstSeenAt: NOW, lastConfirmedAt: NOW }]);
    const merged = mergeEcosystem(existing, {
      buyerId: "buyer.adgpg.dmt",
      knownSuppliers: [{ companyId: "c5", name: "C5", status: "registered_supplier", evidence: [PORTAL], firstSeenAt: NOW, lastConfirmedAt: NOW }],
    }, NOW);
    expect(merged.knownSuppliers[0]!.status).toBe("registered_supplier"); // upgraded with evidence
    // A no-evidence "upgrade" is refused.
    const merged2 = mergeEcosystem(merged, {
      buyerId: "buyer.adgpg.dmt",
      knownSuppliers: [{ companyId: "c5", name: "C5", status: "registered_supplier", evidence: [], firstSeenAt: NOW, lastConfirmedAt: NOW }],
    }, NOW);
    expect(merged2.knownSuppliers[0]!.status).toBe("registered_supplier"); // stays, not downgraded
  });

  it("merge unions portals/workgroups/projects without duplicates", () => {
    const merged = mergeEcosystem(
      { ...ecoOf([]), procurementPortals: ["p1"], knownProjects: ["proj1"] },
      { buyerId: "buyer.adgpg.dmt", procurementPortals: ["p1", "p2"], knownProjects: ["proj2"] },
      NOW,
    );
    expect(merged.procurementPortals.sort()).toEqual(["p1", "p2"]);
    expect(merged.knownProjects.sort()).toEqual(["proj1", "proj2"]);
  });
});

describe("targeted source expansion (Move 5)", () => {
  it("seed still validates with the new families (no duplicate identities)", () => {
    expect(validateSources(seedSources())).toEqual([]);
  });

  it("adds real company-discovery and project-discovery sources", () => {
    const ids = seedSources().map((s) => s.sourceId);
    expect(ids).toContain("src.directory.icv_moiat");
    expect(ids).toContain("src.trade.adipec_exhibitors");
    expect(ids).toContain("src.project.ewec");
    expect(ids).toContain("src.project.neom");
  });

  it("every new source has a real URL, authority and provenance policy", () => {
    for (const s of seedSources().filter((x) => x.sourceId.startsWith("src.directory.") || x.sourceId.startsWith("src.project.") || x.sourceId.startsWith("src.trade."))) {
      expect(s.baseUrl).toMatch(/^https:\/\//);
      expect(s.provenancePolicy.length).toBeGreaterThan(0);
      expect(["official_primary", "official_secondary", "reputable_secondary"]).toContain(s.authority);
    }
  });
});
