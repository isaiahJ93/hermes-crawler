// Phase-7 live pilots (Moves 3/5/7/9/12 execution).
//
//   RENDER_SERVICE_URL=... npm run leads:pilot7 -- <ranking_lift|full_cap_yield|monitoring_normalisation>
//
// Pilot A/B: re-discover the verified-feed URL universe, RANK every candidate,
// allocate a bounded budget, fetch the TOP-ranked bodies first, and measure
// edge yield vs the Phase-6 unranked order. Pilot C: monitoring normalisation
// (raw vs normalized material classification) over reachable sources — fixes the
// Phase-6 Pilot-C false-material rate. Honest, bounded; no scheduler left active.

import { mkdirSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/db/pg";
import { makeLiveAcquire } from "../src/leads/acquire";
import { syncSeed, listSources } from "../src/leads/registry/store";
import { validateIndexPayload, type ArticleIndexType } from "../src/leads/discovery/articleIndex";
import { computeFeatures } from "../src/leads/ranking/features";
import { rankCandidate, defaultSourceProfile } from "../src/leads/ranking/ranker";
import { allocateBudget, defaultBudgetPolicy, type RankedCandidate } from "../src/leads/ranking/budget";
import { runRankedFetch, yieldLift, type FetchRaw } from "../src/leads/ranking/rankedYield";
import { classifyNormalized } from "../src/leads/live/monitoringNormalize";

const OUT = ".data/teams/pilot7";
const CAPS = { candidates: 1000, bodies: 150, docs: 50, edges: 50 };

const FEED_CANDIDATES: Record<string, Array<{ path: string; type: ArticleIndexType }>> = {
  "src.project.mubadala": [{ path: "/en/rss", type: "rss" }, { path: "/sitemap.xml", type: "sitemap_index" }],
  "src.project.ewec": [{ path: "/sitemap.xml", type: "sitemap_index" }],
  "src.project.rcu": [{ path: "/sitemap.xml", type: "sitemap_index" }],
};
function origin(u: string): string { try { return new URL(u).origin; } catch { return u; } }

async function main(): Promise<void> {
  const pilot = process.argv[2] ?? "ranking_lift";
  const now = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  await syncSeed();
  const sources = await listSources();
  const acquire = makeLiveAcquire({ missionId: `m.pilot7.${pilot}` });

  if (pilot === "monitoring_normalisation") { await monitoringPilot(sources, acquire, now); return; }

  const projectSources = sources.filter((s) => s.sourceType === "project_database" && s.enabled);

  // 1) Re-discover the verified-feed URL universe.
  type Item = { url: string; title?: string; publishedAt?: string; sourceId: string };
  const universe: Item[] = [];
  const verifiedEndpoints: string[] = [];
  for (const s of projectSources) {
    const base = origin(s.discoveryUrls?.[0] ?? s.baseUrl);
    for (const cand of FEED_CANDIDATES[s.sourceId] ?? []) {
      let ev; try { ev = await acquire(`${base}${cand.path}`); } catch { continue; }
      const v = validateIndexPayload(cand.type, { httpStatus: ev.httpStatus, body: ev.xml ?? ev.html ?? "", botChallenge: ev.botChallenge });
      if (v.valid) { verifiedEndpoints.push(`${base}${cand.path}`); for (const it of v.items.slice(0, 400)) universe.push({ url: it.url, title: it.title, publishedAt: it.publishedAt, sourceId: s.sourceId }); break; }
    }
  }
  console.log(`  universe: ${universe.length} URLs from ${verifiedEndpoints.length} verified endpoints`);

  // 2) RANK every candidate.
  const ranked: RankedCandidate[] = universe.slice(0, CAPS.candidates).map((it, i) => {
    const f = computeFeatures({ candidateId: `u${i}`, candidateType: "article", sourceId: it.sourceId, sourceAuthority: "document_sourced", sourceType: "project_database", url: it.url, title: it.title, publishedAt: it.publishedAt, now });
    return { ...rankCandidate(f, defaultSourceProfile(it.sourceId)), sourceId: it.sourceId, candidateType: "article" as const };
  });
  const urlById = new Map(universe.slice(0, CAPS.candidates).map((it, i) => [`u${i}`, it.url]));

  // 3) Allocate a bounded budget over ranked candidates.
  const alloc = allocateBudget(ranked, defaultBudgetPolicy(CAPS.bodies, { maxPerSource: Math.ceil(CAPS.bodies * 0.5) }));
  const bandCounts: Record<string, number> = {};
  for (const r of ranked) bandCounts[r.priorityBand] = (bandCounts[r.priorityBand] ?? 0) + 1;

  // 4) Fetch the TOP-ranked bodies (ranked run) and, for comparison, the Phase-6
  //    ORDER bodies (first-N of the universe, unranked).
  const fetcher = async (url: string): Promise<FetchRaw> => { try { const ev = await acquire(url); return { httpStatus: ev.httpStatus, html: ev.html, articleText: ev.articleBody, botChallenge: ev.botChallenge }; } catch { return { httpStatus: 0 }; } };
  const cache = new Map<string, FetchRaw>();
  const cachedFetch = async (url: string): Promise<FetchRaw> => { if (!cache.has(url)) cache.set(url, await fetcher(url)); return cache.get(url)!; };

  const rankedPlan = alloc.fetch.slice(0, 20).map((c) => ({ candidate: c, url: urlById.get(c.candidateId)!, lane: (c.priorityBand === "exploration" ? "exploration" : "exploit") as "exploit" | "exploration" }));
  const phase6Plan = ranked.slice(0, 20).sort((a, b) => Number(a.candidateId.slice(1)) - Number(b.candidateId.slice(1))).map((c) => ({ candidate: c, url: urlById.get(c.candidateId)!, lane: "exploit" as const }));

  // Pre-fetch all bodies once (cached), then run both plans over the cache.
  for (const p of [...rankedPlan, ...phase6Plan]) await cachedFetch(p.url);
  const rankedResult = runRankedFetch(rankedPlan, (u) => cache.get(u) ?? { httpStatus: 0 }, now);
  const phase6Result = runRankedFetch(phase6Plan, (u) => cache.get(u) ?? { httpStatus: 0 }, now);
  const lift = yieldLift(rankedResult, phase6Result);

  const summary = {
    pilot, caps: CAPS, at: now, verifiedEndpoints, universeSize: universe.length,
    bandDistribution: bandCounts,
    allocation: { fetch: alloc.fetch.length, skippedByBudget: alloc.skippedByBudget.length, skippedByBand: alloc.skippedByBand.length, bySource: alloc.bySource, laneCounts: alloc.laneCounts },
    rankedRun: { bodiesFetched: rankedResult.bodiesFetched, relevantBodies: rankedResult.relevantBodies, relationshipCandidates: rankedResult.relationshipCandidates, acceptedEdges: rankedResult.acceptedEdges, edgesPer100: rankedResult.acceptedEdgesPer100Bodies },
    phase6Run: { bodiesFetched: phase6Result.bodiesFetched, relevantBodies: phase6Result.relevantBodies, relationshipCandidates: phase6Result.relationshipCandidates, acceptedEdges: phase6Result.acceptedEdges, edgesPer100: phase6Result.acceptedEdgesPer100Bodies },
    lift,
    topRanked: alloc.fetch.slice(0, 8).map((c) => ({ id: c.candidateId, url: urlById.get(c.candidateId), band: c.priorityBand, score: c.totalScore, reasons: c.reasons })),
  };
  writeFileSync(`${OUT}/pilot7_${pilot}.json`, JSON.stringify(summary, null, 2));
  console.log(`\nranked edges/100=${lift.rankedPer100} vs phase6 edges/100=${lift.baselinePer100} (lift ${lift.liftPer100}); ranked relevant-rate=${lift.rankedRelevantRate} vs ${lift.baselineRelevantRate}`);
  console.log(JSON.stringify(summary, null, 2).slice(0, 1200));
}

async function monitoringPilot(sources: Awaited<ReturnType<typeof listSources>>, acquire: ReturnType<typeof makeLiveAcquire>, now: string): Promise<void> {
  const targets = sources.filter((s) => (s.sourceType === "buyer_website" || s.sourceType === "government_agency") && s.enabled && !s.loginRequired && s.accessMethod !== "blocked").slice(0, 15);
  let rawMaterial = 0, normalizedMaterial = 0, unreachable = 0;
  const results: Array<{ sourceId: string; rawClass: string; normClass: string }> = [];
  for (const s of targets) {
    const url = s.discoveryUrls?.[0] ?? s.baseUrl;
    let a, b;
    try { a = await acquire(url); b = await acquire(url); } catch { unreachable++; continue; }
    const rawA = a.html ?? a.articleBody ?? ""; const rawB = b.html ?? b.articleBody ?? "";
    // Raw (Phase-6-style): any raw-hash difference = material.
    const rawClass = rawA === rawB ? "unchanged" : "material";
    // Normalized (Phase-7): dynamic noise stripped + structured fields.
    const norm = classifyNormalized({ raw: rawA }, { raw: rawB });
    if (rawClass === "material") rawMaterial++;
    if (norm.classification === "material") normalizedMaterial++;
    results.push({ sourceId: s.sourceId, rawClass, normClass: norm.classification });
    console.log(`  ${s.sourceId} → raw=${rawClass} normalized=${norm.classification}`);
  }
  // Inject a real material change (deadline) — must still be caught.
  const injected = classifyNormalized({ raw: "Tender open. Views: 100.", fields: { deadline: "2026-08-01" } }, { raw: "Tender open. Views: 500.", fields: { deadline: "2026-09-01" } });
  const summary = { pilot: "monitoring_normalisation", at: now, sourcesChecked: targets.length, unreachable, rawMaterialCount: rawMaterial, normalizedMaterialCount: normalizedMaterial, falseMaterialReduction: rawMaterial - normalizedMaterial, injectedMaterialStillDetected: injected.classification === "material", results };
  writeFileSync(`${OUT}/pilot7_monitoring_normalisation.json`, JSON.stringify(summary, null, 2));
  console.log(`\nraw material=${rawMaterial} → normalized material=${normalizedMaterial} (false-material reduction ${rawMaterial - normalizedMaterial}); injected still detected=${injected.classification === "material"}`);
}

main().then(async () => { await closeDb().catch(() => undefined); process.exit(0); }).catch(async (e) => { console.error(e); await closeDb().catch(() => undefined); process.exit(1); });
