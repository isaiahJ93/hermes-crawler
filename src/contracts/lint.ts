// Fail-closed invariant lint for Vaultry Agent Teams artifacts (M1).
//
// Doctrine (gated-outbound-orchestration): deterministic checks, fix-and-relint,
// never bypass. An artifact with ANY error must not move to `review` on the
// kanban board. Rules encode the LOCKED provenance invariants:
//
//   P1  mandatory_gate ⇒ sourceTier ∈ {portal_sourced, document_sourced}
//       AND retrievalTier ∈ {headless_fetch, browser_retrieval}
//       ("never fabricate a mandatory_gate")
//   P2  sourced tiers ⇒ non-empty sourceUrl
//   P3  requiredCapability, when present, is a well-formed 'cap.<category>.<name>' id
//   P4  local-content jurisdiction discipline — ICV ⇒ UAE, iktva ⇒ KSA, never mixed
//   P5  local content may only be a mandatory_gate when genuinely portal/document sourced
//   AX1 retrievalTier ∈ {blocked, authenticated_flow_rejected} ⇒
//       humanReviewRequired=true ∧ exactSourceWording="UNKNOWN" ∧ not a gate;
//       blocked SourceRefs carry a blockSignature
//   AX2 retrievalTier=authenticated_human ⇒ humanReviewRequired=true ∧ not a gate
//   NFS no fused score — no *score*-named numeric field may appear on any artifact

import type { ArtifactType } from "./schemas";
import { SCHEMAS } from "./schemas";
import { validateSchema } from "./validate";
import { GATE_CAPABLE_RETRIEVAL, UNKNOWN } from "./enums";
import { isSourceBacked, SOURCE_TIERS } from "./ws1-mirror";
import type {
  CoverageReport,
  OpportunityPackage,
  Requirement,
  RequirementPackage,
  SourceRef,
} from "./types";

export interface LintFinding {
  rule: string;
  path: string;
  message: string;
}

export interface LintResult {
  ok: boolean;
  artifactType: ArtifactType;
  errors: LintFinding[];
}

const CAP_ID = /^cap\.[a-z0-9_]+\.[a-z0-9_]+$/;
const BUYER_ID = /^buyer\.[a-z0-9_.-]+$/;

function isoParseable(s: string): boolean {
  return !Number.isNaN(Date.parse(s));
}

// NFS — walk every key; any key containing "score" (case-insensitive) holding a
// number is a fused-score violation. Decomposed tallies have explicit names
// (provenanceSummary, counts); nothing in these contracts legitimately scores.
function noFusedScore(value: unknown, path: string, out: LintFinding[]): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => noFusedScore(v, `${path}[${i}]`, out));
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/score/i.test(k) && typeof v === "number") {
        out.push({
          rule: "NFS",
          path: `${path}.${k}`,
          message: `fused/numeric score field "${k}" is forbidden — decomposed facts only`,
        });
      }
      noFusedScore(v, `${path}.${k}`, out);
    }
  }
}

function lintSourceRef(ref: SourceRef, path: string, out: LintFinding[]): void {
  if (
    (ref.retrievalTier === "blocked" || ref.retrievalTier === "authenticated_flow_rejected") &&
    !ref.blockSignature
  ) {
    out.push({
      rule: "AX1",
      path,
      message: `retrievalTier=${ref.retrievalTier} requires a blockSignature (URL + signature + optional supportRefId — never a silent null)`,
    });
  }
  if (isSourceBacked(ref.sourceTier) && ref.sourceUrl.trim() === "") {
    out.push({ rule: "P2", path, message: "sourced tier with empty sourceUrl" });
  }
  if (!isoParseable(ref.fetchedAt)) {
    out.push({ rule: "DATES", path, message: `unparseable fetchedAt "${ref.fetchedAt}"` });
  }
}

