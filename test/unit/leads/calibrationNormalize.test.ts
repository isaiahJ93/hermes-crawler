// Phase-7 Moves 11+12+13+14 — calibration, field normalisation, search recovery,
// handoff (13+14 reuse Phase-6 primitives; tested here for Phase-7 wiring).

import { describe, expect, it } from "vitest";
import { buildCalibrationReport, proposeRankerChanges, type CalibrationObservation } from "../../../src/leads/ranking/calibration";
import { classifyNormalized, normalizeForMonitoring } from "../../../src/leads/live/monitoringNormalize";
import { buildBodyRecoveryQuery, recordBodyRecovery } from "../../../src/leads/discovery/searchTemplates";
import { validateBodyDerivedHandoff } from "../../../src/leads/output/proposalValidation";
import type { OpportunityLinkagePath } from "../../../src/leads/engines/opportunityLinkageV3";

function obs(over: Partial<CalibrationObservation>): CalibrationObservation {
  return { candidateId: "c", predictedBand: "fetch_first", predictedScore: 20, actualBodyRelevant: true, relationCandidates: 2, acceptedEdges: 1, sourceId: "src.a", contentType: "article", ...over };
}

describe("ranking calibration (Move 11)", () => {
  it("reports band precision and over/under-predicted sources", () => {
    const report = buildCalibrationReport([
      obs({ sourceId: "src.good", acceptedEdges: 1 }),
      obs({ sourceId: "src.bad", predictedBand: "fetch_first", acceptedEdges: 0 }),
      obs({ sourceId: "src.bad", predictedBand: "high", acceptedEdges: 0 }),
      obs({ sourceId: "src.bad", predictedBand: "fetch_first", acceptedEdges: 0 }),
      obs({ sourceId: "src.surprise", predictedBand: "exploration", acceptedEdges: 2 }),
    ]);
    expect(report.overPredicted).toContain("src.bad");
    expect(report.underPredicted).toContain("src.surprise");
    expect(report.bandPrecision["fetch_first"]!.precision).toBeLessThan(1);
  });

  it("proposes ranker changes — never auto-activates", () => {
    const report = buildCalibrationReport([
      obs({ sourceId: "src.bad", predictedBand: "fetch_first", acceptedEdges: 0 }),
      obs({ sourceId: "src.bad", predictedBand: "high", acceptedEdges: 0 }),
      obs({ sourceId: "src.bad", predictedBand: "fetch_first", acceptedEdges: 0 }),
    ]);
    const props = proposeRankerChanges(report);
    expect(props.length).toBeGreaterThan(0);
    expect(props.every((p) => p.autonomousActivation === false && p.requiresOperatorApproval)).toBe(true);
  });
});

describe("monitoring field normalisation (Move 12)", () => {
  it("strips dynamic noise (timestamps, view counters, cookie banners)", () => {
    const n = normalizeForMonitoring("Tender scope fixed. Updated: 3:45pm. Views: 1,234. We use cookies to improve.");
    expect(n.strippedLabels).toContain("social_counter");
    expect(n.normalized).not.toMatch(/1,234/);
  });

  it("dynamic-only change is COSMETIC, not material (the Phase-6 Pilot-C fix)", () => {
    const prev = { raw: "Tender scope fixed. Views: 100. Updated 2:00pm. Trending: solar, water." };
    const curr = { raw: "Tender scope fixed. Views: 350. Updated 4:15pm. Trending: gas, grid." };
    expect(classifyNormalized(prev, curr).classification).toBe("cosmetic");
  });

  it("a real structured field change (deadline) IS material — recall preserved", () => {
    const prev = { raw: "Tender open. Views: 100.", fields: { deadline: "2026-08-01" as string } };
    const curr = { raw: "Tender open. Views: 200.", fields: { deadline: "2026-08-15" as string } };
    const r = classifyNormalized(prev, curr);
    expect(r.classification).toBe("material");
    expect(r.changedFields).toContain("deadline");
  });

  it("no change at all is unchanged", () => {
    expect(classifyNormalized({ raw: "same" }, { raw: "same" }).classification).toBe("unchanged");
  });
});

describe("search recovery (Move 13) + handoff (Move 14) Phase-7 wiring", () => {
  it("search recovery builds official-domain queries; evidence only after fetch", () => {
    expect(buildBodyRecoveryQuery({ case: "award_pdf", officialDomain: "neom.com", project: "The Line" })).toContain("site:neom.com");
    expect(recordBodyRecovery({ case: "missing_official_article", officialDomain: "neom.com" }, "https://neom.com/news/x", false, () => true).becameEvidence).toBe(false);
  });

  it("handoff: a ranked-derived direct path with clean boundary is eligible", () => {
    const path: OpportunityLinkagePath = { companyId: "c", edges: [], directCapabilityRefs: [], timingRefs: [], sourceCoverage: { sources: 2, authoritative: true }, conflicts: { conflicts: [] }, pathStrength: "direct", missingLinks: [], whyNow: ["now"], operatorReviewRequired: true };
    const r = validateBodyDerivedHandoff({ path, proposal: { ocid: "hermes-x", sourcePortal: "adgpg", title: "HVAC", buyerName: "B", status: "active" } });
    expect(r.eligible).toBe(true);
  });
});
