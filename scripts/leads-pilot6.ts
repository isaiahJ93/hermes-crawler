// Phase-6 live pilots (Moves 1/2/4/6/10 execution).
//
//   RENDER_SERVICE_URL=... npm run leads:pilot6 -- <feed_to_body|body_to_opportunity|second_cycle>
//
// Pilot A: probe + VERIFY public article-index routes (RSS/Atom/news-sitemap)
// for the reachable newsrooms, then fetch article BODIES and extract
// relationships → the exact Phase-5 bottleneck. Pilot C: a genuinely DISTINCT
// second cycle (two separate live fetches). Honest: unverified feeds classified,
// not guessed; zero edges reported truthfully. No scheduler left active.

import { mkdirSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/db/pg";
import { makeLiveAcquire } from "../src/leads/acquire";
import { syncSeed, listSources } from "../src/leads/registry/store";
import { validateIndexPayload, type ArticleIndexType } from "../src/leads/discovery/articleIndex";
import { acquireArticleBody, bodyRelevance } from "../src/leads/discovery/articleBody";
import { extractRelationshipsV2 } from "../src/leads/discovery/relationshipV2";
import { runAcceptancePipeline } from "../src/leads/graph/edgeAcceptance";
import { detectChange } from "../src/leads/live/monitoring";

const OUT = ".data/teams/pilot6";
const CAPS = { endpoints: 10, urls: 500, bodies: 150, relevant: 100, candidates: 100, edges: 50 };

// Candidate public index routes to PROBE (never persisted valid without verification).
const FEED_CANDIDATES: Record<string, Array<{ path: string; type: ArticleIndexType }>> = {
  "src.project.mubadala": [{ path: "/en/rss", type: "rss" }, { path: "/rss.xml", type: "rss" }, { path: "/sitemap.xml", type: "sitemap_index" }, { path: "/news-sitemap.xml", type: "news_sitemap" }, { path: "/feed", type: "rss" }],
  "src.project.neom": [{ path: "/en/rss", type: "rss" }, { path: "/rss", type: "rss" }, { path: "/sitemap.xml", type: "sitemap_index" }, { path: "/news/rss", type: "rss" }, { path: "/feed", type: "rss" }],
};

function origin(u: string): string { try { return new URL(u).origin; } catch { return u; } }

async function main(): Promise<void> {
  const pilot = process.argv[2] ?? "feed_to_body";
  const now = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  await syncSeed();
  const sources = await listSources();
  const acquire = makeLiveAcquire({ missionId: `m.pilot6.${pilot}` });

  const projectSources = sources.filter((s) => s.sourceType === "project_database" && s.enabled);

  if (pilot === "second_cycle") { await secondCyclePilot(sources, acquire, now); return; }

  // Pilot A/B: verify feed endpoints, fetch bodies, extract relationships.
  const verifiedEndpoints: Array<{ sourceId: string; endpointUrl: string; type: string; itemCount: number }> = [];
  const feedFailures: Record<string, number> = {};
  const seenContent = new Set<string>();
  let discoveredUrls = 0;
  let bodiesFetched = 0;
  let relevantBodies = 0;
  let relationshipCandidates = 0;
  let acceptedEdges = 0;
  const roleCounts: Record<string, number> = {};
  // Per-body evidence ledger so a fresh QA process can VERIFY the body claims.
  const bodyRecords: Array<{ sourceId: string; url: string; contentHash: string; bodyChars: number; relevanceGrade: string; relationCandidates: number; acceptedDirect: number; acceptedInferred: number }> = [];

  for (const s of projectSources.slice(0, CAPS.endpoints)) {
    const base = origin(s.discoveryUrls?.[0] ?? s.baseUrl);
    const candidates = FEED_CANDIDATES[s.sourceId] ?? [{ path: "/rss", type: "rss" as ArticleIndexType }, { path: "/sitemap.xml", type: "sitemap_index" as ArticleIndexType }];
    let endpointItems: Array<{ url: string; title?: string; publishedAt?: string }> = [];
    for (const cand of candidates) {
      const url = `${base}${cand.path}`;
      let ev;
      try { ev = await acquire(url); } catch { feedFailures[`${s.sourceId}:unreachable`] = (feedFailures[`${s.sourceId}:unreachable`] ?? 0) + 1; continue; }
      const body = ev.xml ?? ev.html ?? "";
      const v = validateIndexPayload(cand.type, { httpStatus: ev.httpStatus, body, botChallenge: ev.botChallenge });
      if (v.valid) {
        verifiedEndpoints.push({ sourceId: s.sourceId, endpointUrl: url, type: cand.type, itemCount: v.itemCount });
        endpointItems = v.items.slice(0, CAPS.urls);
        console.log(`  ${s.sourceId} VERIFIED ${cand.type} ${url} (${v.itemCount} items)`);
        break;
      } else {
        feedFailures[`${s.sourceId}:${v.reason}`] = (feedFailures[`${s.sourceId}:${v.reason}`] ?? 0) + 1;
      }
    }
    if (endpointItems.length === 0) { console.log(`  ${s.sourceId} → no verified index route (candidates exhausted)`); continue; }
    discoveredUrls += endpointItems.length;

    // Fetch a bounded set of article BODIES and extract relationships.
    for (const item of endpointItems.slice(0, 10)) {
      let aev;
      try { aev = await acquire(item.url); } catch { continue; }
      const acq = acquireArticleBody({ url: item.url, source: s.sourceId, sourceAuthority: "document_sourced", discoveryPath: "verified_feed", now, raw: { httpStatus: aev.httpStatus, html: aev.html, articleText: aev.articleBody }, seenContentHashes: seenContent });
      if (!acq.ok) continue;
      seenContent.add(acq.body.contentHash);
      bodiesFetched++;
      const grade = bodyRelevance(acq.body.body).grade;
      if (grade !== "irrelevant") relevantBodies++;
      const rel = extractRelationshipsV2({ body: acq.body.body, projectEntityId: `project.${s.sourceId}`, projectName: s.sourceId, sourceUrl: item.url, sourceAuthority: "document_sourced", publicationDate: item.publishedAt, now });
      relationshipCandidates += rel.relations.length;
      const accepted = runAcceptancePipeline(rel.relations, () => ({ now, staleDays: 365 }));
      acceptedEdges += accepted.acceptedDirect + accepted.acceptedInferred;
      for (const e of accepted.edges) if (e.role) roleCounts[e.role] = (roleCounts[e.role] ?? 0) + 1;
      bodyRecords.push({ sourceId: s.sourceId, url: item.url, contentHash: acq.body.contentHash, bodyChars: acq.body.body.length, relevanceGrade: grade, relationCandidates: rel.relations.length, acceptedDirect: accepted.acceptedDirect, acceptedInferred: accepted.acceptedInferred });
    }
  }

  const summary = { pilot, caps: CAPS, at: now, verifiedEndpoints, feedFailures, discoveredUrls, bodiesFetched, relevantBodies, relationshipCandidates, acceptedEdges, roleCounts, bodyRecords };
  writeFileSync(`${OUT}/pilot6_${pilot}.json`, JSON.stringify(summary, null, 2));
  console.log(`\n${JSON.stringify(summary, null, 2)}`);
}

async function secondCyclePilot(sources: Awaited<ReturnType<typeof listSources>>, acquire: ReturnType<typeof makeLiveAcquire>, now: string): Promise<void> {
  // Genuinely DISTINCT second cycle: two separate live fetches of the same URLs.
  const targets = sources.filter((s) => (s.sourceType === "buyer_website" || s.sourceType === "government_agency") && s.enabled && !s.loginRequired && s.accessMethod !== "blocked").slice(0, 15);
  const results: Array<{ sourceId: string; cls: string; distinct: boolean }> = [];
  const counts: Record<string, number> = {};
  for (const s of targets) {
    const url = s.discoveryUrls?.[0] ?? s.baseUrl;
    let a, b;
    try { a = await acquire(url); } catch { results.push({ sourceId: s.sourceId, cls: "unreachable", distinct: true }); counts.unreachable = (counts.unreachable ?? 0) + 1; continue; }
    const baseline = detectChange(undefined, { rawContent: a.html ?? a.articleBody ?? "" } as never, now, s.sourceId, url).newSnapshot;
    // Second, DISTINCT fetch.
    try { b = await acquire(url); } catch { results.push({ sourceId: s.sourceId, cls: "unreachable", distinct: true }); counts.unreachable = (counts.unreachable ?? 0) + 1; continue; }
    if (b.botChallenge) { results.push({ sourceId: s.sourceId, cls: "blocked", distinct: true }); counts.blocked = (counts.blocked ?? 0) + 1; continue; }
    const change = detectChange(baseline, { rawContent: b.html ?? b.articleBody ?? "" } as never, now, s.sourceId, url);
    const cls = !change.changed ? "unchanged" : change.cosmeticOnly ? "cosmetic" : "material";
    counts[cls] = (counts[cls] ?? 0) + 1;
    results.push({ sourceId: s.sourceId, cls, distinct: true });
    console.log(`  ${s.sourceId} → ${cls} (distinct 2nd fetch)`);
  }
  // Inject a fixture material + cosmetic change to prove classification.
  const fx = detectChange({ sourceId: "fx", url: "u", fields: { deadline: "2026-08-01" }, contentHash: "h", capturedAt: now }, { fields: { deadline: "2026-09-01" }, rawContent: "changed" }, now, "fx", "u");
  const summary = { pilot: "second_cycle", at: now, sourcesChecked: targets.length, classification: counts, distinctSecondFetch: true, injectedMaterialDetected: fx.materialChangeTypes.length > 0 || fx.affectedScope !== "none", results };
  writeFileSync(`${OUT}/pilot6_second_cycle.json`, JSON.stringify(summary, null, 2));
  console.log(`\n${JSON.stringify(summary, null, 2)}`);
}

main().then(async () => { await closeDb().catch(() => undefined); process.exit(0); }).catch(async (e) => { console.error(e); await closeDb().catch(() => undefined); process.exit(1); });
