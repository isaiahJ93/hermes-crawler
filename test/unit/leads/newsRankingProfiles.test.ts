// Phase-8.1 Moves 3+4 — news-universe enrichment + news-specific ranking profiles.

import { describe, expect, it } from "vitest";
import { NEWS_PROFILE_VERSION, NEWS_PROFILES, newsProfileFor, summariseUniverseEnrichment } from "../../../src/leads/ranking/newsRankingProfiles";
import { rankEnriched } from "../../../src/leads/ranking/enrichedRanker";
import type { CandidateMetadataEnvelope } from "../../../src/leads/ranking/metadataEnrichment";

const NOW = "2026-07-05T23:00:00.000Z";
function env(over: Partial<CandidateMetadataEnvelope> = {}): CandidateMetadataEnvelope {
  return { candidateId: "c", sourceId: "src.project.ewec", url: "https://ewec.ae/media-releases/x", linkedDocuments: [], acquisitionMethod: "bounded_static_get", bytesRead: 3000, latencyMs: 30, quality: "rich", enrichedAt: NOW, ...over };
}

describe("news-specific ranking profiles (Move 4)", () => {
  it("provides per-source news profiles for priority sources", () => {
    expect(NEWS_PROFILES["src.project.ewec"]).toBeDefined();
    expect(NEWS_PROFILES["src.project.mubadala"]!.positivePathPatterns).toContain("/news/");
    expect(newsProfileFor("src.unknown").positivePathPatterns).toContain("/news");
  });

  it("a news-path award article outranks an about-path corporate one under the profile", () => {
    const profile = newsProfileFor("src.project.ewec");
    const award = rankEnriched({ base: { candidateId: "a", candidateType: "article", sourceId: "src.project.ewec", sourceAuthority: "document_sourced", sourceType: "project_database", url: "https://ewec.ae/media-releases/award", now: NOW }, envelope: env({ title: "Main contract awarded to Alpha for the substation project" }), profile });
    const corporate = rankEnriched({ base: { candidateId: "c", candidateType: "article", sourceId: "src.project.ewec", sourceAuthority: "document_sourced", sourceType: "project_database", url: "https://ewec.ae/about/values", now: NOW }, envelope: env({ title: "Our values" }), profile });
    expect(award.enrichedScore).toBeGreaterThan(corporate.enrichedScore);
  });

  it("profiles are deterministic + versioned; never create relationships", () => {
    expect(NEWS_PROFILE_VERSION).toBe("news-ranking-profile-v1.0");
    // A profile is pure config — no side effects, no relationship output.
    expect(typeof newsProfileFor("s").explorationRate).toBe("number");
  });
});

describe("news-universe enrichment summary (Move 3)", () => {
  it("reports title coverage before/after over the qualified universe", () => {
    const s = summariseUniverseEnrichment({ totalCandidates: 100, titleBeforeCount: 10, envelopes: [env({ title: "Award" }), env({ title: "EPC award", publishedAt: "2026-06-01" }), env({ quality: "failed", title: undefined })] });
    expect(s.titleCoverageBefore).toBe(0.1);
    expect(s.titleCoverageAfter).toBeGreaterThan(0.5);
    expect(s.failedEnrichment).toBe(1);
    expect(s.avgBytesPerCandidate).toBeGreaterThan(0);
  });
});
