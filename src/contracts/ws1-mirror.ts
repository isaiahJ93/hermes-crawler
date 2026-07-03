// WS1 enum MIRROR — Vaultry Agent Teams contracts (M1).
//
// These literals are LOCKED in the tenderready app and mirrored here verbatim.
// The app file is the single source of truth:
//   /Users/isaiah/tenderready/lib/buyers/buyer-profile.types.ts
// (override with TENDERREADY_TYPES for the parity test).
//
// Any drift between this mirror and the app file is a GATE FAILURE — enforced by
// test/unit/contracts/ws1-parity.test.ts, which parses the app source and compares
// member-for-member. Do not add, remove, or reorder members here without the app
// changing first.

export const WS1_SOURCE_FILE =
  "/Users/isaiah/tenderready/lib/buyers/buyer-profile.types.ts";

export type RequirementKind =
  | "mandatory_gate"
  | "common_expectation"
  | "competitive_advantage";

export const REQUIREMENT_KINDS: readonly RequirementKind[] = [
  "mandatory_gate",
  "common_expectation",
  "competitive_advantage",
];

export type SourceTier =
  | "portal_sourced"
  | "document_sourced"
  | "inferred_from_similar"
  | "operator_assumed";

export const SOURCE_TIERS: readonly SourceTier[] = [
  "portal_sourced",
  "document_sourced",
  "inferred_from_similar",
  "operator_assumed",
];

export type VerificationStatus = "verified" | "unverified" | "stale";

export const VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  "verified",
  "unverified",
  "stale",
];

// WS-KSA-H second provenance axis (orthogonal to SourceTier).
export type EvidenceStrength = "primary_artefact" | "corroborated_fact";

export const EVIDENCE_STRENGTHS: readonly EvidenceStrength[] = [
  "primary_artefact",
  "corroborated_fact",
];

// WS2.5 supplier classes.
export type SupplierClass =
  | "local_uae"
  | "foreign_outside_uae"
  | "local_ksa"
  | "foreign_outside_ksa";

export const SUPPLIER_CLASSES_MIRROR: readonly SupplierClass[] = [
  "local_uae",
  "foreign_outside_uae",
  "local_ksa",
  "foreign_outside_ksa",
];

// Single source-backed predicate — mirrors isSourceBacked() in the app (P1/P5 gate on it).
export function isSourceBacked(tier: SourceTier): boolean {
  return tier === "portal_sourced" || tier === "document_sourced";
}
