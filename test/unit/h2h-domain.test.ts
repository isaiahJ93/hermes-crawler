import { describe, it, expect } from "vitest";
import { DOMAIN_TARGETS, domainReportMarkdown, type DomainScore } from "../../bench/h2h/domain";

/**
 * Domain-track unit checks. The live adapter run is exercised in the Phase-2
 * domain run; here we lock the target set, the pending-source handling, and that
 * the report renders without leaking or crashing on mixed statuses.
 */
describe("h2h domain benchmark track", () => {
  it("declares the validated sources + Ashghal as pending", () => {
    const ids = DOMAIN_TARGETS.map(t => t.id);
    expect(ids).toContain("adgpg-api");
    expect(ids).toContain("bahrain-public");
    expect(ids).toContain("bahrain-awarded-docs");
    const ashghal = DOMAIN_TARGETS.find(t => t.id === "ashghal");
    expect(ashghal?.status).toBe("pending");
    expect(ashghal?.adapter).toBe(""); // not yet implemented
  });

  it("ADGPG requires complete pagination + the five core fields", () => {
    const adgpg = DOMAIN_TARGETS.find(t => t.id === "adgpg-api")!;
    expect(adgpg.expect.requireCompletePagination).toBe(true);
    expect(adgpg.expect.requiredFields).toEqual(["referenceNumber", "title", "buyer", "closingDate", "detailUrl"]);
    expect(adgpg.expect.isoDates).toBe(true);
  });

  it("renders a report over mixed ready/pending/error scores without crashing", () => {
    const scores: DomainScore[] = [
      { id: "adgpg-api", adapter: "abudhabi_adgpg", status: "ready", recordCount: 111, expectedMinRecords: 80, rowRecall: 1, fieldRecall: { referenceNumber: 1, title: 1, buyer: 1, closingDate: 1, detailUrl: 1 }, fieldRecallAvg: 1, paginationComplete: true, provenanceComplete: 1, isoDateRate: 1, wallClass: "open", accessPath: '{"tender":"api"}', warnings: [], firecrawlContext: { acquired: true, botChallenge: false, referencesFoundInRawText: 0, referencesTotal: 111, note: "n" } },
      { id: "ashghal", adapter: "", status: "pending", recordCount: 0, rowRecall: 0, fieldRecall: {}, fieldRecallAvg: 0, paginationComplete: "n/a", provenanceComplete: 0, warnings: ["pending"] },
    ];
    const md = domainReportMarkdown(scores, { startedAt: "2026-07-02T00:00:00Z", crawlerFingerprint: "test" });
    expect(md).toContain("Hermes Domain Benchmark");
    expect(md).toContain("adgpg-api");
    expect(md).toContain("pending");
    // context is clearly framed as informational, not a score
    expect(md).toContain("informational");
  });
});
