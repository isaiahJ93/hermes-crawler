// Phase-4 Move 9 — source and route performance learning.
//
// Tracks performance across many dimensions and PROPOSES planning
// recommendations — never auto-mutates rules or thresholds. Recommendations
// flow: performance history → recommendation → offline evaluation → operator
// approval → versioned activation (the last two are external/gated).

export type RouteDimension =
  | "source" | "adapter" | "source_family" | "domain" | "query_template"
  | "document_parser" | "research_mode" | "profile" | "task_type"
  | "geography" | "sector" | "buyer" | "project_type";

export interface RouteMetricSample {
  dimension: RouteDimension;
  key: string;
  success: boolean;
  meaningful: boolean;
  entityYield: number;
  relevantLeadYield: number;
  opportunityYield: number;
  relationshipYield: number;
  qaAccepted?: boolean;
  contradiction?: boolean;
  falsePositive?: boolean;
  latencyMs?: number;
  bytes?: number;
  costUsd?: number;
  operatorAccepted?: boolean;
  operatorMinutes?: number;
}

export interface RouteMetrics {
  dimension: RouteDimension;
  key: string;
  samples: number;
  successRate: number;
  meaningfulRate: number;
  entityYield: number;
  relevantLeadYield: number;
  opportunityYield: number;
  relationshipYield: number;
  qaAcceptanceRate: number;
  contradictionRate: number;
  falsePositiveRate: number;
  avgLatencyMs: number;
  totalCostUsd: number;
  acceptedLeadsPerOperatorMinute: number;
}

export function aggregateMetrics(samples: RouteMetricSample[]): RouteMetrics[] {
  const groups = new Map<string, RouteMetricSample[]>();
  for (const s of samples) {
    const id = `${s.dimension}|${s.key}`;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(s);
  }
  const out: RouteMetrics[] = [];
  for (const [id, arr] of groups) {
    const [dimension, key] = id.split("|") as [RouteDimension, string];
    const n = arr.length;
    const sum = (f: (s: RouteMetricSample) => number) => arr.reduce((a, s) => a + f(s), 0);
    const rate = (f: (s: RouteMetricSample) => boolean) => arr.filter(f).length / n;
    const opMinutes = sum((s) => s.operatorMinutes ?? 0);
    const accepted = arr.filter((s) => s.operatorAccepted).length;
    out.push({
      dimension, key, samples: n,
      successRate: rate((s) => s.success),
      meaningfulRate: rate((s) => s.meaningful),
      entityYield: sum((s) => s.entityYield),
      relevantLeadYield: sum((s) => s.relevantLeadYield),
      opportunityYield: sum((s) => s.opportunityYield),
      relationshipYield: sum((s) => s.relationshipYield),
      qaAcceptanceRate: rate((s) => s.qaAccepted === true),
      contradictionRate: rate((s) => s.contradiction === true),
      falsePositiveRate: rate((s) => s.falsePositive === true),
      avgLatencyMs: n ? Math.round(sum((s) => s.latencyMs ?? 0) / n) : 0,
      totalCostUsd: sum((s) => s.costUsd ?? 0),
      acceptedLeadsPerOperatorMinute: opMinutes > 0 ? accepted / opMinutes : 0,
    });
  }
  return out;
}

export interface RouteRecommendation {
  kind: "prefer_acquisition_method" | "prefer_source_order" | "prefer_query_family" | "prefer_research_mode" | "deprioritise_source" | "change_cadence" | "raise_depth_threshold";
  target: string;
  rationale: string;
  supportingMetrics: RouteMetrics;
  requiresOfflineEval: true;
  requiresOperatorApproval: true;
  autonomousActivation: false;
}

/** Recommend (never apply) planning changes from route metrics. Every
 *  recommendation is explainable and gated behind offline eval + operator
 *  approval. */
export function recommendRouteChanges(metrics: RouteMetrics[], minSamples = 5): RouteRecommendation[] {
  const recs: RouteRecommendation[] = [];
  for (const m of metrics.filter((x) => x.samples >= minSamples)) {
    if (m.dimension === "source" || m.dimension === "source_family") {
      if (m.meaningfulRate >= 0.6 && m.relevantLeadYield > 0) {
        recs.push({ kind: "prefer_source_order", target: m.key, rationale: `${m.key}: ${(m.meaningfulRate * 100).toFixed(0)}% meaningful, ${m.relevantLeadYield} relevant leads over ${m.samples} runs`, supportingMetrics: m, requiresOfflineEval: true, requiresOperatorApproval: true, autonomousActivation: false });
      } else if (m.meaningfulRate <= 0.2 || m.falsePositiveRate >= 0.4) {
        recs.push({ kind: "deprioritise_source", target: m.key, rationale: `${m.key}: low meaningful rate ${(m.meaningfulRate * 100).toFixed(0)}% / high false-positive ${(m.falsePositiveRate * 100).toFixed(0)}%`, supportingMetrics: m, requiresOfflineEval: true, requiresOperatorApproval: true, autonomousActivation: false });
      }
    }
    if (m.dimension === "query_template" && m.meaningfulRate >= 0.5) {
      recs.push({ kind: "prefer_query_family", target: m.key, rationale: `query family ${m.key} yields meaningful results ${(m.meaningfulRate * 100).toFixed(0)}%`, supportingMetrics: m, requiresOfflineEval: true, requiresOperatorApproval: true, autonomousActivation: false });
    }
  }
  return recs;
}
