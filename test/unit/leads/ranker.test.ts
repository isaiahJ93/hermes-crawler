// Phase-7 Moves 3+4 — deterministic ranking engine + source profiles tests.

import { describe, expect, it } from "vitest";
import { defaultSourceProfile, rankBatch, rankCandidate, RANKER_VERSION } from "../../../src/leads/ranking/ranker";
import { computeFeatures, type CandidateInput } from "../../../src/leads/ranking/features";

const NOW = "2026-07-05T11:00:00.000Z";
function feat(over: Partial<CandidateInput>) {
  return computeFeatures({ candidateId: "c", candidateType: "article", sourceId: "src.mubadala", sourceAuthority: "document_sourced", sourceType: "project_database", url: "https://x/news/a", now: NOW, ...over });
}

describe("deterministic ranking engine (Move 3)", () => {
  it("award article ranks fetch_first/high; about page rejects/defers", () => {
    const award = rankCandidate(feat({ candidateId: "award", title: "Main contract awarded for substation EPC package", url: "https://x/news/award-epc", publishedAt: "2026-06-20" }));
    const about = rankCandidate(feat({ candidateId: "about", title: "Our values and vision", url: "https://x/about/values" }));
    expect(["fetch_first", "high"]).toContain(award.priorityBand);
    expect(award.totalScore).toBeGreaterThan(about.totalScore);
    expect(["defer", "reject", "exploration"]).toContain(about.priorityBand);
  });

  it("generic partnership/investment ranks BELOW an award (no award-weight)", () => {
    const partnership = rankCandidate(feat({ candidateId: "p", title: "Company announces strategic partnership and investment", url: "https://x/news/partnership" }));
    const award = rankCandidate(feat({ candidateId: "a", title: "Contract awarded to Alpha LLC", url: "https://x/news/award" }));
    expect(award.totalScore).toBeGreaterThan(partnership.totalScore);
  });

  it("careers page is a hard reject", () => {
    expect(rankCandidate(feat({ candidateId: "c", title: "Careers at NEOM", url: "https://x/careers/apply" })).priorityBand).toBe("reject");
  });

  it("exact known-entity match boosts priority; every score is explainable", () => {
    const withEntity = rankCandidate(feat({ candidateId: "e", title: "ADNOC awards contract", url: "https://x/news/adnoc", knownEntities: { buyerIds: ["buyer.adnoc"] } }));
    const without = rankCandidate(feat({ candidateId: "n", title: "Authority awards contract", url: "https://x/news/generic" }));
    expect(withEntity.totalScore).toBeGreaterThan(without.totalScore);
    expect(withEntity.reasons.length).toBeGreaterThan(0);
    expect(withEntity.componentScores.entity).toBeGreaterThan(0);
    expect(withEntity.rankerVersion).toBe(RANKER_VERSION);
  });

  it("award-notice PDF gets structure boost + expected relationship types", () => {
    const doc = rankCandidate(feat({ candidateId: "d", candidateType: "document", title: "Award notice", url: "https://x/docs/award.pdf", fileName: "award-notice.pdf", mimeType: "application/pdf" }));
    expect(doc.componentScores.structure).toBeGreaterThan(0);
    expect(doc.expectedRelationshipTypes).toContain("AWARDED_CONTRACT_FOR");
  });

  it("stale article decays; duplicate is penalised", () => {
    const stale = rankCandidate(feat({ candidateId: "s", title: "Old award", url: "https://x/news/old", publishedAt: "2023-01-01", missionWindowDays: 365 }));
    expect(stale.componentScores.temporal).toBeLessThan(0);
    const dup = rankCandidate(feat({ candidateId: "d", title: "Award", url: "https://x/news/a", prior: { duplicateKnown: true } }));
    expect(dup.componentScores.duplicatePenalty).toBeLessThan(0);
  });

  it("ranking is deterministic + reproducible", () => {
    const a = rankCandidate(feat({ candidateId: "x", title: "Contract awarded", url: "https://x/news/award" }));
    const b = rankCandidate(feat({ candidateId: "x", title: "Contract awarded", url: "https://x/news/award" }));
    expect(a.totalScore).toBe(b.totalScore);
    expect(a.priorityBand).toBe(b.priorityBand);
  });
});

describe("source-specific ranking profiles (Move 4)", () => {
  it("a source-preferred path boosts; a source-low-value path penalises", () => {
    const profile = defaultSourceProfile("src.mubadala", { positivePathPatterns: ["/projects/"], negativePathPatterns: ["/lifestyle/"] });
    const preferred = rankCandidate(feat({ candidateId: "p", title: "Project award", url: "https://x/projects/award" }), profile);
    const lowValue = rankCandidate(feat({ candidateId: "l", title: "Project award", url: "https://x/lifestyle/award" }), profile);
    expect(preferred.totalScore).toBeGreaterThan(lowValue.totalScore);
  });

  it("profiles never override the hard careers reject", () => {
    const profile = defaultSourceProfile("s", { positiveTitlePatterns: ["careers"] });
    expect(rankCandidate(feat({ candidateId: "c", title: "Careers", url: "https://x/careers/x" }), profile).priorityBand).toBe("reject");
  });

  it("rankBatch orders by descending fetch priority", () => {
    const batch = rankBatch([
      { features: feat({ candidateId: "about", title: "Our values", url: "https://x/about" }) },
      { features: feat({ candidateId: "award", title: "EPC contract awarded", url: "https://x/news/epc-award" }) },
    ]);
    expect(batch[0]!.candidateId).toBe("award");
  });
});
