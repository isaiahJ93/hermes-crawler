// Phase-5 Move 8 — near-miss conversion engine.
//
// Uses targeted source-depth work to convert promising near misses WITHOUT
// loosening standards. For each near miss: identify exactly one highest-value
// missing dimension, choose the best source class, run ONE bounded follow-up,
// stop after budget/diminishing returns, and update classification only when
// evidence genuinely improves. Original classification history is preserved.

export type NearMissDimension =
  | "missing_project_relationship" | "missing_buyer_epc_connection" | "missing_current_trigger"
  | "unresolved_legal_entity" | "missing_source_authority" | "stale_project_relationship"
  | "unclear_package";

export interface NearMissCandidate {
  companyId: string;
  hasDirectCapability: boolean;
  missingDimensions: NearMissDimension[];
  priorClassification: "research_candidate" | "structural_vaultry_fit" | "near_miss";
  classificationHistory: string[];
}

// Best source class to attack each missing dimension.
const DIMENSION_SOURCE: Record<NearMissDimension, string> = {
  missing_project_relationship: "award_articles + project_announcements",
  missing_buyer_epc_connection: "contractor_portfolio + epc_award_articles",
  missing_current_trigger: "buyer_tender_page + procurement_plan",
  unresolved_legal_entity: "official_register + award_pdf",
  missing_source_authority: "official_domain_document",
  stale_project_relationship: "recent_project_news",
  unclear_package: "procurement_plan + category_document",
};

// Priority order — attack the highest-value recoverable dimension first.
const DIMENSION_PRIORITY: NearMissDimension[] = [
  "missing_buyer_epc_connection", "missing_project_relationship", "unclear_package",
  "missing_current_trigger", "stale_project_relationship", "unresolved_legal_entity", "missing_source_authority",
];

export interface ConversionTask {
  companyId: string;
  targetDimension: NearMissDimension;
  sourceClass: string;
  fetchBudget: number; // bounded — one follow-up
  zeroFetch: boolean; // some dimensions resolve via graph reuse, no fetch
}

/** Plan exactly ONE bounded conversion task per near miss (highest-value missing
 *  dimension). Returns undefined if there is nothing to attack. */
export function planConversion(candidate: NearMissCandidate): ConversionTask | undefined {
  if (!candidate.hasDirectCapability) return undefined; // never chase a non-capable company
  const target = DIMENSION_PRIORITY.find((d) => candidate.missingDimensions.includes(d));
  if (!target) return undefined;
  return {
    companyId: candidate.companyId,
    targetDimension: target,
    sourceClass: DIMENSION_SOURCE[target],
    fetchBudget: 1,
    zeroFetch: target === "unresolved_legal_entity", // resolve via register/graph first
  };
}

export type ConversionOutcome =
  | "converted_opportunity_linked" | "converted_structural_fit" | "remained_research_candidate"
  | "rejected" | "unresolved";

export interface ConversionResult {
  companyId: string;
  dimension: NearMissDimension;
  outcome: ConversionOutcome;
  evidenceImproved: boolean;
  conversionCostFetches: number;
  sourceResponsible?: string;
  newClassificationHistory: string[];
}

/** Apply the result of a conversion follow-up. Classification changes ONLY when
 *  evidence genuinely improved; history is always preserved (append-only). */
export function applyConversion(candidate: NearMissCandidate, task: ConversionTask, evidence: { improved: boolean; resolvesDimension: boolean; nowOpportunityLinked: boolean; sourceId: string; fetches: number }): ConversionResult {
  const history = [...candidate.classificationHistory];
  let outcome: ConversionOutcome;
  if (!evidence.improved) {
    outcome = "unresolved";
  } else if (evidence.resolvesDimension && evidence.nowOpportunityLinked) {
    outcome = "converted_opportunity_linked";
    history.push(`converted:opportunity_linked via ${evidence.sourceId} (${task.targetDimension})`);
  } else if (evidence.resolvesDimension) {
    outcome = "converted_structural_fit";
    history.push(`converted:structural_fit via ${evidence.sourceId} (${task.targetDimension})`);
  } else {
    outcome = "remained_research_candidate";
  }
  return {
    companyId: candidate.companyId,
    dimension: task.targetDimension,
    outcome,
    evidenceImproved: evidence.improved,
    conversionCostFetches: evidence.fetches,
    sourceResponsible: outcome.startsWith("converted") ? evidence.sourceId : undefined,
    newClassificationHistory: history,
  };
}

export interface ConversionMetrics {
  attempted: number;
  convertedStructuralFit: number;
  convertedOpportunityLinked: number;
  remainedUnresolved: number;
  rejected: number;
  totalFetches: number;
  bySource: Record<string, number>;
}

export function summariseConversions(results: ConversionResult[]): ConversionMetrics {
  const bySource: Record<string, number> = {};
  for (const r of results) if (r.sourceResponsible) bySource[r.sourceResponsible] = (bySource[r.sourceResponsible] ?? 0) + 1;
  return {
    attempted: results.length,
    convertedStructuralFit: results.filter((r) => r.outcome === "converted_structural_fit").length,
    convertedOpportunityLinked: results.filter((r) => r.outcome === "converted_opportunity_linked").length,
    remainedUnresolved: results.filter((r) => r.outcome === "unresolved" || r.outcome === "remained_research_candidate").length,
    rejected: results.filter((r) => r.outcome === "rejected").length,
    totalFetches: results.reduce((a, r) => a + r.conversionCostFetches, 0),
    bySource,
  };
}
