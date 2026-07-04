// Phase-8 Move 9 — pre-registered powered evaluation protocol.
//
// A frozen protocol + statistical reporting for the commercial-yield proof. The
// protocol is defined BEFORE outcomes are inspected: fixed arms, equal budgets,
// pre-registered metric + label definitions, and honest sample-size gating. An
// underpowered run is REPORTED as underpowered — never renamed decisive.

export const PROTOCOL_VERSION = "powered-protocol-v1.0";

export type EvalArm = "phase6_order" | "stratified_random" | "phase7_unenriched" | "phase8_enriched" | "enriched_plus_profiles" | "ranked_documents";

export interface PoweredProtocol {
  protocolVersion: string;
  frozenAt: string; // set BEFORE outcomes are computed
  arms: EvalArm[];
  articleBudgetPerArm: number;
  documentBudgetPerArm: number;
  minArticleFetchesForPowered: number; // 100 per spec
  minDocumentsForPowered: number; // 50 per spec
  definitions: {
    relevance: string;
    edgeAcceptance: string;
    leadAcceptance: string;
  };
  primaryMetrics: string[];
  stratifyBySource: boolean;
  preventCandidateLeakage: boolean;
}

export function freezeProtocol(frozenAt: string, over: Partial<PoweredProtocol> = {}): PoweredProtocol {
  return {
    protocolVersion: PROTOCOL_VERSION,
    frozenAt,
    arms: ["phase6_order", "stratified_random", "phase7_unenriched", "phase8_enriched", "enriched_plus_profiles", "ranked_documents"],
    articleBudgetPerArm: 100,
    documentBudgetPerArm: 50,
    minArticleFetchesForPowered: 100,
    minDocumentsForPowered: 50,
    definitions: {
      relevance: "body contains an explicit award/appointment/bidder/tender/procurement relationship sentence (not partnership/investment/corporate)",
      edgeAcceptance: "a resolved-subject direct relationship passing role+temporal+authority+contradiction checks (accepted_direct/accepted_inferred); metadata alone never qualifies",
      leadAcceptance: "an opportunity-linked path with direct capability + evidenced direct relationship + current timing + authoritative coverage + no conflict",
    },
    primaryMetrics: ["relevant_bodies_per_100_fetches", "accepted_edges_per_100_bodies", "accepted_edges_per_100_documents", "opportunity_linked_leads_per_100_items", "accepted_leads_per_operator_hour", "cost_per_accepted_edge"],
    stratifyBySource: true,
    preventCandidateLeakage: true,
    ...over,
  };
}

export interface ArmOutcome {
  arm: EvalArm;
  fetches: number;
  relevantBodies: number;
  relationshipCandidates: number;
  acceptedEdges: number;
  opportunityLinkedLeads: number;
  structuralFitLeads: number;
  operatorMinutes?: number;
  costUsd?: number;
}

export interface ArmMetrics {
  arm: EvalArm;
  fetches: number;
  relevantBodyRate: number;
  relevantBodyCI: [number, number]; // Wilson 95% CI
  acceptedEdgesPer100: number;
  opportunityLeadsPer100: number;
  adequatelyPowered: boolean;
}

// Wilson score interval for a proportion (honest CI on small samples).
function wilson(successes: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Number(Math.max(0, centre - margin).toFixed(3)), Number(Math.min(1, centre + margin).toFixed(3))];
}

export function armMetrics(outcome: ArmOutcome, protocol: PoweredProtocol): ArmMetrics {
  return {
    arm: outcome.arm,
    fetches: outcome.fetches,
    relevantBodyRate: outcome.fetches ? Number((outcome.relevantBodies / outcome.fetches).toFixed(3)) : 0,
    relevantBodyCI: wilson(outcome.relevantBodies, outcome.fetches),
    acceptedEdgesPer100: outcome.relevantBodies || outcome.fetches ? Number(((outcome.acceptedEdges / Math.max(1, outcome.fetches)) * 100).toFixed(1)) : 0,
    opportunityLeadsPer100: outcome.fetches ? Number(((outcome.opportunityLinkedLeads / outcome.fetches) * 100).toFixed(1)) : 0,
    adequatelyPowered: outcome.fetches >= protocol.minArticleFetchesForPowered,
  };
}

export interface ComparisonReport {
  protocolVersion: string;
  arms: ArmMetrics[];
  bestByRelevance?: EvalArm;
  bestByEdges?: EvalArm;
  overallPowered: boolean;
  verdict: "adequately_powered" | "validated_direction_pending_a_powered_run";
  absoluteLift?: { metric: string; enrichedMinusPhase7: number; enrichedMinusPhase6: number };
}

/** Build the comparison report. If any principal arm is underpowered, the verdict
 *  is explicitly "validated_direction_pending_a_powered_run" — never "decisive". */
export function buildComparison(outcomes: ArmOutcome[], protocol: PoweredProtocol): ComparisonReport {
  const metrics = outcomes.map((o) => armMetrics(o, protocol));
  const byRel = [...metrics].sort((a, b) => b.relevantBodyRate - a.relevantBodyRate);
  const byEdge = [...metrics].sort((a, b) => b.acceptedEdgesPer100 - a.acceptedEdgesPer100);
  const overallPowered = metrics.filter((m) => ["phase8_enriched", "phase7_unenriched", "stratified_random"].includes(m.arm)).every((m) => m.adequatelyPowered);

  const enriched = metrics.find((m) => m.arm === "phase8_enriched");
  const p7 = metrics.find((m) => m.arm === "phase7_unenriched");
  const p6 = metrics.find((m) => m.arm === "phase6_order");
  const absoluteLift = enriched && p7 && p6 ? { metric: "relevant_body_rate", enrichedMinusPhase7: Number((enriched.relevantBodyRate - p7.relevantBodyRate).toFixed(3)), enrichedMinusPhase6: Number((enriched.relevantBodyRate - p6.relevantBodyRate).toFixed(3)) } : undefined;

  return {
    protocolVersion: protocol.protocolVersion,
    arms: metrics,
    bestByRelevance: byRel[0]?.arm,
    bestByEdges: byEdge[0]?.acceptedEdgesPer100 ? byEdge[0].arm : undefined,
    overallPowered,
    verdict: overallPowered ? "adequately_powered" : "validated_direction_pending_a_powered_run",
    absoluteLift,
  };
}
