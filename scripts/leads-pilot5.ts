// Phase-5 live pilots (Moves 1/2/7 deep execution).
//
//   RENDER_SERVICE_URL=... npm run leads:pilot5 -- <article_chain|ecosystem_deep|monitoring_conversion>
//
// Deepens the Phase-4 landing-page acquisition: newsroom LANDING → discover
// article URLs → fetch RELEVANT articles → extract project/award/appointment
// relationships → graph edges → opportunity-linkage. Bounded caps as ceilings.
// Honest: blocked sources classified, not skipped; zero edges is reported
// truthfully. No outreach; no scheduler left active.

import { mkdirSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/db/pg";
import { makeLiveAcquire } from "../src/leads/acquire";
import { syncSeed, listSources } from "../src/leads/registry/store";
import { discoverArticles } from "../src/leads/discovery/articleDiscovery";
import { extractRelationships } from "../src/leads/discovery/relationshipExtraction";
import { defaultTraversalProfile, pathAllowed, mineDocumentLinks, classifyAttachment } from "../src/leads/discovery/traversalProfiles";

const OUT = ".data/teams/pilot5";
const CAPS = { sources: 10, articleUrls: 250, fetchedArticles: 100, edges: 50, oppLinked: 20 };

async function main(): Promise<void> {
  const pilot = process.argv[2] ?? "article_chain";
  const now = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  await syncSeed();
  const sources = await listSources();
  const acquire = makeLiveAcquire({ missionId: `m.pilot5.${pilot}` });

  // Pilot A = project newsrooms; Pilot B/C = reachable buyer/government sources
  // (Phase-4 proved 15/17 acquirable; more static-friendly than SPA newsrooms).
  const projectSources = (pilot === "ecosystem_deep" || pilot === "monitoring_conversion"
    ? sources.filter((s) => (s.sourceType === "buyer_website" || s.sourceType === "government_agency") && s.enabled && !s.loginRequired && s.accessMethod !== "blocked")
    : sources.filter((s) => s.sourceType === "project_database" && s.enabled)
  ).slice(0, CAPS.sources);

  const perSource: Array<{ sourceId: string; landing: string; discovered: number; relevant: number; fetched: number; edges: number; blocked: boolean }> = [];
  let totalArticleUrls = 0;
  let totalRelevant = 0;
  let totalFetched = 0;
  let totalEdges = 0;
  const roleCounts: Record<string, number> = {};

  for (const s of projectSources) {
    const landing = s.discoveryUrls?.[0] ?? s.baseUrl;
    const profile = defaultTraversalProfile(s.sourceId, [landing]);
    let ev;
    try { ev = await acquire(landing); } catch { perSource.push({ sourceId: s.sourceId, landing, discovered: 0, relevant: 0, fetched: 0, edges: 0, blocked: true }); continue; }
    if (ev.botChallenge || !ev.html || (ev.httpStatus ?? 0) >= 400) {
      perSource.push({ sourceId: s.sourceId, landing, discovered: 0, relevant: 0, fetched: 0, edges: 0, blocked: true });
      console.log(`  ${s.sourceId} → blocked`);
      continue;
    }
    // Mine linked documents (attachment graph) — key for buyer/gov ecosystems.
    const docLinks = mineDocumentLinks(ev.html, landing);
    for (const dl of docLinks.slice(0, 20)) { const k = classifyAttachment(dl).kind; roleCounts[`doc:${k}`] = (roleCounts[`doc:${k}`] ?? 0) + 1; }
    // Discover article URLs from the landing page.
    const disc = discoverArticles(ev.html, landing, { companyControlled: true, maxArticles: CAPS.articleUrls, now });
    const relevant = disc.relevant.filter((a) => pathAllowed(profile, a.url).allowed).slice(0, CAPS.fetchedArticles);
    totalArticleUrls += disc.candidates.length;
    totalRelevant += relevant.length;

    // Fetch a bounded set of relevant articles and extract relationships.
    let srcEdges = 0;
    let fetched = 0;
    for (const art of relevant.slice(0, 10)) { // bounded per-source article fetch
      let aev;
      try { aev = await acquire(art.url); } catch { continue; }
      fetched++;
      const text = aev.articleBody ?? aev.html ?? "";
      if (!text) continue;
      const rel = extractRelationships({ text, projectEntityId: `project.${s.sourceId}`, projectName: s.sourceId, sourceUrl: art.url, sourceAuthority: "document_sourced", publicationDate: art.publishedAt, now });
      for (const e of rel.edges) { roleCounts[e.role] = (roleCounts[e.role] ?? 0) + 1; srcEdges++; }
    }
    totalFetched += fetched;
    totalEdges += srcEdges;
    perSource.push({ sourceId: s.sourceId, landing, discovered: disc.candidates.length, relevant: relevant.length, fetched, edges: srcEdges, blocked: false });
    console.log(`  ${s.sourceId} → discovered=${disc.candidates.length} relevant=${relevant.length} fetched=${fetched} edges=${srcEdges}`);
  }

  const summary = {
    pilot, caps: CAPS, at: now,
    sourcesAttempted: projectSources.length,
    blocked: perSource.filter((p) => p.blocked).length,
    articleUrlsDiscovered: totalArticleUrls,
    relevantArticles: totalRelevant,
    relevantArticleRate: totalArticleUrls ? Number((totalRelevant / totalArticleUrls).toFixed(3)) : 0,
    articlesFetched: totalFetched,
    relationshipEdges: totalEdges,
    roleCounts,
    perSource,
  };
  writeFileSync(`${OUT}/pilot5_${pilot}.json`, JSON.stringify(summary, null, 2));
  console.log(`\n${JSON.stringify(summary, null, 2)}`);
}

main().then(async () => { await closeDb().catch(() => undefined); process.exit(0); }).catch(async (e) => { console.error(e); await closeDb().catch(() => undefined); process.exit(1); });
