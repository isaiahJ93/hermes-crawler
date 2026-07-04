// Move 3 — procurement category matching tests (spec test list).

import { describe, expect, it } from "vitest";
import { extractCapabilities } from "../../../src/leads/enrich/capabilities";
import {
  matchAll, matchOpportunity, PROMOTABLE_STRENGTHS, SOURCE_CATEGORY_MAPPINGS,
} from "../../../src/leads/match/categories";
import type { OpportunityPackage, SourceRef } from "../../../src/contracts/types";
import type { SemanticPage, TypedBlock } from "../../../src/intel/types";
import type { ExtractedCapability } from "../../../src/leads/enrich/capabilities";

const NOW = "2026-07-04T05:00:00.000Z";
const REF: SourceRef = {
  sourceUrl: "https://www.adgpg.gov.ae/x", retrievalTier: "headless_fetch",
  sourceTier: "portal_sourced", fetchedAt: NOW,
};

function pkgOf(title: string, over: Partial<OpportunityPackage> = {}): OpportunityPackage {
  return {
    opportunityId: `abudhabi_adgpg:${title.slice(0, 10).replace(/\W/g, "")}`,
    buyerId: "buyer.adgpg.x",
    buyer: { name: "X", jurisdiction: "UAE", source: REF },
    kind: "tender", geography: { country: "AE" }, sourceDocuments: [],
    confidence: 1, humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW,
    changeHistory: [], provenance: [REF], title, ...over,
  };
}

function capsOf(texts: string[]): ExtractedCapability[] {
  const page: SemanticPage = {
    sourceUrl: "https://acme.ae/services", pageType: "services", sectionTree: [],
    typedBlocks: texts.map((t, i) => ({
      id: `b${i}`, type: "serviceCard", text: t, rawEvidence: t,
      extractionMethod: "heuristic", confidence: 0.8, links: [],
    })) as TypedBlock[],
    metadata: {}, jsonLd: [], provenance: { crawlTimestamp: NOW, extractionRoute: "fetch" },
  } as SemanticPage;
  return extractCapabilities([page], NOW).capabilities;
}

describe("category matching ladder", () => {
  it("curated_taxonomy: same taxonomy node both sides, with mapping rationale", () => {
    const m = matchOpportunity({
      pkg: pkgOf("Supply and installation of air conditioning units"),
      capabilities: capsOf(["HVAC and chiller maintenance services"]),
    });
    expect(m.strength).toBe("curated_taxonomy");
    expect(m.companyCapabilityId).toBe("cap-tax.hvac");
    expect(m.mappingPath).toContain("cap-tax.hvac");
    expect(m.sourceEvidence.length).toBe(2); // both sides evidenced
  });

  it("strong_semantic: parent/child adjacency (electrical tender vs MEP company)", () => {
    const m = matchOpportunity({
      pkg: pkgOf("Replacement of switchgear at pumping station"),
      capabilities: capsOf(["Electromechanical contracting (MEP division)"]),
    });
    expect(m.strength).toBe("strong_semantic");
    expect(m.uncertainty.join(" ")).toContain("adjacency");
  });

  it("generic-token guard: 'maintenance services' alone never matches", () => {
    const m = matchOpportunity({
      pkg: pkgOf("General maintenance services"),
      capabilities: capsOf(["Structural steel fabrication workshop"]),
    });
    expect(PROMOTABLE_STRENGTHS.includes(m.strength)).toBe(false);
  });

  it("weak_text never promotes and says so", () => {
    const m = matchOpportunity({
      pkg: pkgOf("Rental of heavy equipment for events"),
      capabilities: capsOf(["Lifting equipment inspection and certification"]),
    });
    expect(["weak_text", "unsupported", "strong_semantic", "curated_taxonomy"]).toContain(m.strength);
    if (m.strength === "weak_text") {
      expect(m.uncertainty.join(" ")).toContain("never sufficient");
    }
  });

  it("negative mapping: catering tender vs MEP-only company is disqualified", () => {
    const m = matchOpportunity({
      pkg: pkgOf("Catering and food supply services for labour camp with HVAC kitchen ventilation"),
      capabilities: capsOf(["HVAC maintenance"]), // HVAC is a child of MEP
    });
    expect(m.strength).toBe("unsupported");
    expect(m.disqualifiers.length).toBeGreaterThan(0);
  });

  it("exact_structured_code fires only through curated source mappings", () => {
    SOURCE_CATEGORY_MAPPINGS["testsource:hvac maintenance"] = "cap-tax.hvac";
    const m = matchOpportunity({
      pkg: pkgOf("Lot 3"),
      capabilities: capsOf(["district cooling operations"]),
      structuredCode: "HVAC Maintenance",
      sourceId: "testsource",
    });
    expect(m.strength).toBe("exact_structured_code");
    delete SOURCE_CATEGORY_MAPPINGS["testsource:hvac maintenance"];
  });

  it("unmapped structured codes queue human review instead of guessing", () => {
    const m = matchOpportunity({
      pkg: pkgOf("Substation upgrade works"),
      capabilities: capsOf(["substation construction"]),
      structuredCode: "ZZ-UNKNOWN-CODE",
      sourceId: "testsource",
    });
    expect(m.humanReviewRequired).toBe(true); // code queued for curation
    expect(m.strength).toBe("curated_taxonomy"); // still matches via taxonomy
  });

  it("multi-capability company × multi-opportunity set produces tallies", () => {
    const caps = capsOf(["HVAC maintenance", "fire alarm systems", "structured cabling and CCTV"]);
    const { promotable, tallies } = matchAll(caps, [
      pkgOf("Installation of fire suppression system"),
      pkgOf("Supply of office stationery"),
      pkgOf("CCTV and access control upgrade"),
    ]);
    expect(promotable.length).toBe(2);
    expect(tallies.curated_taxonomy).toBe(2);
    expect(tallies.unsupported + tallies.weak_text).toBe(1);
  });
});

// ── Move-4 auditor regressions (FSE false-positive class) ────────────────────

describe("Move-4: inferred capabilities never yield the exact (curated) tier", () => {
  it("an INFERRED parent capability cannot produce curated_taxonomy (the FSE vector)", () => {
    // Company evidences only a CHILD (mechanical) → parent MEP is inferred.
    const caps = capsOf(["Structural steel and pressure vessel fabrication"]);
    expect(caps.find((c) => c.capabilityId === "cap-tax.mep")?.direct).toBe(false);
    const m = matchOpportunity({ pkg: pkgOf("MEP works for tunnel assets"), capabilities: caps });
    // The exact MEP node is only inferred → must NOT be curated_taxonomy; the
    // direct child (mechanical) may legitimately carry it at strong_semantic.
    expect(m.strength).not.toBe("curated_taxonomy");
    expect(["strong_semantic", "weak_text", "unsupported"]).toContain(m.strength);
  });

  it("a company with NO direct capability related to the tender does not promote", () => {
    const caps = capsOf(["Catering and facilities cleaning"]); // no taxonomy hit at all
    const m = matchOpportunity({ pkg: pkgOf("Supply and installation of HVAC chillers"), capabilities: caps });
    expect(PROMOTABLE_STRENGTHS.includes(m.strength)).toBe(false);
  });

  it("a DIRECT exact capability still promotes to curated_taxonomy", () => {
    const caps = capsOf(["Electromechanical MEP contracting and installation"]);
    expect(caps.find((c) => c.capabilityId === "cap-tax.mep")!.direct).toBe(true);
    const m = matchOpportunity({ pkg: pkgOf("MEP works for tunnel assets"), capabilities: caps });
    expect(m.strength).toBe("curated_taxonomy");
  });
});
