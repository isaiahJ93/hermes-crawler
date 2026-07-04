// Phase-7 Move 11 — ranking calibration and feedback.
//
// Compares predicted rank priority with ACTUAL body + edge yield, and proposes
// (never applies) ranker changes. Workflow: observed outcome → calibration
// report → proposed change → offline replay → gold regression → operator
// approval → versioned activation. No autonomous weight updates.

export interface CalibrationObservation {
  candidateId: string;
  predictedBand: string;
  predictedScore: number;
  actualBodyRelevant: boolean;
  relationCandidates: number;
  acceptedEdges: number;
  leadConversion?: "opportunity_linked" | "structural_vaultry_fit" | "research_candidate" | "reject";
  sourceId: string;
  contentType: string;
  costUsd?: number;
  latencyMs?: number;
}

export interface CalibrationReport {
  totalObserved: number;
  // Precision of each band: fraction of fetched candidates in that band that
  // yielded ≥1 accepted edge.
  bandPrecision: Record<string, { fetched: number; withEdges: number; precision: number }>;
  // Bands that over-predicted (high rank, no yield) and under-predicted.
  overPredicted: string[]; // sourceIds fetched high but 0 edges
  underPredicted: string[]; // sourceIds fetched low (exploration) but yielded edges
  meanEdgesPerBody: number;
}

export function buildCalibrationReport(obs: CalibrationObservation[]): CalibrationReport {
  const bands = new Map<string, { fetched: number; withEdges: number }>();
  for (const o of obs) {
    const b = bands.get(o.predictedBand) ?? { fetched: 0, withEdges: 0 };
    b.fetched++;
    if (o.acceptedEdges > 0) b.withEdges++;
    bands.set(o.predictedBand, b);
  }
  const bandPrecision: CalibrationReport["bandPrecision"] = {};
  for (const [band, { fetched, withEdges }] of bands) bandPrecision[band] = { fetched, withEdges, precision: fetched ? Number((withEdges / fetched).toFixed(3)) : 0 };

  const bySource = new Map<string, { high: number; highEdges: number; explore: number; exploreEdges: number }>();
  for (const o of obs) {
    const s = bySource.get(o.sourceId) ?? { high: 0, highEdges: 0, explore: 0, exploreEdges: 0 };
    if (o.predictedBand === "fetch_first" || o.predictedBand === "high") { s.high++; if (o.acceptedEdges > 0) s.highEdges++; }
    if (o.predictedBand === "exploration") { s.explore++; if (o.acceptedEdges > 0) s.exploreEdges++; }
    bySource.set(o.sourceId, s);
  }
  const overPredicted = [...bySource.entries()].filter(([, s]) => s.high >= 3 && s.highEdges === 0).map(([id]) => id);
  const underPredicted = [...bySource.entries()].filter(([, s]) => s.explore >= 1 && s.exploreEdges > 0).map(([id]) => id);

  return {
    totalObserved: obs.length,
    bandPrecision,
    overPredicted,
    underPredicted,
    meanEdgesPerBody: obs.length ? Number((obs.reduce((a, o) => a + o.acceptedEdges, 0) / obs.length).toFixed(3)) : 0,
  };
}

export interface RankerChangeProposal {
  kind: "term_weight" | "source_profile" | "path_pattern" | "document_priority" | "source_budget" | "exploration_rate";
  target: string;
  rationale: string;
  requiresOfflineReplay: true;
  requiresGoldRegression: true;
  requiresOperatorApproval: true;
  autonomousActivation: false;
}

/** Propose (never apply) ranker changes from a calibration report. */
export function proposeRankerChanges(report: CalibrationReport): RankerChangeProposal[] {
  const props: RankerChangeProposal[] = [];
  for (const src of report.overPredicted) props.push({ kind: "source_profile", target: src, rationale: `${src} fetched high-band ≥3× with 0 edges — propose lowering source weight`, requiresOfflineReplay: true, requiresGoldRegression: true, requiresOperatorApproval: true, autonomousActivation: false });
  for (const src of report.underPredicted) props.push({ kind: "exploration_rate", target: src, rationale: `${src} yielded edges from the exploration lane — propose raising its priority`, requiresOfflineReplay: true, requiresGoldRegression: true, requiresOperatorApproval: true, autonomousActivation: false });
  return props;
}
