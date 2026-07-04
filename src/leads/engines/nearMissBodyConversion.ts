// Phase-6 Move 9 — article/document-driven near-miss conversion.
//
// Converts promising research candidates by filling ONE missing evidence
// dimension via a bounded article/document/search follow-up, updating the graph
// and re-evaluating linkage. No loops; one active attempt per missing link; no
// precision regression (re-evaluation uses the same v3 gate).

import type { OpportunityLinkagePath } from "./opportunityLinkageV3";

export type MissingLink =
  | "direct_capability" | "matched_work_package" | "evidenced_direct_relationship"
  | "current_timing" | "authoritative_source_coverage";

// Best acquisition route per missing link.
const ROUTE: Record<MissingLink, string> = {
  direct_capability: "fetch company capability statement (PDF)",
  matched_work_package: "fetch procurement plan / project brief document",
  evidenced_direct_relationship: "fetch award/appointment article or bidder/prequalification document",
  current_timing: "check buyer tender/registration page + recent project news",
  authoritative_source_coverage: "recover official article/document via sanctioned search",
};

// Priority — attack the highest-value recoverable missing link first.
const PRIORITY: MissingLink[] = ["evidenced_direct_relationship", "matched_work_package", "current_timing", "direct_capability", "authoritative_source_coverage"];

export interface BodyConversionTask {
  companyId: string;
  targetLink: MissingLink;
  route: string;
  fetchBudget: number;
}

/** Plan ONE bounded follow-up for the highest-value missing link on a path that
 *  is worth converting (strong / research_candidate, not unsupported). */
export function planBodyConversion(path: OpportunityLinkagePath): BodyConversionTask | undefined {
  if (path.pathStrength === "direct" || path.pathStrength === "unsupported") return undefined;
  const target = PRIORITY.find((l) => path.missingLinks.includes(l));
  if (!target) return undefined;
  return { companyId: path.companyId, targetLink: target, route: ROUTE[target], fetchBudget: 1 };
}

export type BodyConversionOutcome =
  | "converted_opportunity_linked" | "converted_structural_fit" | "remained_research_candidate" | "rejected";

export interface BodyConversionResult {
  companyId: string;
  targetLink: MissingLink;
  outcome: BodyConversionOutcome;
  evidenceImproved: boolean;
  fetches: number;
  sourceUsed?: string;
  latencyMs?: number;
  reEvaluated: OpportunityLinkagePath;
}

/** Apply a conversion follow-up: the caller supplies the RE-EVALUATED linkage
 *  path (from the same v3 gate). Outcome is read from that path — never forced. */
export function applyBodyConversion(task: BodyConversionTask, evidence: { improved: boolean; sourceUsed: string; fetches: number; latencyMs?: number }, reEvaluated: OpportunityLinkagePath): BodyConversionResult {
  let outcome: BodyConversionOutcome;
  if (!evidence.improved) outcome = "remained_research_candidate";
  else if (reEvaluated.pathStrength === "direct") outcome = "converted_opportunity_linked";
  else if (reEvaluated.conflicts.conflicts.length > 0) outcome = "rejected";
  else if (reEvaluated.pathStrength === "strong") outcome = "converted_structural_fit";
  else outcome = "remained_research_candidate";
  return {
    companyId: task.companyId, targetLink: task.targetLink, outcome,
    evidenceImproved: evidence.improved, fetches: evidence.fetches,
    sourceUsed: outcome.startsWith("converted") ? evidence.sourceUsed : undefined,
    latencyMs: evidence.latencyMs, reEvaluated,
  };
}

export interface BodyConversionMetrics {
  attempts: number;
  convertedOpportunityLinked: number;
  convertedStructuralFit: number;
  remainedResearchCandidate: number;
  rejected: number;
  totalFetches: number;
  bySource: Record<string, number>;
}

export function summariseBodyConversions(results: BodyConversionResult[]): BodyConversionMetrics {
  const bySource: Record<string, number> = {};
  for (const r of results) if (r.sourceUsed) bySource[r.sourceUsed] = (bySource[r.sourceUsed] ?? 0) + 1;
  return {
    attempts: results.length,
    convertedOpportunityLinked: results.filter((r) => r.outcome === "converted_opportunity_linked").length,
    convertedStructuralFit: results.filter((r) => r.outcome === "converted_structural_fit").length,
    remainedResearchCandidate: results.filter((r) => r.outcome === "remained_research_candidate").length,
    rejected: results.filter((r) => r.outcome === "rejected").length,
    totalFetches: results.reduce((a, r) => a + r.fetches, 0),
    bySource,
  };
}
