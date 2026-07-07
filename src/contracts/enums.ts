// Vaultry Agent Teams contracts — non-WS1 enums (M1).
//
// RetrievalTier comes verbatim from the ratified design note
// (HERMES_DESIGN_NOTE_retrieval_and_verification_tiers.md): it describes HOW a
// source was reached, and is deliberately a SEPARATE axis from SourceTier (what
// kind of source backs the claim). Never merge the axes.

export type RetrievalTier =
  | "headless_fetch" // reachable by direct HTTP
  | "browser_retrieval" // reachable only via a real browser context
  | "blocked" // access denied up front (e.g. WAF 403 / bot challenge)
  | "authenticated_flow_rejected" // navigable but rejected at the submission/commit step
  | "authenticated_human"; // only confirmable by a human inside a login flow

export const RETRIEVAL_TIERS: readonly RetrievalTier[] = [
  "headless_fetch",
  "browser_retrieval",
  "blocked",
  "authenticated_flow_rejected",
  "authenticated_human",
];

// Tiers that may back a mandatory_gate (design note: "yes, if unambiguous").
export const GATE_CAPABLE_RETRIEVAL: readonly RetrievalTier[] = [
  "headless_fetch",
  "browser_retrieval",
];

// Crawler OpportunityType (src/adapters/types.ts) + the two team-level kinds the
// adapters do not yet emit (registration openings / framework changes).
export type OpportunityKind =
  | "tender"
  | "award"
  | "prequalification"
  | "registration_opening"
  | "framework_change"
  | "other";

export const OPPORTUNITY_KINDS: readonly OpportunityKind[] = [
  "tender",
  "award",
  "prequalification",
  "registration_opening",
  "framework_change",
  "other",
];

// Intel-layer change causes (src/intel/types.ts ChangeCause), reused verbatim.
export type ChangeCause =
  | "data_genuinely_changed"
  | "source_page_changed"
  | "extractor_improved"
  | "entity_resolution_changed";

export const CHANGE_CAUSES: readonly ChangeCause[] = [
  "data_genuinely_changed",
  "source_page_changed",
  "extractor_improved",
  "entity_resolution_changed",
];

export type RequirementLayer =
  | "buyer_wide"
  | "portal_registration"
  | "prequalification"
  | "tender_specific"
  | "project_specific";

export const REQUIREMENT_LAYERS: readonly RequirementLayer[] = [
  "buyer_wide",
  "portal_registration",
  "prequalification",
  "tender_specific",
  "project_specific",
];

export type RequirementCategory =
  | "technical"
  | "commercial"
  | "certification"
  | "experience"
  | "work_group"
  | "local_content"
  | "form"
  | "bond_guarantee"
  | "financial"
  | "legal"
  | "hse"
  | "other";

export const REQUIREMENT_CATEGORIES: readonly RequirementCategory[] = [
  "technical",
  "commercial",
  "certification",
  "experience",
  "work_group",
  "local_content",
  "form",
  "bond_guarantee",
  "financial",
  "legal",
  "hse",
  "other",
];

export type Jurisdiction = "UAE" | "KSA" | "QA" | "BH" | "OM" | "KW" | "AU" | "GLOBAL";

export const JURISDICTIONS: readonly Jurisdiction[] = [
  "UAE",
  "KSA",
  "QA",
  "BH",
  "OM",
  "KW",
  "AU", // Australia (D1 — never collapses to GLOBAL)
  "GLOBAL",
];

export type HumanReviewKind =
  | "blocked_source"
  | "auth_flow_rejected"
  | "authenticated_human_confirmation"
  | "entity_merge_ambiguous"
  | "conflict_adjudication"
  | "gate_promotion";

export const HUMAN_REVIEW_KINDS: readonly HumanReviewKind[] = [
  "blocked_source",
  "auth_flow_rejected",
  "authenticated_human_confirmation",
  "entity_merge_ambiguous",
  "conflict_adjudication",
  "gate_promotion",
];

export type CoverageOutcome =
  | "collected"
  | "blocked"
  | "auth_rejected"
  | "none_found"
  | "skipped";

export const COVERAGE_OUTCOMES: readonly CoverageOutcome[] = [
  "collected",
  "blocked",
  "auth_rejected",
  "none_found",
  "skipped",
];

export type QAVerdictValue = "ACCEPT" | "NEEDS_MORE_RESEARCH" | "REJECT";

export const QA_VERDICT_VALUES: readonly QAVerdictValue[] = [
  "ACCEPT",
  "NEEDS_MORE_RESEARCH",
  "REJECT",
];

// The literal used wherever a value is honestly not known. A blank beats a
// hallucination; UNKNOWN beats a blank (it is explicit, greppable, lintable).
export const UNKNOWN = "UNKNOWN" as const;
