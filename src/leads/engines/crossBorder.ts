// Phase-3 Move 10 — cross-border recall.
//
// Finds suppliers proven in one Gulf market that may be strong Vaultry
// prospects for an adjacent buyer ecosystem. NEVER infers legal eligibility —
// every cross-border lead exposes eligibility uncertainty and routes local
// eligibility to human review.

import type { SourceRef, HumanReviewItem } from "../../contracts/types";

export type GulfMarket = "AE" | "SA" | "QA" | "BH" | "OM" | "KW";

// Adjacency: which target markets are plausible for a company proven in a home
// market. All Gulf markets are commercially adjacent; this just bounds the fan.
const ADJACENT: Record<GulfMarket, GulfMarket[]> = {
  AE: ["SA", "QA", "OM", "BH"],
  SA: ["AE", "QA", "BH", "KW"],
  QA: ["AE", "SA", "BH"],
  BH: ["SA", "AE", "QA", "KW"],
  OM: ["AE", "SA"],
  KW: ["SA", "BH"],
};

export interface CrossBorderInput {
  companyId: string;
  companyName: string;
  homeMarkets: GulfMarket[]; // where geographic operation is EVIDENCED
  directCapabilities: string[]; // cap-tax ids (direct only)
  projectEvidence: string[]; // evidenced project history
  targetMarket: GulfMarket;
  targetBuyerEcosystem?: string; // the buyer we're matching them to
  registrationEvidenced: boolean; // registered in the target market? (evidenced)
  provenance: SourceRef[];
  now: string;
}

export interface CrossBorderLead {
  companyId: string;
  companyName: string;
  homeMarkets: GulfMarket[];
  targetMarket: GulfMarket;
  matchedCapabilities: string[];
  crossBorderRationale: string;
  registrationPathwayNeeded: boolean;
  eligibilityUncertainty: string; // ALWAYS present
  confidence: number;
  humanReviewItem: HumanReviewItem; // local eligibility → human review
  provenance: SourceRef[];
  qualifies: boolean;
}

/** Evaluate a company for a cross-border opportunity. Requires direct
 *  capability + geographic history + a rationale; never asserts legal
 *  eligibility. */
export function evaluateCrossBorder(input: CrossBorderInput): CrossBorderLead {
  const homeAdjacent = input.homeMarkets.some((m) => ADJACENT[m].includes(input.targetMarket) || m === input.targetMarket);
  const hasCapability = input.directCapabilities.length > 0;
  const hasHistory = input.projectEvidence.length > 0 || input.homeMarkets.length > 0;

  const qualifies = homeAdjacent && hasCapability && hasHistory;
  const rationaleParts = [
    `proven in ${input.homeMarkets.join(", ")}`,
    hasCapability ? `direct capabilities ${input.directCapabilities.join(", ")}` : "no direct capability",
    input.projectEvidence.length > 0 ? `${input.projectEvidence.length} project reference(s)` : "no project references",
    `target market ${input.targetMarket}${homeAdjacent ? " (commercially adjacent)" : " (NOT adjacent — weak)"}`,
  ];

  const humanReviewItem: HumanReviewItem = {
    queueId: `q.crossborder.${input.companyId}.${input.targetMarket}`,
    kind: "authenticated_human_confirmation",
    refId: `${input.companyId}:${input.targetMarket}`,
    checklist: [
      `Cross-border lead: ${input.companyName} (home: ${input.homeMarkets.join(", ")}) → target ${input.targetMarket}${input.targetBuyerEcosystem ? ` / ${input.targetBuyerEcosystem}` : ""}.`,
      `Legal eligibility in ${input.targetMarket} is NOT inferred. Operator must confirm: local registration/agency requirements, ${input.registrationEvidenced ? "registration is evidenced" : "registration status UNKNOWN"}, and any local-content or licensing constraints.`,
      "Do not treat capability + adjacency as eligibility.",
    ],
    createdAt: input.now,
  };

  return {
    companyId: input.companyId,
    companyName: input.companyName,
    homeMarkets: input.homeMarkets,
    targetMarket: input.targetMarket,
    matchedCapabilities: input.directCapabilities,
    crossBorderRationale: rationaleParts.join("; "),
    registrationPathwayNeeded: !input.registrationEvidenced,
    eligibilityUncertainty: input.registrationEvidenced
      ? "registration evidenced, but local licensing/agency/local-content eligibility still requires operator confirmation"
      : "registration status UNKNOWN in the target market — legal eligibility not inferred; operator confirmation required",
    confidence: qualifies ? Math.min(0.6, 0.3 + input.directCapabilities.length * 0.1 + input.projectEvidence.length * 0.05) : 0.2,
    humanReviewItem,
    provenance: input.provenance,
    qualifies,
  };
}

export function adjacentMarkets(market: GulfMarket): GulfMarket[] {
  return ADJACENT[market];
}
