// Contracts lint — invariant tests incl. the "never fabricate a mandatory_gate"
// negative cases (M1 gate requirement).

import { describe, expect, it } from "vitest";
import { lintArtifact } from "../../../src/contracts/lint";
import type {
  OpportunityPackage,
  Requirement,
  RequirementPackage,
} from "../../../src/contracts/types";

const NOW = "2026-07-03T05:00:00Z";

function validRequirement(over: Partial<Requirement> = {}): Requirement {
  return {
    requirementId: "req.adnoc.trade_licence",
    buyerId: "buyer.adnoc.general",
    requirementLayer: "portal_registration",
    requirementCategory: "legal",
    requirementStrength: "mandatory_gate",
    applicability: { jurisdiction: "UAE" },
    requiredEvidenceType: "registration_licence",
    exactSourceWording: "UNKNOWN",
    sourceUrl: "https://supplierhub.adnoc.ae/services/registration",
    sourceTier: "portal_sourced",
    retrievalTier: "headless_fetch",
    confidence: 0.9,
    verificationStatus: "verified",
    humanReviewRequired: false,
    firstSeenAt: "2026-06-27",
    lastConfirmedAt: NOW,
    changeHistory: [],
    ...over,
  };
}

function packageOf(reqs: Requirement[]): RequirementPackage {
  const summary = { portal_sourced: 0, document_sourced: 0, inferred_from_similar: 0, operator_assumed: 0 };
  for (const r of reqs) summary[r.sourceTier] += 1;
  return {
    packageId: "pkg.test",
    jobId: "job.test",
    buyerId: "buyer.adnoc.general",
    requirements: reqs,
    provenanceSummary: summary,
    humanReviewQueue: reqs
      .filter((r) => r.humanReviewRequired)
      .map((r) => ({
        queueId: `q.${r.requirementId}`,
        kind: "blocked_source" as const,
        refId: r.requirementId,
        checklist: ["confirm inside the portal"],
        createdAt: NOW,
      })),
  };
}

describe("requirement invariants", () => {
  it("accepts a properly sourced mandatory_gate", () => {
    expect(lintArtifact("requirement", validRequirement()).ok).toBe(true);
  });

  // P1 negatives — never fabricate a mandatory_gate.
  it("P1: rejects a gate on inferred_from_similar", () => {
    const r = lintArtifact("requirement", validRequirement({ sourceTier: "inferred_from_similar" }));
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.rule === "P1")).toBe(true);
  });

  it("P1: rejects a gate on operator_assumed", () => {
    const r = lintArtifact("requirement", validRequirement({ sourceTier: "operator_assumed" }));
    expect(r.errors.some((e) => e.rule === "P1")).toBe(true);
  });

  it("P1: rejects a gate whose source was never actually retrieved (blocked)", () => {
    const r = lintArtifact(
      "requirement",
      validRequirement({ retrievalTier: "blocked", humanReviewRequired: true }),
    );
    expect(r.errors.some((e) => e.rule === "P1")).toBe(true);
  });

  it("P1: rejects a gate resting on authenticated_human", () => {
    const r = lintArtifact(
      "requirement",
      validRequirement({ retrievalTier: "authenticated_human", humanReviewRequired: true }),
    );
    expect(r.errors.some((e) => e.rule === "P1")).toBe(true);
  });

  it("P2: rejects a sourced tier with empty sourceUrl", () => {
    const r = lintArtifact("requirement", validRequirement({ sourceUrl: " " }));
    expect(r.errors.some((e) => e.rule === "P2")).toBe(true);
  });

  it("P3: rejects a malformed capability id", () => {
    const r = lintArtifact("requirement", validRequirement({ requiredCapability: "trade licence" }));
    expect(r.errors.some((e) => e.rule === "P3")).toBe(true);
  });

  it("P4: rejects ICV outside UAE and mixed ICV/iktva", () => {
    const wrongJurisdiction = lintArtifact(
      "requirement",
      validRequirement({
        requirementCategory: "local_content",
        requirementStrength: "competitive_advantage",
        notes: "ICV certificate expected",
        applicability: { jurisdiction: "KSA" },
      }),
    );
    expect(wrongJurisdiction.errors.some((e) => e.rule === "P4")).toBe(true);

    const mixed = lintArtifact(
      "requirement",
      validRequirement({
        requirementCategory: "local_content",
        requirementStrength: "competitive_advantage",
        notes: "ICV / iktva local content",
      }),
    );
    expect(mixed.errors.some((e) => e.rule === "P4")).toBe(true);
  });

  it("P5: rejects a local-content gate that is not portal/document sourced", () => {
    const r = lintArtifact(
      "requirement",
      validRequirement({
        requirementCategory: "local_content",
        sourceTier: "inferred_from_similar",
        notes: "ICV programme",
      }),
    );
    expect(r.errors.some((e) => e.rule === "P5")).toBe(true);
  });

  it("AX1: blocked retrieval cannot carry wording and must route to humans", () => {
    const r = lintArtifact(
      "requirement",
      validRequirement({
        requirementStrength: "common_expectation",
        retrievalTier: "blocked",
        exactSourceWording: "Suppliers shall register.",
        humanReviewRequired: false,
      }),
    );
    const rules = r.errors.map((e) => e.rule);
    expect(rules).toContain("AX1");
    expect(r.errors.some((e) => e.path.includes("exactSourceWording"))).toBe(true);
    expect(r.errors.some((e) => e.path.includes("humanReviewRequired"))).toBe(true);
  });

  it("WORD: empty wording is rejected (UNKNOWN beats a blank)", () => {
    const r = lintArtifact("requirement", validRequirement({ exactSourceWording: "  " }));
    expect(r.errors.some((e) => e.rule === "WORD")).toBe(true);
  });
});

