// Indigenous procurement classification (Phase C — FIRST-CLASS; ratified claim
// classes per docs/AUSTRALIAN_INDIGENOUS_PROCUREMENT_AUDIT.md + the operator
// decisions). Provenance-carrying status, never a boolean; deterministic
// non-inference gates enforced in code, not prose.

export type IndigenousClaimClass =
  | "certified_supply_nation" // Supply Nation certification, register-sourced
  | "registered_directory" // a registered public Indigenous business directory entry
  | "self_described" // the company's own public statement
  | "unverified_third_party"; // someone else said so — never load-bearing

export interface IndigenousStatusClaim {
  claimClass: IndigenousClaimClass;
  /** WHERE the claim was found — mandatory; a claim without a source is invalid. */
  source: string;
  sourceUrl: string;
  recordedAt: string; // when Hermes recorded it
  registrationDate?: string; // register-stated date where available
  /** Company-level public procurement facts ONLY. */
  subjectCompanyId: string;
  notes?: string;
}

export interface IndigenousClaimViolation {
  rule: string;
  detail: string;
}

// Sentences/signals that must NEVER produce a status claim (non-inference bars).
const INFERENCE_BARS: Array<{ re: RegExp; rule: string }> = [
  { re: /\b(aboriginal|indigenous|first nations|torres strait)\b.*\b(artwork|imagery|design|logo|branding)\b/i, rule: "never_infer_from_branding" },
  // Case-insensitive on purpose: over-blocking inference is safe; under-blocking is not.
  { re: /\breconciliation action plan\b|\brap\b/i, rule: "never_infer_from_policy_page" },
  { re: /\backnowledg(?:es|ement) of country\b/i, rule: "never_infer_from_acknowledgement" },
];

/** Deterministic gate: validate a proposed status claim. Returns violations —
 *  a claim with ANY violation must be refused (QA hard-failure), and NO claim
 *  may ever be constructed from branding/language/region/sector/imagery. */
export function validateIndigenousClaim(claim: IndigenousStatusClaim): IndigenousClaimViolation[] {
  const v: IndigenousClaimViolation[] = [];
  if (!claim.source?.trim() || !claim.sourceUrl?.trim()) {
    v.push({ rule: "claim_requires_source", detail: "an Indigenous-status claim without a named source is invalid — never inferred" });
  }
  if (claim.claimClass === "certified_supply_nation" && !/supplynation\.org\.au/i.test(claim.sourceUrl)) {
    v.push({ rule: "certification_requires_register", detail: "certified_supply_nation requires the Supply Nation register as the source — a site badge or third-party mention is at most self_described/unverified_third_party" });
  }
  if (claim.claimClass === "registered_directory" && !/\b(directory|register)\b/i.test(claim.source)) {
    v.push({ rule: "registration_requires_directory_source", detail: "registered_directory requires a named public directory/register source" });
  }
  if (!claim.subjectCompanyId?.trim()) {
    v.push({ rule: "company_level_only", detail: "claims attach to a company entity — never to an individual (no personal heritage data, ever)" });
  }
  return v;
}

/** Deterministic gate: may this TEXT produce a status claim at all? Branding,
 *  acknowledgements and RAP pages never qualify. Returns the violated rule or
 *  undefined (text alone NEVER yields certified/registered classes — at most
 *  self_described when it is the company's own explicit statement). */
export function textInferenceBar(text: string): string | undefined {
  for (const bar of INFERENCE_BARS) if (bar.re.test(text)) return bar.rule;
  return undefined;
}

/** The safe phrasing for ABSENT evidence — the ONLY permitted phrasing. */
export const INDIGENOUS_ABSENCE_STATEMENT =
  "No public registration evidence found in the reviewed sources.";
export const FORBIDDEN_ABSENCE_PHRASINGS: readonly RegExp[] = [
  /\bnot indigenous[- ]owned\b/i,
  /\bis not (?:an )?indigenous (?:business|company|supplier)\b/i,
  /\bhas no indigenous ownership\b/i,
];

export function absencePhrasingViolation(statement: string): boolean {
  return FORBIDDEN_ABSENCE_PHRASINGS.some((re) => re.test(statement));
}

/** Hard bars, machine-checkable (mirrors winner≠bidder discipline):
 *  Supply Nation registration ≠ procurement award; IPP eligibility ≠ buyer
 *  registration. A status claim may never create an award or registration edge. */
export const INDIGENOUS_STATUS_NEVER_IMPLIES: readonly string[] = [
  "AWARDED_TO", "AWARDED_MAIN_CONTRACT_FOR", "WON_LOT", "REGISTERED_WITH",
];

/** Buyer-side context (an ATM flagged with an Indigenous set-aside) is a
 *  DISCOVERY signal on the opportunity — never a supplier-status inference. */
export interface IndigenousProcurementContext {
  kind: "ipp_set_aside" | "indigenous_participation_requirement" | "state_indigenous_policy";
  opportunityOrBuyerId: string;
  source: string;
  sourceUrl: string;
  detail: string;
}
