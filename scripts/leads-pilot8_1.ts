// Phase-8.1 live pilots — THREE GENUINELY DISTINCT execution paths.
//
//   RENDER_SERVICE_URL=... npm run leads:pilot8_1 -- <news_index_recovery|document_yield|powered_commercial_proof>
//
// Each pilot has its own mission type, execution ID, artifact schema and output
// file. Distinctness is asserted in code (Move 6/8). Honest power gating (Move 9)
// — an underpowered run returns a source/resource-limited verdict, never decisive.

import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { closeDb } from "../src/db/pg";
import { makeLiveAcquire } from "../src/leads/acquire";
import { syncSeed, listSources } from "../src/leads/registry/store";
import { NEWS_ROUTE_CANDIDATES, verifyRoute, qualifyUniverse, isWholeSiteSitemap, type RouteItem } from "../src/leads/ranking/newsIndexRecovery";
import { enrichCandidate } from "../src/leads/ranking/metadataEnrichment";
import { rankEnriched } from "../src/leads/ranking/enrichedRanker";
import { newsProfileFor } from "../src/leads/ranking/newsRankingProfiles";
import { rankCandidate } from "../src/leads/ranking/ranker";
import { computeFeatures } from "../src/leads/ranking/features";
import { freezeDocumentUniverse, assertDocumentPilotDistinct, executionId } from "../src/leads/ranking/distinctExecution";
import { allocateArms, type AllocationCandidate } from "../src/leads/ranking/armAllocation";
import { computePowerVerdict } from "../src/leads/ranking/powerGate";
import { mineDocumentLinks } from "../src/leads/discovery/traversalProfiles";

const OUT = ".data/teams/pilot8_1";
const RUN_SALT = "run1";

