// Australian market-adjacency overlay (Phase C — interstate expansion and
// market-entry signals; see docs/AUSTRALIAN_BUYER_OPPORTUNITY_AUDIT.md).
// INTRA-Australian only: cross-jurisdiction (Gulf↔AU) claims remain out of
// scope entirely — this module cannot express them, matching the Gulf module's
// own boundary. Mirrors src/leads/engines/crossBorder.ts.

export type AuMarket = "AU-NSW" | "AU-VIC" | "AU-QLD" | "AU-WA" | "AU-SA" | "AU-TAS" | "AU-ACT" | "AU-NT";

// Commercial adjacency for a company proven in a home state — bounded fan-out,
// dominated by shared borders + east-coast corridor economics.
export const AU_ADJACENT: Record<AuMarket, AuMarket[]> = {
  "AU-NSW": ["AU-VIC", "AU-QLD", "AU-ACT", "AU-SA"],
  "AU-VIC": ["AU-NSW", "AU-SA", "AU-TAS", "AU-ACT"],
  "AU-QLD": ["AU-NSW", "AU-NT"],
  "AU-WA": ["AU-NT", "AU-SA"],
  "AU-SA": ["AU-VIC", "AU-NSW", "AU-WA", "AU-NT"],
  "AU-TAS": ["AU-VIC"],
  "AU-ACT": ["AU-NSW", "AU-VIC"],
  "AU-NT": ["AU-QLD", "AU-WA", "AU-SA"],
};

export interface AuExpansionInput {
  homeMarkets: AuMarket[]; // where operations are EVIDENCED (never inferred)
  targetMarket: AuMarket;
}

export interface AuExpansionSignal {
  plausible: boolean;
  reason: string;
}

/** Interstate-expansion plausibility (bounded adjacency; Commonwealth work is
 *  national by construction and needs no adjacency argument). */
export function auInterstateExpansion(input: AuExpansionInput): AuExpansionSignal {
  if (input.homeMarkets.includes(input.targetMarket)) {
    return { plausible: true, reason: "target is an evidenced home market" };
  }
  const adjacent = input.homeMarkets.some((h) => AU_ADJACENT[h]?.includes(input.targetMarket));
  return adjacent
    ? { plausible: true, reason: `adjacent expansion from [${input.homeMarkets.join(", ")}] to ${input.targetMarket}` }
    : { plausible: false, reason: `no adjacency from [${input.homeMarkets.join(", ")}] to ${input.targetMarket} — record as a research question, never an auto-claim` };
}

/** Australian market-entry signal kinds (feed existing trigger machinery —
 *  same lead-class semantics, new evidence sources; never new lead classes). */
export type AuMarketEntrySignal =
  | "private_to_public_sector"
  | "defence_market_entry"
  | "infrastructure_market_entry"
  | "interstate_expansion"
  | "tier_one_subcontractor_onboarding"
  | "panel_or_scheme_refresh"
  | "prequalification_gap"
  | "government_evidence_readiness_gap"
  | "indigenous_procurement_eligibility" // VERIFIED claims only (au/indigenous.ts)
  | "downstream_package_demand";