function lintRequirementRules(req: Requirement, path: string, out: LintFinding[]): void {
  const gate = req.requirementStrength === "mandatory_gate";
  // P1 — both axes.
  if (gate && !isSourceBacked(req.sourceTier)) {
    out.push({
      rule: "P1",
      path: `${path}.requirementStrength`,
      message: `mandatory_gate backed by sourceTier=${req.sourceTier} — gates require portal_sourced or document_sourced (never fabricate a mandatory_gate)`,
    });
  }
  if (gate && !GATE_CAPABLE_RETRIEVAL.includes(req.retrievalTier)) {
    out.push({
      rule: "P1",
      path: `${path}.retrievalTier`,
      message: `mandatory_gate with retrievalTier=${req.retrievalTier} — gates require headless_fetch or browser_retrieval (unambiguous)`,
    });
  }
  // P2.
  if (isSourceBacked(req.sourceTier) && req.sourceUrl.trim() === "") {
    out.push({ rule: "P2", path: `${path}.sourceUrl`, message: "sourced tier with empty sourceUrl" });
  }
  // P3 (format; catalogue resolution is an app-side check).
  if (req.requiredCapability !== undefined && !CAP_ID.test(req.requiredCapability)) {
    out.push({
      rule: "P3",
      path: `${path}.requiredCapability`,
      message: `"${req.requiredCapability}" is not a well-formed cap.<category>.<name> id`,
    });
  }
  // P4 — ICV/iktva jurisdiction discipline. Substance fields are always
  // checked; `notes` (commentary) only counts on local_content requirements —
  // a comparative aside like "not the same as Saudi iktva" on a legal-category
  // row is disambiguation, not an iktva requirement.
  const substance = [req.requiredEvidenceType, req.exactSourceWording, req.mandatoryLanguage ?? ""];
  if (req.requirementCategory === "local_content") substance.push(req.notes ?? "");
  const text = substance.join(" ").toLowerCase();
  const mentionsIcv = /\bicv\b/.test(text);
  const mentionsIktva = /\biktva\b/.test(text);
  if (mentionsIcv && mentionsIktva) {
    out.push({ rule: "P4", path, message: "requirement text mixes ICV and iktva — never mix jurisdictions" });
  }
  if (mentionsIcv && req.applicability.jurisdiction !== "UAE") {
    out.push({
      rule: "P4",
      path: `${path}.applicability.jurisdiction`,
      message: `ICV requirement with jurisdiction=${req.applicability.jurisdiction} — ICV is UAE-only`,
    });
  }
  if (mentionsIktva && req.applicability.jurisdiction !== "KSA") {
    out.push({
      rule: "P4",
      path: `${path}.applicability.jurisdiction`,
      message: `iktva requirement with jurisdiction=${req.applicability.jurisdiction} — iktva is KSA-only`,
    });
  }
  // P5.
  if (req.requirementCategory === "local_content" && gate && !isSourceBacked(req.sourceTier)) {
    out.push({
      rule: "P5",
      path,
      message: "local-content mandatory_gate without portal/document sourcing — must be competitive_advantage until genuinely sourced",
    });
  }
  // AX1 / AX2 — dual-axis coherence.
  const blockedish =
    req.retrievalTier === "blocked" || req.retrievalTier === "authenticated_flow_rejected";
  if (blockedish) {
    if (req.exactSourceWording !== UNKNOWN) {
      out.push({
        rule: "AX1",
        path: `${path}.exactSourceWording`,
        message: `retrievalTier=${req.retrievalTier} cannot carry source wording — content was not retrieved; use "UNKNOWN"`,
      });
    }
    if (!req.humanReviewRequired) {
      out.push({
        rule: "AX1",
        path: `${path}.humanReviewRequired`,
        message: `retrievalTier=${req.retrievalTier} requires humanReviewRequired=true (blocked is a first-class output routed to humans)`,
      });
    }
  }
  if (req.retrievalTier === "authenticated_human" && !req.humanReviewRequired) {
    out.push({
      rule: "AX2",
      path: `${path}.humanReviewRequired`,
      message: "authenticated_human requires humanReviewRequired=true until a human confirms (then re-tier with a logged event)",
    });
  }
  // Wording honesty: empty string is neither wording nor UNKNOWN.
  if (req.exactSourceWording.trim() === "") {
    out.push({
      rule: "WORD",
      path: `${path}.exactSourceWording`,
      message: `empty exactSourceWording — use verbatim wording or the literal "${UNKNOWN}" (a blank beats a hallucination, UNKNOWN beats a blank)`,
    });
  }
  if (!BUYER_ID.test(req.buyerId)) {
    out.push({ rule: "ID", path: `${path}.buyerId`, message: `buyerId "${req.buyerId}" must match buyer.<slug>` });
  }
  if (!isoParseable(req.firstSeenAt) || !isoParseable(req.lastConfirmedAt)) {
    out.push({ rule: "DATES", path, message: "firstSeenAt/lastConfirmedAt must be ISO-parseable" });
  } else if (Date.parse(req.firstSeenAt) > Date.parse(req.lastConfirmedAt)) {
    out.push({ rule: "DATES", path, message: "firstSeenAt is after lastConfirmedAt" });
  }
}

