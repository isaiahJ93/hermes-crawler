// Phase-6 Move 12 — source body yield analytics.
//
// Measures which source routes actually create useful relationships and leads,
// from index endpoint → discovered URL → fetched body → accepted edge →
// opportunity path. Every conclusion exposes sample size + uncertainty.
// Recommendations are proposal-only.

export interface BodyYieldRecord {
  sourceId: string;
  endpointType?: string; // rss/news_sitemap/archive/...
  acquisitionMethod?: string; // static/json_ld/render
  itemKind?: "article" | "document";
  sector?: string;
  geography?: string;
  buyer?: string;
  relationPredicate?: string;
  discoveredUrls: number;
  fetchedBodies: number;
  bodyFetchSuccess: number;
  relevantBodies: number;
  duplicateBodies: number;
  entitiesExtracted: number;
  relationshipCandidates: number;
  acceptedEdges: number;
  rejectedEdges: number;
  opportunityLinkedPaths: number;
  nearMissConversions: number;
  qaAccepted: number;
  costUsd: number;
  latencyMs: number;
  bytes: number;
}

export interface BodyYieldConclusion {
  question: string;
  answer: string;
  sampleSize: number;
  uncertainty: string;
}

function agg(records: BodyYieldRecord[], key: (r: BodyYieldRecord) => string | undefined, metric: (r: BodyYieldRecord) => number): Array<{ k: string; v: number; n: number }> {
  const map = new Map<string, { v: number; n: number }>();
  for (const r of records) { const k = key(r); if (!k) continue; const e = map.get(k) ?? { v: 0, n: 0 }; e.v += metric(r); e.n++; map.set(k, e); }
  return [...map.entries()].map(([k, { v, n }]) => ({ k, v, n })).sort((a, b) => b.v - a.v);
}
function sum(rs: BodyYieldRecord[], f: (r: BodyYieldRecord) => number): number { return rs.reduce((a, r) => a + f(r), 0); }

export function buildBodyYield(records: BodyYieldRecord[]): { conclusions: BodyYieldConclusion[]; totals: Record<string, number> } {
  const conclusions: BodyYieldConclusion[] = [];
  const win = (q: string, top: Array<{ k: string; v: number; n: number }>, unit: string): void => {
    if (top[0]) conclusions.push({ question: q, answer: `${top[0].k} (${top[0].v} ${unit})`, sampleSize: top[0].n, uncertainty: "reflects sources actually run; unrun sources absent, not unproductive" });
  };
  win("Which feeds produce the best article yield?", agg(records, (r) => r.endpointType, (r) => r.fetchedBodies), "bodies");
  win("Which article sources create accepted edges?", agg(records, (r) => r.sourceId, (r) => r.acceptedEdges), "edges");
  win("Which relationship predicates support the most leads?", agg(records, (r) => r.relationPredicate, (r) => r.opportunityLinkedPaths), "paths");
  win("Which body-fetch methods are worth rendering?", agg(records, (r) => r.acquisitionMethod, (r) => r.acceptedEdges), "edges");
  // Sources that produce mostly noise (fetched bodies but no accepted edges).
  const noise = agg(records, (r) => r.sourceId, (r) => r.fetchedBodies).filter((x) => records.filter((r) => r.sourceId === x.k).reduce((a, r) => a + r.acceptedEdges, 0) === 0);
  if (noise[0]) conclusions.push({ question: "Which sources produce mostly noise?", answer: `${noise[0].k} (${noise[0].v} bodies, 0 edges)`, sampleSize: noise[0].n, uncertainty: "may need deeper body extraction before de-prioritising" });

  const totals: Record<string, number> = {
    discoveredUrls: sum(records, (r) => r.discoveredUrls),
    fetchedBodies: sum(records, (r) => r.fetchedBodies),
    relevantBodies: sum(records, (r) => r.relevantBodies),
    acceptedEdges: sum(records, (r) => r.acceptedEdges),
    opportunityLinkedPaths: sum(records, (r) => r.opportunityLinkedPaths),
    nearMissConversions: sum(records, (r) => r.nearMissConversions),
    costUsd: sum(records, (r) => r.costUsd),
  };
  return { conclusions, totals };
}

export interface BodyRouteRecommendation { kind: "render_worth_it" | "prefer_feed" | "deprioritise_source"; target: string; rationale: string; requiresOperatorApproval: true; autonomousActivation: false; }

export function recommendBodyRoutes(records: BodyYieldRecord[], minBodies = 5): BodyRouteRecommendation[] {
  const recs: BodyRouteRecommendation[] = [];
  const bySource = new Map<string, BodyYieldRecord[]>();
  for (const r of records) { if (!bySource.has(r.sourceId)) bySource.set(r.sourceId, []); bySource.get(r.sourceId)!.push(r); }
  for (const [sourceId, rs] of bySource) {
    const bodies = sum(rs, (r) => r.fetchedBodies);
    const edges = sum(rs, (r) => r.acceptedEdges);
    if (bodies < minBodies) continue;
    if (edges === 0) recs.push({ kind: "deprioritise_source", target: sourceId, rationale: `${sourceId}: ${bodies} bodies, 0 accepted edges`, requiresOperatorApproval: true, autonomousActivation: false });
    else if (rs.some((r) => r.acquisitionMethod === "render") && edges > 0) recs.push({ kind: "render_worth_it", target: sourceId, rationale: `${sourceId}: render produced ${edges} accepted edges`, requiresOperatorApproval: true, autonomousActivation: false });
  }
  return recs;
}
