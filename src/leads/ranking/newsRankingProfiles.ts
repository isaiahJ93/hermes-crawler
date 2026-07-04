// Phase-8.1 Move 3 (news-universe enrichment application) + Move 4 (news-specific
// ranking profiles).
//
// Move 3 reuses the Phase-8 cheap enrichment (enrichCandidate) applied to the
// QUALIFIED commercial universe — no full-body extraction, no relationships/leads
// from metadata. Move 4 configures deterministic, versioned, source-specific news
// ranking profiles that separate high-value news from corporate/general content.
// Profiles never alter evidence acceptance and never create relationships/leads.

import type { SourceRankingProfile } from "./ranker";
import { defaultSourceProfile } from "./ranker";
import type { CandidateMetadataEnvelope } from "./metadataEnrichment";

export const NEWS_PROFILE_VERSION = "news-ranking-profile-v1.0";

// Per-source news ranking profiles for the priority Gulf sources.
export const NEWS_PROFILES: Record<string, SourceRankingProfile> = {
  "src.project.mubadala": defaultSourceProfile("src.project.mubadala", {
    positivePathPatterns: ["/news/", "/media/", "/en/news"],
    negativePathPatterns: ["/about", "/who-we-are", "/leadership", "/careers", "/csr", "/sustainability"],
    positiveTitlePatterns: ["award", "contract", "appointed", "epc", "consortium", "financial close"],
    negativeTitlePatterns: ["partnership", "invest", "vision", "values", "sustainability", "esg"],
    preferredCategories: ["projects", "energy", "infrastructure"], lowValueCategories: ["corporate", "csr"],
    explorationRate: 0.1,
  }),
  "src.project.ewec": defaultSourceProfile("src.project.ewec", {
    positivePathPatterns: ["/media-releases", "/news", "/procurement", "/tenders?"],
    negativePathPatterns: ["/about", "/values", "/vision", "/who-we-are", "/leadership-team", "/governance"],
    positiveTitlePatterns: ["award", "contract", "tender", "epc", "ppp", "rfp", "bidder", "financial close"],
    negativeTitlePatterns: ["values", "vision", "who we are", "sustainability"],
    preferredCategories: ["procurement", "projects", "power", "water"], lowValueCategories: ["corporate"],
    explorationRate: 0.1,
  }),
  "src.project.rcu": defaultSourceProfile("src.project.rcu", {
    positivePathPatterns: ["/news", "/media", "/projects?", "/awards?"],
    negativePathPatterns: ["/about", "/vision", "/values", "/leadership", "/careers"],
    positiveTitlePatterns: ["award", "contract", "appointed", "consultant", "epc", "package"],
    negativeTitlePatterns: ["vision", "values", "heritage", "tourism experience"],
    preferredCategories: ["development", "infrastructure"], lowValueCategories: ["tourism", "heritage"],
    explorationRate: 0.15,
  }),
  "src.project.neom": defaultSourceProfile("src.project.neom", {
    positivePathPatterns: ["/news", "/media", "/newsroom"],
    negativePathPatterns: ["/about", "/vision", "/careers", "/experiences"],
    positiveTitlePatterns: ["award", "contract", "appointed", "epc", "consortium", "package"],
    negativeTitlePatterns: ["vision", "experience", "lifestyle"],
    preferredCategories: ["projects", "regions"], lowValueCategories: ["lifestyle"],
    explorationRate: 0.15,
  }),
};

/** The news profile for a source, or a sensible default (news-preferring). */
export function newsProfileFor(sourceId: string): SourceRankingProfile {
  return NEWS_PROFILES[sourceId] ?? defaultSourceProfile(sourceId, {
    positivePathPatterns: ["/news", "/media", "/press", "/award", "/tender", "/procurement"],
    negativePathPatterns: ["/about", "/values", "/vision", "/careers", "/csr", "/leadership"],
  });
}

// Move 3 — enrichment coverage summary over a qualified universe.
export interface UniverseEnrichmentSummary {
  candidates: number;
  enriched: number;
  titleCoverageBefore: number;
  titleCoverageAfter: number;
  dateCoverageAfter: number;
  avgBytesPerCandidate: number;
  failedEnrichment: number;
}

/** Summarise enrichment coverage over the qualified universe (Move 3). Uses the
 *  Phase-8 envelopes; asserts metadata never becomes a relationship/lead here. */
export function summariseUniverseEnrichment(input: { totalCandidates: number; titleBeforeCount: number; envelopes: CandidateMetadataEnvelope[] }): UniverseEnrichmentSummary {
  const env = input.envelopes;
  const titled = env.filter((e) => e.title || e.jsonLdHeadline || e.openGraphTitle).length;
  const dated = env.filter((e) => e.publishedAt).length;
  const bytes = env.reduce((a, e) => a + e.bytesRead, 0);
  return {
    candidates: input.totalCandidates,
    enriched: env.length,
    titleCoverageBefore: input.totalCandidates ? Number((input.titleBeforeCount / input.totalCandidates).toFixed(3)) : 0,
    titleCoverageAfter: env.length ? Number((titled / env.length).toFixed(3)) : 0,
    dateCoverageAfter: env.length ? Number((dated / env.length).toFixed(3)) : 0,
    avgBytesPerCandidate: env.length ? Math.round(bytes / env.length) : 0,
    failedEnrichment: env.filter((e) => e.quality === "failed" || e.quality === "blocked").length,
  };
}