describe("requirement package invariants", () => {
  it("round-trips through JSON and stays lint-clean", () => {
    const pkg = packageOf([validRequirement(), validRequirement({ requirementId: "req.2", sourceTier: "inferred_from_similar", requirementStrength: "common_expectation" })]);
    const parsed = JSON.parse(JSON.stringify(pkg)) as RequirementPackage;
    expect(lintArtifact("requirement_package", parsed).ok).toBe(true);
  });

  it("SUMMARY: rejects a provenanceSummary that does not tally", () => {
    const pkg = packageOf([validRequirement()]);
    pkg.provenanceSummary.portal_sourced = 5;
    const r = lintArtifact("requirement_package", pkg);
    expect(r.errors.some((e) => e.rule === "SUMMARY")).toBe(true);
  });

  it("QUEUE: rejects humanReviewRequired without a queue item", () => {
    const pkg = packageOf([
      validRequirement({
        requirementId: "req.blocked",
        requirementStrength: "common_expectation",
        retrievalTier: "blocked",
        humanReviewRequired: true,
      }),
    ]);
    pkg.humanReviewQueue = [];
    const r = lintArtifact("requirement_package", pkg);
    expect(r.errors.some((e) => e.rule === "QUEUE")).toBe(true);
  });

  it("NFS: rejects any fused score field anywhere", () => {
    const pkg = packageOf([validRequirement()]) as RequirementPackage & { readinessScore?: number };
    pkg.readinessScore = 0.87;
    const r = lintArtifact("requirement_package", pkg);
    expect(r.errors.some((e) => e.rule === "NFS")).toBe(true);
  });
});

describe("opportunity package invariants", () => {
  function validOpportunity(): OpportunityPackage {
    const source = {
      sourceUrl: "https://www.adgpg.gov.ae/SCAPI/ADGEs/AlMaqtaa/Tender/List",
      retrievalTier: "headless_fetch" as const,
      sourceTier: "portal_sourced" as const,
      fetchedAt: NOW,
    };
    return {
      opportunityId: "abudhabi_adgpg:TND-1",
      buyerId: "buyer.adgpg.almaqtaa",
      buyer: { name: "Al Maqtaa", jurisdiction: "UAE", source },
      kind: "tender",
      geography: { country: "AE", emirateOrRegion: "Abu Dhabi" },
      sourceDocuments: [],
      confidence: 1,
      humanReviewRequired: false,
      firstSeenAt: NOW,
      lastConfirmedAt: NOW,
      changeHistory: [],
      provenance: [source],
    };
  }

  it("accepts a clean adapter-derived package and round-trips", () => {
    const parsed = JSON.parse(JSON.stringify(validOpportunity())) as OpportunityPackage;
    expect(lintArtifact("opportunity_package", parsed).ok).toBe(true);
  });

  it("AX1: blocked provenance without blockSignature is rejected", () => {
    const pkg = validOpportunity();
    pkg.provenance.push({
      sourceUrl: "https://supplierhub.adnoc.ae/",
      retrievalTier: "blocked",
      sourceTier: "portal_sourced",
      fetchedAt: NOW,
    });
    pkg.humanReviewRequired = true;
    const r = lintArtifact("opportunity_package", pkg);
    expect(r.errors.some((e) => e.rule === "AX1" && e.message.includes("blockSignature"))).toBe(true);
  });

  it("AX1: blocked provenance forces humanReviewRequired", () => {
    const pkg = validOpportunity();
    pkg.provenance.push({
      sourceUrl: "https://supplierhub.adnoc.ae/",
      retrievalTier: "blocked",
      sourceTier: "portal_sourced",
      fetchedAt: NOW,
      blockSignature: "imperva_tspd_200",
    });
    const r = lintArtifact("opportunity_package", pkg);
    expect(r.errors.some((e) => e.rule === "AX1" && e.path === "$.humanReviewRequired")).toBe(true);
  });

  it("SCHEMA: rejects a package with no provenance at all", () => {
    const pkg = validOpportunity();
    pkg.provenance = [];
    const r = lintArtifact("opportunity_package", pkg);
    expect(r.ok).toBe(false);
  });
});
