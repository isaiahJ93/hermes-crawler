// Adaptive QA gates (Phase 12) — Codex-only policy.
//
// Pipeline: producer → deterministic schema validation → provenance validation
// → source-tier validation → contradiction search → auditor (fresh Codex
// context, evidence-only input) → human review where required → publication.
//
// Cross-model-family independence is NOT a hard requirement in this system
// (replaced per spec): independence comes from separate producer/auditor
// executions, fresh auditor context, evidence-only review input, deterministic
// lint, no self-approval, and no silent rewriting.
//
// Hard failures below are non-negotiable and deterministic.

import type { SourceRef } from "../../contracts/types";
import type { VaultryLeadPackage } from "../output/leadPackage";

export interface QAGateFinding {
  rule: string;
  path: string;
  message: string;
}

const PRIVATE_EMAIL_GUESS = /\b[a-z]+\.[a-z]+@/i; // firstname.lastname@ pattern with no evidence

function officialTier(r: SourceRef): boolean {
  return r.sourceTier === "portal_sourced" || r.sourceTier === "document_sourced";
}

/** Deterministic hard-failure gates over a VaultryLeadPackage (spec Phase 12). */
export function leadHardFailures(pkg: VaultryLeadPackage): QAGateFinding[] {
  const out: QAGateFinding[] = [];

  // Unsupported company merge — merge rationale must exist when strong keys are absent.
  const merge = (pkg.company as unknown as { attrs?: { mergeRationale?: unknown } }).attrs?.mergeRationale;
  if (pkg.companyMergeCount > 0 && !merge) {
    out.push({ rule: "MERGE", path: "$.company", message: "company was merged without a recorded strong-key rationale" });
  }

  // Private email guessing.
  for (const [i, c] of pkg.publicContacts.entries()) {
    if (c.kind === "email" && PRIVATE_EMAIL_GUESS.test(c.value) && !c.evidenceText) {
      out.push({
        rule: "EMAIL_GUESS",
        path: `$.publicContacts[${i}]`,
        message: `personal-pattern email "${c.value}" without an evidence span — guessing private emails is forbidden`,
      });
    }
  }

  // Fabricated deadline/timing — any estimatedTiming must be backed by evidence.
  for (const [i, a] of pkg.opportunityAngles.entries()) {
    if (a.estimatedTiming && a.evidence.length === 0) {
      out.push({ rule: "TIMING", path: `$.opportunityAngles[${i}]`, message: "estimated timing without evidence (fabricated deadline)" });
    }
    if (a.evidence.length === 0) {
      out.push({ rule: "ANGLE_EVIDENCE", path: `$.opportunityAngles[${i}]`, message: "unsupported opportunity angle" });
    }
  }

  // Absence claims — evidence-gap phrasing must be not-found, with coverage.
  for (const [i, g] of pkg.evidenceGapSignals.entries()) {
    if (/\bdoes not (have|hold)\b|\bhas no\b|\blacks\b/i.test(g.statement)) {
      out.push({
        rule: "ABSENCE_PHRASING",
        path: `$.evidenceGapSignals[${i}]`,
        message: `absence stated as fact: "${g.statement.slice(0, 80)}" — must be "not found in reviewed sources"`,
      });
    }
    if (g.searchedCoverage.length === 0) {
      out.push({ rule: "COVERAGE_HIDDEN", path: `$.evidenceGapSignals[${i}]`, message: "gap finding without searched-coverage record" });
    }
  }

  // Triggers must carry evidence + a dated decay.
  for (const [i, t] of pkg.triggers.entries()) {
    if (t.evidence.length === 0) out.push({ rule: "TRIGGER_EVIDENCE", path: `$.triggers[${i}]`, message: "trigger without evidence" });
    if (!t.expiresAt) out.push({ rule: "TRIGGER_DECAY", path: `$.triggers[${i}]`, message: "trigger without decay date" });
  }

  // Search snippets promoted to primary evidence: discovery-only provenance can
  // never be the SOLE support of the assessment.
  const allRefs = pkg.assessment.provenance;
  if (allRefs.length > 0 && allRefs.every((r) => r.sourceTier === "operator_assumed")) {
    out.push({ rule: "SNIPPET_PRIMARY", path: "$.assessment.provenance", message: "assessment rests entirely on operator/discovery tier — needs at least one retrieved source" });
  }

  // High band requires official-tier support + an evidence-backed why-now.
  if (pkg.assessment.priorityBand === "high") {
    if (!allRefs.some(officialTier)) {
      out.push({ rule: "HIGH_BAND", path: "$.assessment", message: "high-priority lead without any official-tier provenance" });
    }
    if (pkg.assessment.whyNow.length === 0) {
      out.push({ rule: "WHY_NOW", path: "$.assessment.whyNow", message: "high-priority lead without an evidence-backed why-now rationale" });
    }
  }

  // No fused score smuggled in.
  const scan = JSON.stringify(pkg);
  if (/"(overallScore|fusedScore|totalScore)"\s*:\s*[0-9]/.test(scan)) {
    out.push({ rule: "NFS", path: "$", message: "fused score field detected" });
  }

  return out;
}

/** Contradiction search (deterministic leg): conflicting values inside the
 *  package itself — e.g. a certification both evidenced and not-found. */
export function contradictionScan(pkg: VaultryLeadPackage): QAGateFinding[] {
  const out: QAGateFinding[] = [];
  const evidencedCerts = new Set(
    pkg.evidenceGapSignals.filter((g) => g.aspect === "iso_certification" && g.finding === "publicly_evidenced").flatMap((g) => g.evidenceFound),
  );
  for (const [i, g] of pkg.evidenceGapSignals.entries()) {
    if (g.aspect === "iso_certification" && g.finding === "not_found_in_reviewed_sources" && evidencedCerts.size > 0) {
      out.push({
        rule: "CONTRADICTION",
        path: `$.evidenceGapSignals[${i}]`,
        message: "ISO certification simultaneously evidenced and not-found within one package",
      });
    }
  }
  const expired = pkg.triggers.filter((t) => Date.parse(t.expiresAt) < Date.parse(pkg.lastConfirmedAt));
  for (const t of expired) {
    if (pkg.assessment.whyNow.some((w) => w.includes(t.triggerType.replace(/_/g, " ")))) {
      out.push({
        rule: "STALE_WHY_NOW",
        path: "$.assessment.whyNow",
        message: `why-now cites expired trigger ${t.triggerId}`,
      });
    }
  }
  return out;
}

export interface AuditorRunSpec {
  profile: string; // Codex-family profile that did NOT produce the package
  producerProfileOrModule: string;
  packagePath: string;
  rubricPath: string;
}

/** Build the auditor one-shot invocation (glue; execution happens via the
 *  hermes CLI at pilot/ops time — fresh context, evidence-only input). The
 *  producer can never appear as its own auditor. */
export function auditorCommand(spec: AuditorRunSpec): string {
  if (spec.profile === spec.producerProfileOrModule) {
    throw new Error("producer cannot self-approve — pick a different auditor execution");
  }
  return [
    `hermes -p ${spec.profile} -z`,
    `"$(cat ${spec.rubricPath}) EVIDENCE PACKAGE: $(cat ${spec.packagePath})"`,
  ].join(" ");
}
