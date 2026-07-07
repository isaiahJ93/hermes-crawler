// Australian source-specific ranking profiles (Phase C — mirrors the Gulf
// news profiles in ranking/newsRankingProfiles.ts; deterministic, versioned,
// fetch-order only — never alters acceptance, never creates relationships).

import type { SourceRankingProfile } from "../ranking/ranker";
import { defaultSourceProfile } from "../ranking/ranker";

export const AU_PROFILE_VERSION = "au-ranking-profile-v1.0";

export const AU_RANKING_PROFILES: Record<string, SourceRankingProfile> = {
  "src.au.austender_atm": defaultSourceProfile("src.au.austender_atm", {
    positivePathPatterns: ["/atm", "/Atm"],
    negativePathPatterns: ["/login", "/registration", "/help", "/system-maintenance"],
    positiveTitlePatterns: ["request for tender", "approach to market", "eoi", "expression of interest", "rft", "rfq", "panel"],
    negativeTitlePatterns: ["how to", "user guide", "system"],
    preferredCategories: ["construction", "infrastructure", "water", "engineering"],
    lowValueCategories: ["office supplies", "travel"],
    dateWindowDays: 90,
    explorationRate: 0.1,
  }),
  "src.au.austender_cn": defaultSourceProfile("src.au.austender_cn", {
    positivePathPatterns: ["/cn", "/Cn"],
    negativePathPatterns: ["/login", "/help"],
    positiveTitlePatterns: ["contract notice", "awarded", "standing offer", "variation"],
    negativeTitlePatterns: ["how to", "user guide"],
    preferredCategories: ["construction", "infrastructure", "water", "engineering"],
    lowValueCategories: ["office supplies"],
    dateWindowDays: 180,
    explorationRate: 0.1,
  }),
  "src.au.tenders_vic": defaultSourceProfile("src.au.tenders_vic", {
    positivePathPatterns: ["/tender", "/contract", "/opportunit"],
    negativePathPatterns: ["/login", "/register", "/help", "/about"],
    positiveTitlePatterns: ["tender", "rft", "eoi", "contract", "panel"],
    negativeTitlePatterns: ["how to", "guide"],
    preferredCategories: ["construction", "infrastructure", "transport", "water"],
    lowValueCategories: [],
    dateWindowDays: 90,
    explorationRate: 0.15,
  }),
  "src.au.icn_gateway": defaultSourceProfile("src.au.icn_gateway", {
    positivePathPatterns: ["/project", "/opportunit"],
    negativePathPatterns: ["/login", "/join", "/about", "/news/media"],
    positiveTitlePatterns: ["work package", "project", "opportunity", "supplier"],
    negativeTitlePatterns: ["membership", "join"],
    preferredCategories: ["infrastructure", "construction", "energy"],
    lowValueCategories: [],
    explorationRate: 0.2,
  }),
  "src.au.anzip": defaultSourceProfile("src.au.anzip", {
    positivePathPatterns: ["/project"],
    negativePathPatterns: ["/about", "/contact"],
    positiveTitlePatterns: ["project", "pipeline", "construction", "preferred", "contract"],
    negativeTitlePatterns: [],
    preferredCategories: ["infrastructure"],
    lowValueCategories: [],
    explorationRate: 0.2,
  }),
};

/** The AU ranking profile for a source, or a tender-preferring default. */
export function auProfileFor(sourceId: string): SourceRankingProfile {
  return AU_RANKING_PROFILES[sourceId] ?? defaultSourceProfile(sourceId, {
    positivePathPatterns: ["/tender", "/atm", "/cn", "/contract", "/procurement", "/opportunit", "/project", "/suppl"],
    negativePathPatterns: ["/about", "/careers", "/login", "/privacy", "/accessibility"],
    positiveTitlePatterns: ["tender", "contract", "panel", "award", "eoi", "work package"],
    negativeTitlePatterns: ["careers", "privacy"],
  });
}
