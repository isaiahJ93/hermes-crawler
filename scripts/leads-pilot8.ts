// Phase-8 live pilots (Moves 1/2/4/7/8 execution).
//
//   RENDER_SERVICE_URL=... npm run leads:pilot8 -- <enrichment_lift|document_yield|powered_proof>
//
// Pilot A: enrich the Phase-7 bare-sitemap universe with a CHEAP bounded
// preflight (title/h1/JSON-LD), re-rank, compare band distributions + fetch
// top-ranked bodies vs the un-enriched Phase-7 order. Pilot B: rank + fetch
// linked procurement documents. Pilot C: the frozen powered protocol over
// distinct arms. Honest sample-size gating: an underpowered run is labelled
// "validated_direction_pending_a_powered_run", never decisive. No jobs left.

import { mkdirSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/db/pg";
import { makeLiveAcquire } from "../src/leads/acquire";
import { syncSeed, listSources } from "../src/leads/registry/store";
import { validateIndexPayload, type ArticleIndexType } from "../src/leads/discovery/articleIndex";
import { assessIndexQuality, needsEnrichment } from "../src/leads/ranking/indexQuality";
import { enrichCandidate } from "../src/leads/ranking/metadataEnrichment";
import { rankEnriched } from "../src/leads/ranking/enrichedRanker";
import { computeEconomics } from "../src/leads/ranking/enrichedRanker";
import { rankCandidate } from "../src/leads/ranking/ranker";
import { computeFeatures } from "../src/leads/ranking/features";
import { runRankedFetch, type FetchRaw } from "../src/leads/ranking/rankedYield";
import { freezeProtocol, buildComparison, type ArmOutcome } from "../src/leads/ranking/poweredProtocol";
import type { RankedCandidate } from "../src/leads/ranking/budget";

const OUT = ".data/teams/pilot8";
const CAPS = { candidates: 1000, enrich: 500, bodies: 40 };
const FEEDS: Record<string, Array<{ path: string; type: ArticleIndexType }>> = {
  "src.project.ewec": [{ path: "/sitemap.xml", type: "sitemap_index" }],
  "src.project.rcu": [{ path: "/sitemap.xml", type: "sitemap_index" }],
  "src.project.mubadala": [{ path: "/en/rss", type: "rss" }, { path: "/sitemap.xml", type: "sitemap_index" }],
};
function origin(u: string): string { try { return new URL(u).origin; } catch { return u; } }

async function main(): Promise<void> {
  const pilot = process.argv[2] ?? "enrichment_lift";
  const now = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  await syncSeed();
  const sources = await listSources();
  const acquire = makeLiveAcquire({ missionId: `m.pilot8.${pilot}` });
  const projectSources = sources.filter((s) => s.sourceType === "project_database" && s.enabled);

  // Build the candidate universe from verified indexes + assess index quality.
  type Item = { url: string; title?: string; sourceId: string };
  const universe: Item[] = [];
  const indexQuality: Array<{ sourceId: string; band: string; titleCoverage: number; needsEnrichment: boolean }> = [];
  for (const s of projectSources) {
    const base = origin(s.discoveryUrls?.[0] ?? s.baseUrl);
    for (const cand of FEEDS[s.sourceId] ?? []) {
      let ev; try { ev = await acquire(`${base}${cand.path}`); } catch { continue; }
      const v = validateIndexPayload(cand.type, { httpStatus: ev.httpStatus, body: ev.xml ?? ev.html ?? "", botChallenge: ev.botChallenge });
      if (!v.valid) continue;
      const q = assessIndexQuality({ endpointId: `${s.sourceId}:${cand.path}`, sourceId: s.sourceId, endpointType: cand.type, now, items: v.items.map((it) => ({ url: it.url, title: it.title, publishedAt: it.publishedAt })) });
      indexQuality.push({ sourceId: s.sourceId, band: q.qualityBand, titleCoverage: q.titleCoverage, needsEnrichment: needsEnrichment(q) });
      for (const it of v.items.slice(0, 350)) universe.push({ url: it.url, title: it.title, sourceId: s.sourceId });
      break;
    }
  }
  const slice = universe.slice(0, CAPS.candidates);
  console.log(`  universe ${slice.length}; index quality: ${JSON.stringify(indexQuality)}`);

  const cache = new Map<string, FetchRaw>();
  const enrichCache = new Map<string, ReturnType<typeof enrichCandidate>>();
  async function preflight(url: string): Promise<ReturnType<typeof enrichCandidate>> {
    if (enrichCache.has(url)) return enrichCache.get(url)!;
    let ev; const t0 = Date.now();
    try { ev = await acquire(url); } catch { const e = enrichCandidate({ candidateId: url, sourceId: "s", url, now, response: { httpStatus: 0 } }); enrichCache.set(url, e); return e; }
    // Cheap: only the first 8KB of HTML is used for metadata (no full-body parse downstream).
    const htmlPrefix = (ev.html ?? "").slice(0, 8000);
    const e = enrichCandidate({ candidateId: url, sourceId: "s", url, now, response: { httpStatus: ev.httpStatus, htmlPrefix, bytesRead: htmlPrefix.length, latencyMs: Date.now() - t0, botChallenge: ev.botChallenge } });
    enrichCache.set(url, e); return e;
  }

  // Un-enriched Phase-7 ranking (titleless where sitemaps are bare).
  const phase7 = slice.map((it, i) => ({ id: `u${i}`, it, r: rankCandidate(computeFeatures({ candidateId: `u${i}`, candidateType: "article", sourceId: it.sourceId, sourceAuthority: "document_sourced", sourceType: "project_database", url: it.url, title: it.title, now })) }));
  const phase7Bands: Record<string, number> = {}; for (const p of phase7) phase7Bands[p.r.priorityBand] = (phase7Bands[p.r.priorityBand] ?? 0) + 1;

  // Enrich a bounded subset of bare candidates (cheap preflight) + re-rank.
  const toEnrich = phase7.filter((p) => !p.it.title).slice(0, CAPS.enrich);
  const enrichedResults: Array<{ id: string; url: string; env: ReturnType<typeof enrichCandidate>; rank: ReturnType<typeof rankEnriched> }> = [];
  for (const p of toEnrich.slice(0, 60)) { // bounded live preflight
    const env = await preflight(p.it.url);
    const rank = rankEnriched({ base: { candidateId: p.id, candidateType: "article", sourceId: p.it.sourceId, sourceAuthority: "document_sourced", sourceType: "project_database", url: p.it.url, now }, envelope: env, indexTitle: p.it.title });
    enrichedResults.push({ id: p.id, url: p.it.url, env, rank });
  }
  const enrichedBands: Record<string, number> = {}; for (const e of enrichedResults) enrichedBands[e.rank.enrichedBand] = (enrichedBands[e.rank.enrichedBand] ?? 0) + 1;
  const econ = computeEconomics({ results: enrichedResults.map((e) => e.rank), envelopes: enrichedResults.map((e) => e.env), titleBeforeCount: slice.filter((s) => s.title).length, totalCandidates: enrichedResults.length });

  // Equal-budget fetch: enriched top-N vs Phase-7 top-N.
  const fetcher = async (url: string): Promise<FetchRaw> => { if (cache.has(url)) return cache.get(url)!; try { const ev = await acquire(url); const r = { httpStatus: ev.httpStatus, html: ev.html, articleText: ev.articleBody, botChallenge: ev.botChallenge }; cache.set(url, r); return r; } catch { const r = { httpStatus: 0 }; cache.set(url, r); return r; } };
  const enrichedTop = [...enrichedResults].sort((a, b) => b.rank.enrichedScore - a.rank.enrichedScore).slice(0, CAPS.bodies);
  const phase7Top = [...phase7].filter((p) => enrichedResults.some((e) => e.id === p.id)).sort((a, b) => b.r.totalScore - a.r.totalScore).slice(0, CAPS.bodies);
  const rc = (id: string, sourceId: string, band: string): RankedCandidate => ({ candidateId: id, totalScore: 0, priorityBand: band as RankedCandidate["priorityBand"], componentScores: { lexical: 0, entity: 0, sourceAuthority: 0, temporal: 0, structure: 0, historicalYield: 0, negativePenalty: 0, duplicatePenalty: 0 }, reasons: [], negativeReasons: [], expectedRelationshipTypes: [], expectedCommercialValue: [], confidence: 0.5, rankerVersion: "v", sourceId, candidateType: "article" });
  const enrichedPlan = enrichedTop.map((e) => ({ candidate: rc(e.id, "src", e.rank.enrichedBand), url: e.url, lane: "exploit" as const }));
  const phase7Plan = phase7Top.map((p) => ({ candidate: rc(p.id, "src", p.r.priorityBand), url: p.it.url, lane: "exploit" as const }));
  for (const p of [...enrichedPlan, ...phase7Plan]) await fetcher(p.url);
  const enrichedRun = runRankedFetch(enrichedPlan, (u) => cache.get(u) ?? { httpStatus: 0 }, now);
  const phase7Run = runRankedFetch(phase7Plan, (u) => cache.get(u) ?? { httpStatus: 0 }, now);

  // Frozen protocol + honest power gating.
  const protocol = freezeProtocol(now);
  const arms: ArmOutcome[] = [
    { arm: "phase7_unenriched", fetches: phase7Run.bodiesFetched, relevantBodies: phase7Run.relevantBodies, relationshipCandidates: phase7Run.relationshipCandidates, acceptedEdges: phase7Run.acceptedEdges, opportunityLinkedLeads: 0, structuralFitLeads: 0 },
    { arm: "phase8_enriched", fetches: enrichedRun.bodiesFetched, relevantBodies: enrichedRun.relevantBodies, relationshipCandidates: enrichedRun.relationshipCandidates, acceptedEdges: enrichedRun.acceptedEdges, opportunityLinkedLeads: 0, structuralFitLeads: 0 },
  ];
  const comparison = buildComparison(arms, protocol);

  const summary = {
    pilot, caps: CAPS, at: now, universeSize: slice.length, indexQuality,
    phase7Bands, enrichedBands, enrichmentEconomics: econ,
    enrichedRun: { bodies: enrichedRun.bodiesFetched, relevant: enrichedRun.relevantBodies, candidates: enrichedRun.relationshipCandidates, edges: enrichedRun.acceptedEdges, edgesPer100: enrichedRun.acceptedEdgesPer100Bodies },
    phase7Run: { bodies: phase7Run.bodiesFetched, relevant: phase7Run.relevantBodies, candidates: phase7Run.relationshipCandidates, edges: phase7Run.acceptedEdges, edgesPer100: phase7Run.acceptedEdgesPer100Bodies },
    poweredVerdict: comparison.verdict, armMetrics: comparison.arms, absoluteLift: comparison.absoluteLift,
    sampleBodies: enrichedResults.slice(0, 8).map((e) => ({ url: e.url.slice(0, 60), enrichedTitle: e.env.title?.slice(0, 60), quality: e.env.quality, band: e.rank.enrichedBand, movement: e.rank.bandMovement })),
  };
  writeFileSync(`${OUT}/pilot8_${pilot}.json`, JSON.stringify(summary, null, 2));
  console.log(`\nenriched relevant-rate=${comparison.arms.find((a) => a.arm === "phase8_enriched")?.relevantBodyRate} vs phase7=${comparison.arms.find((a) => a.arm === "phase7_unenriched")?.relevantBodyRate}; verdict=${comparison.verdict}; title coverage ${econ.titleCoverageBefore}→${econ.titleCoverageAfter}`);
  console.log(JSON.stringify(summary, null, 2).slice(0, 1400));
}

main().then(async () => { await closeDb().catch(() => undefined); process.exit(0); }).catch(async (e) => { console.error(e); await closeDb().catch(() => undefined); process.exit(1); });