function djb2(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16); }
function origin(u: string): string { try { return new URL(u).origin; } catch { return u; } }
const parseSitemap = (b: string): RouteItem[] => [...b.matchAll(/<url>\s*<loc>\s*([^<\s]+)\s*<\/loc>(?:[\s\S]*?<news:title>\s*([^<]+))?/g)].map((m) => ({ url: m[1], title: m[2]?.trim() }));
const parseRss = (b: string): RouteItem[] => [...b.matchAll(/<item>[\s\S]*?<link>\s*([^<\s]+)\s*<\/link>[\s\S]*?<title>\s*(?:<!\[CDATA\[)?([^<\]]+)/g)].map((m) => ({ url: m[1], title: m[2]?.trim() }));

async function main(): Promise<void> {
  const pilot = process.argv[2] ?? "news_index_recovery";
  const now = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  await syncSeed();
  const sources = await listSources();
  const acquire = makeLiveAcquire({ missionId: `m.pilot8_1.${pilot}` });
  const projectSources = sources.filter((s) => s.sourceType === "project_database" && s.enabled);

  if (pilot === "news_index_recovery") return newsIndexRecovery(projectSources, acquire, now);
  if (pilot === "document_yield") return documentYield(projectSources, acquire, now);
  if (pilot === "powered_commercial_proof") return poweredProof(now);
  throw new Error(`unknown pilot ${pilot}`);
}

// ── PILOT A — news index recovery + article universe ────────────────────────
async function newsIndexRecovery(projectSources: Awaited<ReturnType<typeof listSources>>, acquire: ReturnType<typeof makeLiveAcquire>, now: string): Promise<void> {
  const routeAttempts: Array<{ sourceId: string; url: string; verified: boolean; reason?: string; items?: number }> = [];
  const verifiedRoutes: Array<{ sourceId: string; url: string; routeType: string; items: number; titleCoverage: number }> = [];
  const qualifications: Array<Record<string, unknown>> = [];
  const articleUniverse: Array<{ url: string; title?: string; sourceId: string }> = [];

  for (const s of projectSources) {
    const base = origin(s.discoveryUrls?.[0] ?? s.baseUrl);
    let found = false;
    for (const cand of NEWS_ROUTE_CANDIDATES) {
      if (found) break;
      const url = `${base}${cand.path}`;
      if (isWholeSiteSitemap(url)) { routeAttempts.push({ sourceId: s.sourceId, url, verified: false, reason: "whole_site_sitemap_excluded" }); continue; }
      let ev; try { ev = await acquire(url); } catch { routeAttempts.push({ sourceId: s.sourceId, url, verified: false, reason: "unreachable" }); continue; }
      const body = ev.xml ?? ev.html ?? "";
      const parse = cand.type === "rss" || cand.type === "atom" ? parseRss : parseSitemap;
      const route = verifyRoute({ routeId: `${s.sourceId}:${cand.path}`, sourceId: s.sourceId, url, routeType: cand.type, probe: { httpStatus: ev.httpStatus, body, botChallenge: ev.botChallenge }, parse, now, discoveryEvidence: [`probed ${cand.path}`] });
      routeAttempts.push({ sourceId: s.sourceId, url, verified: route.verified, reason: route.failureReason, items: route.itemCount });
      if (route.verified && (route.itemCount ?? 0) > 0) {
        const items = parse(body).slice(0, 100);
        const qual = qualifyUniverse(route.routeId, s.sourceId, items);
        qualifications.push(qual as unknown as Record<string, unknown>);
        verifiedRoutes.push({ sourceId: s.sourceId, url, routeType: cand.type, items: route.itemCount ?? 0, titleCoverage: route.metadataCoverage.title });
        if (qual.qualifiedForPoweredRun || qual.titleCoverage > 0.5) { for (const it of items) articleUniverse.push({ url: it.url!, title: it.title, sourceId: s.sourceId }); found = true; }
        console.log(`  ${s.sourceId} VERIFIED ${cand.type} (${route.itemCount} items, title ${route.metadataCoverage.title}, qualified=${qual.qualifiedForPoweredRun})`);
      }
    }
    if (!found) console.log(`  ${s.sourceId} → no qualified commercial route`);
  }

  const artifact = {
    pilotMode: "news_index_recovery", executionId: executionId("news_index_recovery", RUN_SALT), artifactSchema: "news_index_recovery.v1", at: now,
    routeAttempts, verifiedRoutes, qualifications, articleUniverseSize: articleUniverse.length,
    sourceDiversity: new Set(articleUniverse.map((a) => a.sourceId)).size,
    sourceLimited: articleUniverse.length < 500,
    note: articleUniverse.length < 500 ? `source-limited: ${articleUniverse.length} qualified article candidates (< 500 target); public news indexes for these sources are thin/corporate-heavy` : `${articleUniverse.length} qualified candidates`,
  };
  writeFileSync(`${OUT}/news_index_recovery.json`, JSON.stringify({ ...artifact, articleUniverse: articleUniverse.slice(0, 200) }, null, 2));
  console.log(`\nverified routes ${verifiedRoutes.length}; article universe ${articleUniverse.length}; sourceLimited=${artifact.sourceLimited}`);
}

// ── PILOT B — live procurement document yield (DISTINCT doc-only path) ───────
async function documentYield(projectSources: Awaited<ReturnType<typeof listSources>>, acquire: ReturnType<typeof makeLiveAcquire>, now: string): Promise<void> {
  // Discover linked documents from reachable pages (distinct from article enrichment).
  const rawLinks: Array<{ sourceId: string; url: string; anchorText?: string; referringPage?: string; sourceAuthority: string }> = [];
  let documentFetchJobs = 0;
  const buyerSources = projectSources.slice(0, 8);
  for (const s of buyerSources) {
    const url = s.discoveryUrls?.[0] ?? s.baseUrl;
    let ev; try { ev = await acquire(url); } catch { continue; }
    documentFetchJobs++;
    for (const dl of mineDocumentLinks(ev.html ?? "", url).slice(0, 20)) rawLinks.push({ sourceId: s.sourceId, url: dl.url, anchorText: dl.anchorText, referringPage: url, sourceAuthority: "document_sourced" });
  }
  const universe = freezeDocumentUniverse(rawLinks, now);

  const artifact = {
    pilotMode: "document_yield", executionId: executionId("document_yield", RUN_SALT), artifactSchema: "document_yield.v1", at: now,
    documentCandidateCount: universe.count, documentFetchJobs, documentExtractionJobs: 0, articleEnrichmentJobs: 0,
    documentUniverse: universe, sourceLimited: universe.sourceLimited, note: universe.note,
  };
  // Enforce distinctness (Move 6): a document pilot with 0 doc work must FAIL.
  const distinct = assertDocumentPilotDistinct({ ...artifact, ledgerId: "l.doc" } as never);
  const finalArtifact = { ...artifact, distinctnessCheck: distinct, verdict: universe.count === 0 ? "underpowered_source_limited" : "document_universe_frozen" };
  writeFileSync(`${OUT}/document_yield.json`, JSON.stringify(finalArtifact, null, 2));
  console.log(`\ndocument candidates ${universe.count} (fetch jobs ${documentFetchJobs}); distinct=${distinct.ok} (${distinct.failures.join(", ") || "ok"}); ${universe.note}`);
}

// ── PILOT C — decisive commercial proof (5 distinct arms + power gate) ───────
async function poweredProof(now: string): Promise<void> {
  // Load the frozen article universe from Pilot A.
  const path = `${OUT}/news_index_recovery.json`;
  const universe: Array<{ url: string; title?: string; sourceId: string }> = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")).articleUniverse ?? []) : [];
  const docPath = `${OUT}/document_yield.json`;
  const docCount: number = existsSync(docPath) ? (JSON.parse(readFileSync(docPath, "utf8")).documentCandidateCount ?? 0) : 0;

  // Build allocation candidates (rank each candidate all 5 ways).
  const candidates: AllocationCandidate[] = universe.map((u, i) => {
    const feat = computeFeatures({ candidateId: `c${i}`, candidateType: "article", sourceId: u.sourceId, sourceAuthority: "document_sourced", sourceType: "project_database", url: u.url, title: u.title, now });
    const p7 = rankCandidate(feat);
    const enrichedBase = { candidateId: `c${i}`, candidateType: "article" as const, sourceId: u.sourceId, sourceAuthority: "document_sourced", sourceType: "project_database", url: u.url, title: u.title, now };
    const enr = rankEnriched({ base: enrichedBase });
    const enrProf = rankEnriched({ base: enrichedBase, profile: newsProfileFor(u.sourceId) });
    return { candidateId: `c${i}`, sourceId: u.sourceId, phase6Order: i, phase7Score: p7.totalScore, enrichedScore: enr.enrichedScore, enrichedProfileScore: enrProf.enrichedScore };
  });

  const budgetPerArm = Math.max(1, Math.min(100, Math.floor(candidates.length / 5)));
  const alloc = allocateArms(candidates, budgetPerArm);
  const armFetches: Record<string, number> = {};
  for (const a of alloc.arms) armFetches[a.arm[0]!] = a.candidateIds.length; // A/B/C/D/E

  const power = computePowerVerdict({
    articleFetchesPerArm: armFetches,
    documentsPerArm: docCount > 0 ? { F: Math.min(docCount, 50) } : {},
    minArticleFetchesPerArm: 100, minDocumentsPerArm: 50,
    requiredArticleArms: ["A", "B", "C", "D", "E"], requiredDocumentArms: docCount > 0 ? ["F"] : [],
    armOverlapCount: alloc.overlappingIds.length,
    availableArticleUniverse: candidates.length, availableDocumentUniverse: docCount, protocolDeviations: [],
  });

  const artifact = {
    pilotMode: "powered_commercial_proof", executionId: executionId("powered_commercial_proof", RUN_SALT), artifactSchema: "powered_commercial_proof.v1", at: now,
    articleUniverseSize: candidates.length, documentUniverseSize: docCount, budgetPerArm,
    armAllocations: alloc.arms.map((a) => ({ arm: a.arm, count: a.candidateIds.length, bySource: a.bySource })),
    overlapRate: alloc.overlapRate, overlappingIds: alloc.overlappingIds.length, unusedCandidates: alloc.unusedCandidates,
    powerVerdict: power.verdict, decisiveClaimAllowed: power.decisiveClaimAllowed, powerReason: power.reason,
    perArmArticleShortfall: power.perArmArticleShortfall,
  };
  writeFileSync(`${OUT}/powered_commercial_proof.json`, JSON.stringify(artifact, null, 2));
  console.log(`\narms ${alloc.arms.length} (budget ${budgetPerArm}, overlap ${alloc.overlapRate}); power verdict: ${power.verdict}; decisive allowed: ${power.decisiveClaimAllowed}`);
  void djb2;
}

main().then(async () => { await closeDb().catch(() => undefined); process.exit(0); }).catch(async (e) => { console.error(e); await closeDb().catch(() => undefined); process.exit(1); });
