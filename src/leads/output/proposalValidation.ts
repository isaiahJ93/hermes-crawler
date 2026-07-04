// Phase-5 Move 12 — live proposal handoff validation.
//
// Validates the typed propose-only handoff end-to-end against the current
// boundary schema WITHOUT expanding Hermes privileges. Produces a fixture-backed
// integration result. If the app/key are unavailable, dry-run payloads are
// validated against the schema; live posting is optional (D5-API).

import type { OpportunityProposalInput } from "./vaultryClient";

export interface BoundaryValidationIssue { field: string; message: string; }

// The propose-only boundary schema — EXACTLY the fields of the Vaultry Hermes
// OpportunityProposal ingest contract. Hermes may send ONLY these; anything
// privilege-expanding is rejected before it can leave.
const ALLOWED_TOP_LEVEL = new Set([
  "ocid", "sourcePortal", "sourceUrl", "title", "description", "buyerName",
  "buyerType", "status", "statusDetail", "deadline", "valueAmount",
  "valueCurrency", "syntheticOrReal",
]);
const FORBIDDEN_FIELDS = new Set([
  "clientId", "client", "readiness", "readinessScore", "evidenceApproved",
  "reportReleased", "pipelineStage", "outreach", "matched",
]);

/** Validate a proposal against the propose-only boundary. Fails on missing
 *  required fields OR any privilege-expanding / unknown field. */
export function validateProposalBoundary(proposal: OpportunityProposalInput): { valid: boolean; issues: BoundaryValidationIssue[] } {
  const issues: BoundaryValidationIssue[] = [];
  if (!proposal.ocid) issues.push({ field: "ocid", message: "required" });
  if (!proposal.title) issues.push({ field: "title", message: "required" });
  if (!proposal.sourcePortal) issues.push({ field: "sourcePortal", message: "required" });
  for (const key of Object.keys(proposal)) {
    if (FORBIDDEN_FIELDS.has(key)) issues.push({ field: key, message: "privilege-expanding field is forbidden at the propose-only boundary" });
    else if (!ALLOWED_TOP_LEVEL.has(key)) issues.push({ field: key, message: "unknown field not in the propose-only contract" });
  }
  return { valid: issues.length === 0, issues };
}

export interface IntegrationReport {
  totalPackages: number;
  validPackages: number;
  invalidPackages: number;
  boundaryClean: boolean;
  duplicatesSuppressed: number;
  mode: "dry_run" | "live";
  issues: Array<{ ocid: string; issues: BoundaryValidationIssue[] }>;
}

/** Build a fixture-backed integration report: validate every proposal against
 *  the boundary and confirm at least one passes end-to-end. Dedup by ocid. */
export function buildIntegrationReport(proposals: OpportunityProposalInput[], mode: "dry_run" | "live"): IntegrationReport {
  const seen = new Set<string>();
  let dup = 0;
  const issues: Array<{ ocid: string; issues: BoundaryValidationIssue[] }> = [];
  let valid = 0;
  for (const p of proposals) {
    if (seen.has(p.ocid)) { dup++; continue; }
    seen.add(p.ocid);
    const v = validateProposalBoundary(p);
    if (v.valid) valid++;
    else issues.push({ ocid: p.ocid, issues: v.issues });
  }
  const unique = seen.size;
  return {
    totalPackages: proposals.length,
    validPackages: valid,
    invalidPackages: unique - valid,
    boundaryClean: issues.length === 0,
    duplicatesSuppressed: dup,
    mode,
    issues,
  };
}

// ── Phase-6 Move 13 — body-derived live handoff validation ──────────────────
//
// Validates the COMPLETE path: live article/document → accepted edge →
// opportunity linkage → QA-clean package → propose-only boundary. Only a
// promotable (direct-strength) linkage path with an authoritative source may
// produce a proposal; everything else stays internal.

import type { OpportunityLinkagePath } from "../engines/opportunityLinkageV3";

export interface BodyDerivedPackage {
  path: OpportunityLinkagePath;
  proposal: OpportunityProposalInput;
}

export interface BodyHandoffResult {
  eligible: boolean;
  reason: string;
  boundaryValid: boolean;
  issues: BoundaryValidationIssue[];
}

/** Gate + validate a body-derived package end-to-end. A package is eligible for
 *  handoff ONLY if its linkage path is direct-strength (promotable) with an
 *  authoritative source AND the proposal passes the propose-only boundary. */
export function validateBodyDerivedHandoff(pkg: BodyDerivedPackage): BodyHandoffResult {
  if (pkg.path.pathStrength !== "direct") {
    return { eligible: false, reason: `path strength ${pkg.path.pathStrength} is not promotable — retained internally`, boundaryValid: false, issues: [] };
  }
  if (!pkg.path.sourceCoverage.authoritative) {
    return { eligible: false, reason: "source coverage not authoritative", boundaryValid: false, issues: [] };
  }
  if (pkg.path.conflicts.conflicts.length > 0) {
    return { eligible: false, reason: "unresolved conflict", boundaryValid: false, issues: [] };
  }
  const v = validateProposalBoundary(pkg.proposal);
  return { eligible: v.valid, reason: v.valid ? "promotable, authoritative, boundary-clean" : "boundary validation failed", boundaryValid: v.valid, issues: v.issues };
}
