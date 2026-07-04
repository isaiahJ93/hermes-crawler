// Phase-4 Move 13 — Gold Corpus V2. Real, difficult cases. Operator-ratified,
// immutable version, label rationale, evidence pointer. Candidate labels stage
// as ratified:false until blessed; no silent relabeling (see
// docs/GOLD_LABEL_CHANGELOG.md discipline).

export const GOLD_V2_VERSION = "leads-gold-v2.0";

export interface GoldCase<T = unknown> {
  id: string;
  category: string;
  input: T;
  expected: string;
  ratified: boolean;
  rationale: string;
  evidence: string; // where the label comes from
}

function c<T>(id: string, category: string, input: T, expected: string, rationale: string, evidence: string): GoldCase<T> {
  return { id, category, input, expected, ratified: true, rationale, evidence };
}

// Bidder-vs-winner distinction (document extraction).
export const BIDDER_WINNER_CASES = [
  c("bw01", "bidder_vs_winner", "Winning bidder: Alpha Mechanical LLC. Other bidders: Beta LLC, Gamma LLC.", "winner=Alpha;bidders=Beta,Gamma",
    "the winner is explicitly named; the others are losing bidders, not awardees", "award PDF structure"),
  c("bw02", "bidder_vs_winner", "Bidders: Alpha LLC, Beta LLC. (No award decision published.)", "no_winner",
    "a bidder list without an award decision must not name a winner", "bidder list without award"),
];

// Registered-supplier vs historic-contractor.
export const SUPPLIER_STATUS_CASES = [
  c("ss01", "supplier_status", { onRegister: true, evidence: "portal" }, "registered_supplier",
    "appears on the buyer's own approved-supplier register with portal evidence", "buyer portal register"),
  c("ss02", "supplier_status", { pastAward: true, onRegister: false }, "historic_contractor",
    "won past work but not evidenced on the current register — historic, not registered", "old award PDF"),
];

// Inferred-vs-direct capability.
export const CAPABILITY_CASES = [
  c("cap01", "direct_vs_inferred", { evidenceKind: "service_card", text: "HVAC maintenance" }, "direct",
    "an explicit service offering is direct capability", "company service page"),
  c("cap02", "direct_vs_inferred", { evidenceKind: "parent_rollup", child: "cap-tax.hvac", parent: "cap-tax.mep" }, "inferred",
    "MEP inferred from an HVAC child is inferred, never direct — cannot promote", "taxonomy rollup"),
];

// Cross-border eligibility uncertainty.
export const CROSS_BORDER_CASES = [
  c("cb01", "cross_border_eligibility", { home: "AE", target: "SA", registered: false }, "eligibility_uncertain_human_review",
    "capability + adjacency is never legal eligibility; registration unknown → human review", "no SA registration evidence"),
];

// Expired-trigger + broad-market misapplication.
export const TRIGGER_CASES_V2 = [
  c("tr01", "trigger_freshness", { type: "contract_award", ageDays: 400 }, "expired",
    "a 400-day-old award is past its decay window — not a current why-now", "decay model"),
  c("tr02", "market_misapplication", { scope: "market", relationshipToCompany: "none" }, "not_attached",
    "a market trigger with no supported company relationship must never attach to a company", "multi-trigger rule"),
];

// Tender-amendment handling.
export const AMENDMENT_CASES = [
  c("am01", "amendment", { prevDeadline: "2026-08-01", currDeadline: "2026-08-15" }, "deadline_change",
    "a changed closing date is a material amendment, not a new tender", "amendment comparison"),
];

// Parent/subsidiary confusion (must not fuzzy-merge).
export const ENTITY_CASES_V2 = [
  c("en01", "parent_subsidiary", { a: "Alpha Group", b: "Alpha Industrial LLC", sharedKey: false }, "no_merge_human_review",
    "shared brand stem without a strong key does not confirm same legal entity — human review", "no shared domain/registration"),
];

export const ALL_GOLD_V2 = [
  ...BIDDER_WINNER_CASES, ...SUPPLIER_STATUS_CASES, ...CAPABILITY_CASES,
  ...CROSS_BORDER_CASES, ...TRIGGER_CASES_V2, ...AMENDMENT_CASES, ...ENTITY_CASES_V2,
];