function lintRequirementPackageRules(pkg: RequirementPackage, out: LintFinding[]): void {
  pkg.requirements.forEach((req, i) => lintRequirementRules(req, `$.requirements[${i}]`, out));
  // provenanceSummary must tally the requirements exactly.
  const tally: Record<string, number> = Object.fromEntries(SOURCE_TIERS.map((t) => [t, 0]));
  for (const req of pkg.requirements) tally[req.sourceTier] = (tally[req.sourceTier] ?? 0) + 1;
  for (const tier of SOURCE_TIERS) {
    if ((pkg.provenanceSummary as Record<string, number>)[tier] !== tally[tier]) {
      out.push({
        rule: "SUMMARY",
        path: `$.provenanceSummary.${tier}`,
        message: `provenanceSummary.${tier}=${(pkg.provenanceSummary as Record<string, number>)[tier]} but requirements tally ${tally[tier]}`,
      });
    }
  }
  // Every requirement demanding human review must have a queue item referencing it.
  const queued = new Set(pkg.humanReviewQueue.map((q) => q.refId));
  pkg.requirements.forEach((req, i) => {
    if (req.humanReviewRequired && !queued.has(req.requirementId)) {
      out.push({
        rule: "QUEUE",
        path: `$.requirements[${i}]`,
        message: `humanReviewRequired but no HumanReviewQueue item with refId=${req.requirementId}`,
      });
    }
  });
  if (!BUYER_ID.test(pkg.buyerId)) {
    out.push({ rule: "ID", path: "$.buyerId", message: `buyerId "${pkg.buyerId}" must match buyer.<slug>` });
  }
}

function lintOpportunityPackageRules(pkg: OpportunityPackage, out: LintFinding[]): void {
  if (!BUYER_ID.test(pkg.buyerId)) {
    out.push({ rule: "ID", path: "$.buyerId", message: `buyerId "${pkg.buyerId}" must match buyer.<slug>` });
  }
  const refs: Array<[SourceRef, string]> = [[pkg.buyer.source, "$.buyer.source"]];
  if (pkg.deadline) refs.push([pkg.deadline.source, "$.deadline.source"]);
  if (pkg.project) refs.push([pkg.project.source, "$.project.source"]);
  if (pkg.registrationOpening) refs.push([pkg.registrationOpening.source, "$.registrationOpening.source"]);
  if (pkg.prequalificationEvent) refs.push([pkg.prequalificationEvent.source, "$.prequalificationEvent.source"]);
  pkg.provenance.forEach((r, i) => refs.push([r, `$.provenance[${i}]`]));
  let anyBlocked = false;
  for (const [ref, path] of refs) {
    lintSourceRef(ref, path, out);
    if (
      ref.retrievalTier === "blocked" ||
      ref.retrievalTier === "authenticated_flow_rejected" ||
      ref.retrievalTier === "authenticated_human"
    ) {
      anyBlocked = true;
    }
  }
  if (anyBlocked && !pkg.humanReviewRequired) {
    out.push({
      rule: "AX1",
      path: "$.humanReviewRequired",
      message: "package carries blocked/auth-tier provenance but humanReviewRequired=false",
    });
  }
  if (!isoParseable(pkg.firstSeenAt) || !isoParseable(pkg.lastConfirmedAt)) {
    out.push({ rule: "DATES", path: "$", message: "firstSeenAt/lastConfirmedAt must be ISO-parseable" });
  } else if (Date.parse(pkg.firstSeenAt) > Date.parse(pkg.lastConfirmedAt)) {
    out.push({ rule: "DATES", path: "$", message: "firstSeenAt is after lastConfirmedAt" });
  }
}

function lintCoverageReportRules(report: CoverageReport, out: LintFinding[]): void {
  if (report.targetsCovered > report.targetsPlanned) {
    out.push({
      rule: "COVERAGE",
      path: "$.targetsCovered",
      message: `targetsCovered ${report.targetsCovered} exceeds targetsPlanned ${report.targetsPlanned}`,
    });
  }
  report.silentCaps.forEach((cap, i) => {
    if (cap.trim() === "") {
      out.push({
        rule: "COVERAGE",
        path: `$.silentCaps[${i}]`,
        message: "silent cap without explanation — no silent caps, ever",
      });
    }
  });
}

/** Validate structure (schema) + invariants (rules). Fail-closed. */
export function lintArtifact(artifactType: ArtifactType, value: unknown): LintResult {
  const errors: LintFinding[] = [];
  for (const err of validateSchema(value, SCHEMAS[artifactType])) {
    errors.push({ rule: "SCHEMA", path: err.path, message: err.message });
  }
  // Only run invariant rules when the structure is sound enough to read.
  if (errors.length === 0) {
    switch (artifactType) {
      case "requirement":
        lintRequirementRules(value as Requirement, "$", errors);
        break;
      case "requirement_package":
        lintRequirementPackageRules(value as RequirementPackage, errors);
        break;
      case "opportunity_package":
        lintOpportunityPackageRules(value as OpportunityPackage, errors);
        break;
      case "coverage_report":
        lintCoverageReportRules(value as CoverageReport, errors);
        break;
      default:
        break; // schema-only artifacts
    }
    noFusedScore(value, "$", errors);
  }
  return { ok: errors.length === 0, artifactType, errors };
}
