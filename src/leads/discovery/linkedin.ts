// LinkedIn / social enrichment policy (Phase 6G) — public + operator-assisted
// ONLY. This module is deliberately a POLICY GATE, not a scraper.
//
// Allowed inputs:
//   - a public LinkedIn company URL found on the company's OWN website
//     (companyResearchPipeline already extracts exactly this);
//   - operator-provided exports / operator-confirmed public facts;
//   - approved APIs if the operator supplies credentials (none configured).
//
// Forbidden (hard): authenticated session automation, personal-profile scraping
// at scale, account rotation, platform-control evasion, message automation,
// private email guessing. None of these code paths exist here — the only
// output for anything unresolved is a HumanReviewQueue item.

import type { HumanReviewItem } from "../../contracts/types";
import type { CompanyProfile } from "../../intel/types";
import { slugify } from "../../contracts/transform/opportunity";

export interface LinkedInEnrichment {
  companyDomain: string;
  publicCompanyUrl?: string; // from the company's own site only
  accepted: boolean;
  queueItem?: HumanReviewItem;
}

export function linkedInPolicy(profile: CompanyProfile, now: string): LinkedInEnrichment {
  if (profile.linkedinCompanyUrl) {
    return {
      companyDomain: profile.domain,
      publicCompanyUrl: profile.linkedinCompanyUrl,
      accepted: true,
    };
  }
  return {
    companyDomain: profile.domain,
    accepted: false,
    queueItem: {
      queueId: `q.linkedin.${slugify(profile.domain)}`,
      kind: "authenticated_human_confirmation",
      refId: `company:${profile.domain}`,
      checklist: [
        `No public LinkedIn company URL was found on ${profile.domain}'s own site.`,
        "Human (using their own access, within platform terms): locate the public company page URL, if one exists, and record it with the date.",
        "Do NOT collect personal-profile data; company-page URL and public company facts only.",
      ],
      createdAt: now,
    },
  };
}
