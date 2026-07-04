// Phase-5 Move 11 — portfolio opportunity-yield analytics + Move 13 source-depth
// performance learning.
//
// Measures WHERE real opportunity-linked yield comes from. Every conclusion
// exposes sample size, evidence, time window, uncertainty and coverage gaps —
// no opaque "best source" claims. Source-depth recommendations are proposal-
// only (no autonomous cadence/route changes).

export interface YieldRecord {
  sourceFamily: string;
  buyer?: string;
  sector?: string;
  geography?: string;
  projectStage?: string;
  articleType?: string; // award_article | appointment | project_news | landing
  documentType?: string;
  relationshipPredicate?: string;
  nearMissReason?: string;
  articlesCrawled: number;
  documentsExtracted: number;
  projectChainEdges: number;
  buyerEcosystemEdges: number;
  awardRelationships: number;
  bidderRelationships: number;
  categoryCodes: number;
  opportunityLinkedLeads: number;
  structuralFitLeads: number;
  nearMissConversions: number;
  acceptedLeads: number;
  operatorMinutes: number;
  costUsd: number;
  fetchedPages: number;
}

export interface YieldConclusion {
  question: string;
  answer: string;
  sampleSize: number;
  evidence: string[];
  timeWindow: { from: string; to: string };
  uncertainty: string;
  coverageGaps: string;
}

function topBy(records: YieldRecord[], key: (r: YieldRecord) => string | undefined, metric: (r: YieldRecord) => number): Array<{ k: string; v: number; n: number }> {
  const agg = new Map<string, { v: number; n: number }>();
  for (const r of records) { const k = key(r); if (!k) continue; const e = agg.get(k) ?? { v: 0, n: 0 }; e.v += metric(r); e.n++; agg.set(k, e); }
  return [...agg.entries()].map(([k, { v, n }]) => ({ k, v, n })).sort((a, b) => b.v - a.v);
}

export function buildYieldAnalytics(records: YieldRecord[], window: { from: string; to: string }): { conclusions: YieldConclusion[]; totals: Record<string, number> } {
  const conclusions: YieldConclusion[] = [];
  const win = (q: string, a: string, n: number, ev: string[], gap: string): YieldConclusion => ({ question: q, answer: a, sampleSize: n, evidence: ev, timeWindow: window, uncertainty: "reflects sources actually run this window, not the total market", coverageGaps: gap });

  const chainByFamily = topBy(records, (r) => r.sourceFamily, (r) => r.projectChainEdges);
  if (chainByFamily[0]) conclusions.push(win("Which source families create the most project-chain edges?", `${chainByFamily[0].k} (${chainByFamily[0].v} edges)`, chainByFamily[0].n, chainByFamily.slice(0, 3).map((x) => `${x.k}:${x.v}`), "families with zero edges may be under-crawled, not unproductive"));

  const oppByBuyer = topBy(records, (r) => r.buyer, (r) => r.opportunityLinkedLeads);
  if (oppByBuyer[0]) conclusions.push(win("Which buyers produce the most qualified opportunities?", `${oppByBuyer[0].k} (${oppByBuyer[0].v})`, oppByBuyer[0].n, oppByBuyer.slice(0, 3).map((x) => `${x.k}:${x.v}`), "buyers not yet deep-crawled are absent, not opportunity-free"));

  const oppByArticleType = topBy(records, (r) => r.articleType, (r) => r.acceptedLeads);
  if (oppByArticleType[0]) conclusions.push(win("Which article/document types create the best leads?", `${oppByArticleType[0].k}`, oppByArticleType[0].n, oppByArticleType.slice(0, 3).map((x) => `${x.k}:${x.v}`), "landing-only sources under-represented by design"));

  const predByPromotion = topBy(records, (r) => r.relationshipPredicate, (r) => r.opportunityLinkedLeads);
  if (predByPromotion[0]) conclusions.push(win("Which relationship predicates most often support promotion?", `${predByPromotion[0].k}`, predByPromotion[0].n, predByPromotion.slice(0, 3).map((x) => `${x.k}:${x.v}`), "rare predicates have thin samples"));

  const recoverableNearMiss = topBy(records, (r) => r.nearMissReason, (r) => r.nearMissConversions);
  if (recoverableNearMiss[0]) conclusions.push(win("Which near-miss reasons are most recoverable?", `${recoverableNearMiss[0].k}`, recoverableNearMiss[0].n, recoverableNearMiss.slice(0, 3).map((x) => `${x.k}:${x.v}`), "unattempted reasons show zero, not unrecoverable"));

  const effortNoYield = topBy(records, (r) => r.sourceFamily, (r) => r.fetchedPages).filter((x) => {
    const fam = records.filter((r) => r.sourceFamily === x.k);
    return fam.reduce((a, r) => a + r.acceptedLeads, 0) === 0;
  });
  if (effortNoYield[0]) conclusions.push(win("Which sources consume effort without producing useful intelligence?", `${effortNoYield[0].k} (${effortNoYield[0].v} pages, 0 accepted)`, effortNoYield[0].n, effortNoYield.slice(0, 3).map((x) => `${x.k}:${x.v}p`), "may need deeper traversal before de-prioritising"));

  const totals: Record<string, number> = {
    articlesCrawled: sum(records, (r) => r.articlesCrawled),
    documentsExtracted: sum(records, (r) => r.documentsExtracted),
    projectChainEdges: sum(records, (r) => r.projectChainEdges),
    opportunityLinkedLeads: sum(records, (r) => r.opportunityLinkedLeads),
    structuralFitLeads: sum(records, (r) => r.structuralFitLeads),
    nearMissConversions: sum(records, (r) => r.nearMissConversions),
    acceptedLeads: sum(records, (r) => r.acceptedLeads),
    costUsd: sum(records, (r) => r.costUsd),
  };
  return { conclusions, totals };
}

function sum(rs: YieldRecord[], f: (r: YieldRecord) => number): number { return rs.reduce((a, r) => a + f(r), 0); }

// ── Move 13 — source-depth performance learning (proposal-only) ─────────────

export interface DepthRecommendation {
  kind: "increase_depth" | "reduce_depth" | "monitor_cadence" | "prefer_sitemap" | "prefer_pdf_index" | "prefer_parser";
  target: string;
  rationale: string;
  requiresOperatorApproval: true;
  autonomousActivation: false;
}

/** Recommend (never apply) deep-crawl route changes from yield records. */
export function recommendDepthChanges(records: YieldRecord[], minPages = 10): DepthRecommendation[] {
  const recs: DepthRecommendation[] = [];
  const byFamily = new Map<string, YieldRecord[]>();
  for (const r of records) { if (!byFamily.has(r.sourceFamily)) byFamily.set(r.sourceFamily, []); byFamily.get(r.sourceFamily)!.push(r); }
  for (const [family, rs] of byFamily) {
    const pages = sum(rs, (r) => r.fetchedPages);
    const edges = sum(rs, (r) => r.projectChainEdges + r.awardRelationships);
    const accepted = sum(rs, (r) => r.acceptedLeads);
    if (pages < minPages) continue;
    if (edges / pages >= 0.3 || accepted > 0) recs.push({ kind: "increase_depth", target: family, rationale: `${family}: ${edges} edges / ${pages} pages, ${accepted} accepted`, requiresOperatorApproval: true, autonomousActivation: false });
    else if (edges === 0 && accepted === 0) recs.push({ kind: "reduce_depth", target: family, rationale: `${family}: ${pages} pages, 0 edges, 0 accepted`, requiresOperatorApproval: true, autonomousActivation: false });
  }
  return recs;
}
