// Phase-5 Move 7 — opportunity linkage engine v2.
//
// Converts project/award/buyer/capability relationships into DEFENSIBLE
// opportunity-linked leads. An opportunity-linked lead needs ALL six conditions;
// anything short stays a research candidate. Every result exposes its full path,
// per-edge evidence, timing, confidence, missing links, conflicts and why-now —
// no hidden inference chain.

import type { SourceRef } from "../../contracts/types";
import type { CommercialRole, ProjectPredicate } from "../discovery/relationshipExtraction";

export interface LinkageEdge {
  predicate: ProjectPredicate | "REGISTERED_WITH" | "PREQUALIFIED_WITH" | "MATCHES_CAPABILITY" | "PUBLIC_BIDDER_ON";
  role?: CommercialRole;
  fromId: string;
  toId: string;
  direct: boolean;
  evidence: SourceRef[];
  publicationDate?: string;
  confidence: number;
}

export interface LinkageInput {
  companyId: string;
  hasDirectCapability: boolean; // condition 1
  matchedWorkPackage?: string; // condition 2
  relationshipEdges: LinkageEdge[]; // condition 3 candidates
  currentTiming: boolean; // condition 4
  sourceCoverageOk: boolean; // condition 5
  disqualifyingConflict?: string; // condition 6 (present ⇒ fail)
  now: string;
}

export type LinkageForm =
  | "public_bidder_on_relevant_opportunity"
  | "prequalified_for_relevant_package"
  | "prior_buyer_relationship_plus_current_package"
  | "project_participant_plus_public_downstream_package"
  | "public_supplier_list_for_active_opportunity"
  | "supported_chain_role_plus_current_event";

// Which relationship edges can support opportunity-linked promotion.
const PROMOTING_PREDICATES = new Set([
  "PUBLIC_BIDDER_ON", "PREQUALIFIED_WITH", "REGISTERED_WITH",
  "AWARDED_MAIN_CONTRACT_FOR", "EPC_FOR", "SUBCONTRACTOR_FOR", "SUPPLIES", "WON_LOT", "APPOINTED_TO",
]);

export interface LinkageResult {
  companyId: string;
  outcome: "opportunity_linked" | "research_candidate" | "reject";
  form?: LinkageForm;
  path: LinkageEdge[];
  missingLinks: string[];
  conflicts: string[];
  disconfirmingEvidence: string[];
  whyNow?: string;
  confidence: number;
  operatorReviewRequired: boolean;
}

/** Evaluate opportunity linkage. Fails CLOSED to research_candidate unless every
 *  condition holds and at least one promoting relationship edge exists. */
export function evaluateLinkage(input: LinkageInput): LinkageResult {
  const missingLinks: string[] = [];
  const conflicts: string[] = [];
  if (!input.hasDirectCapability) missingLinks.push("direct_capability");
  if (!input.matchedWorkPackage) missingLinks.push("matched_work_package");
  const promotingEdge = input.relationshipEdges.find((e) => PROMOTING_PREDICATES.has(e.predicate) && e.direct && e.evidence.length > 0);
  if (!promotingEdge) missingLinks.push("evidenced_buyer_or_project_relationship");
  if (!input.currentTiming) missingLinks.push("current_timing");
  if (!input.sourceCoverageOk) missingLinks.push("source_coverage");
  if (input.disqualifyingConflict) conflicts.push(input.disqualifyingConflict);

  const path = promotingEdge ? [promotingEdge] : [];

  // Disqualifying conflict → reject.
  if (conflicts.length > 0) {
    return { companyId: input.companyId, outcome: "reject", path, missingLinks, conflicts, disconfirmingEvidence: conflicts, confidence: 0, operatorReviewRequired: true };
  }
  // All conditions met → opportunity_linked.
  if (missingLinks.length === 0 && promotingEdge) {
    const form = linkageForm(promotingEdge);
    return {
      companyId: input.companyId, outcome: "opportunity_linked", form, path,
      missingLinks: [], conflicts: [], disconfirmingEvidence: [],
      whyNow: `current package "${input.matchedWorkPackage}" with evidenced ${promotingEdge.predicate} relationship`,
      confidence: Math.min(0.85, 0.5 + promotingEdge.confidence * 0.4),
      operatorReviewRequired: true, // opportunity-linked always surfaces for operator review
    };
  }
  // Otherwise research candidate (never silently promoted).
  return {
    companyId: input.companyId, outcome: "research_candidate", path,
    missingLinks, conflicts: [], disconfirmingEvidence: [],
    confidence: 0.3, operatorReviewRequired: false,
  };
}

function linkageForm(edge: LinkageEdge): LinkageForm {
  switch (edge.predicate) {
    case "PUBLIC_BIDDER_ON": return "public_bidder_on_relevant_opportunity";
    case "PREQUALIFIED_WITH": return "prequalified_for_relevant_package";
    case "REGISTERED_WITH": return "prior_buyer_relationship_plus_current_package";
    case "AWARDED_MAIN_CONTRACT_FOR": case "EPC_FOR": case "APPOINTED_TO": return "supported_chain_role_plus_current_event";
    case "SUBCONTRACTOR_FOR": case "SUPPLIES": case "WON_LOT": return "project_participant_plus_public_downstream_package";
    default: return "public_supplier_list_for_active_opportunity";
  }
}
