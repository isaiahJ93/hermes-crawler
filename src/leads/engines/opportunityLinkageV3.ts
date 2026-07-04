// Phase-6 Move 8 — opportunity linkage engine v3.
//
// Converts ACCEPTED project-chain + buyer-ecosystem edges into evidence-backed
// opportunity-linked leads over 7 supported path types. Every edge + source is
// visible; no hidden inference chain; structural-fit stays structural-fit when
// the opportunity path is incomplete; no promotion from sector/geography
// similarity alone. Builds on the v2 six-condition gate but works from real
// accepted edges (not caller booleans).

import type { AcceptedEdge } from "../graph/edgeAcceptance";
import { canPromote } from "../graph/edgeAcceptance";

export type PathStrength = "direct" | "strong" | "research_candidate" | "unsupported";

export interface GraphEdgeRef { edgeKey: string; predicate: string; status: string; sourceUrl: string; }
export interface FindingRef { kind: string; ref: string; }
export interface CoverageReport { sources: number; authoritative: boolean; }
export interface ConflictReport { conflicts: string[]; }

export interface OpportunityLinkagePath {
  companyId: string;
  opportunityId?: string;
  projectId?: string;
  buyerId?: string;
  edges: GraphEdgeRef[];
  directCapabilityRefs: FindingRef[];
  timingRefs: FindingRef[];
  sourceCoverage: CoverageReport;
  conflicts: ConflictReport;
  pathStrength: PathStrength;
  missingLinks: string[];
  whyNow: string[];
  operatorReviewRequired: boolean;
  pathType?: string;
}

export interface LinkageV3Input {
  companyId: string;
  directCapability?: FindingRef; // condition: direct capability
  matchedPackage?: string; // relevant category/work package
  relationshipEdges: AcceptedEdge[]; // accepted edges connecting company↔buyer/project
  currentTiming?: FindingRef; // current tender/award/registration event
  sourceCoverage: CoverageReport;
  conflicts: string[];
  sectorOnly?: boolean; // if the only link is sector/geo similarity
}

// The 7 supported path types keyed by the promoting predicate.
const PATH_TYPE: Record<string, string> = {
  BID_FOR: "direct_public_bidder_on_active_opportunity",
  PREQUALIFIED_FOR: "prequalified_for_relevant_package",
  REGISTERED_WITH: "historic_buyer_relationship_plus_current_opportunity",
  SUBCONTRACTOR_FOR: "project_participant_plus_supported_downstream_package",
  SUPPLIES_PROJECT: "supplier_or_category_list_plus_active_buyer_opportunity",
  AWARDED_CONTRACT_FOR: "award_chain_relationship_plus_current_follow_on",
  EPC_FOR: "consultant_epc_relationship_plus_evidenced_upcoming_package",
  CONSULTANT_FOR: "consultant_epc_relationship_plus_evidenced_upcoming_package",
};

/** Evaluate opportunity linkage from ACCEPTED edges. No promotion from sector/
 *  geo similarity; incomplete → structural-fit/research candidate; fails closed. */
export function evaluateLinkageV3(input: LinkageV3Input): OpportunityLinkagePath {
  const missingLinks: string[] = [];
  const whyNow: string[] = [];
  const edgeRefs: GraphEdgeRef[] = input.relationshipEdges.map((e) => ({ edgeKey: `${e.subjectId ?? e.subjectRaw}|${e.predicate}|${e.objectId ?? e.objectRaw}`, predicate: e.predicate, status: e.status, sourceUrl: e.evidence.sourceUrl }));

  if (input.sectorOnly) {
    return base(input, edgeRefs, "unsupported", ["no relationship — sector/geography similarity only"], [], false);
  }
  if (!input.directCapability) missingLinks.push("direct_capability");
  if (!input.matchedPackage) missingLinks.push("matched_work_package");

  // A promoting edge must be accepted_direct (accepted_inferred cannot promote).
  const promoting = input.relationshipEdges.find((e) => canPromote(e) && PATH_TYPE[e.predicate]);
  if (!promoting) missingLinks.push("evidenced_direct_relationship");
  if (!input.currentTiming) missingLinks.push("current_timing");
  if (!input.sourceCoverage.authoritative) missingLinks.push("authoritative_source_coverage");
  if (input.conflicts.length > 0) {
    return base(input, edgeRefs, "unsupported", missingLinks, input.conflicts, true);
  }

  if (missingLinks.length === 0 && promoting) {
    whyNow.push(`current package "${input.matchedPackage}" with accepted_direct ${promoting.predicate} relationship`);
    if (input.currentTiming) whyNow.push(`timing: ${input.currentTiming.ref}`);
    const path = base(input, edgeRefs, "direct", [], [], true);
    path.pathType = PATH_TYPE[promoting.predicate];
    path.whyNow = whyNow;
    path.timingRefs = input.currentTiming ? [input.currentTiming] : [];
    path.directCapabilityRefs = input.directCapability ? [input.directCapability] : [];
    return path;
  }
  // Missing only timing OR only coverage but has a direct relationship+cap+package
  // → strong research candidate (not promoted; structural-fit retained).
  const strength: PathStrength = promoting && input.directCapability && input.matchedPackage ? "strong" : "research_candidate";
  return base(input, edgeRefs, strength, missingLinks, [], false);
}

function base(input: LinkageV3Input, edges: GraphEdgeRef[], pathStrength: PathStrength, missingLinks: string[], conflicts: string[], review: boolean): OpportunityLinkagePath {
  return {
    companyId: input.companyId,
    edges,
    directCapabilityRefs: input.directCapability ? [input.directCapability] : [],
    timingRefs: input.currentTiming ? [input.currentTiming] : [],
    sourceCoverage: input.sourceCoverage,
    conflicts: { conflicts },
    pathStrength,
    missingLinks,
    whyNow: [],
    operatorReviewRequired: review,
  };
}

export function isPromotable(path: OpportunityLinkagePath): boolean {
  return path.pathStrength === "direct";
}
