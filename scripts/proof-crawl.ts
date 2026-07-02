/**
 * Phase-2 proof: map + crawl a real domain (sitemap/link discovery, robots,
 * per-domain rate limiting) and demonstrate change detection across two crawls.
 * Usage: `npm run render &` then `npx tsx scripts/proof-crawl.ts [seedUrl]`.
 */
import { mapDomain } from "../src/discovery/map";
import { crawlDomain } from "../src/crawl/crawl";
import { getChanges } from "../src/changes/detect";
import { logger } from "../src/logger";

const seed = process.argv[2] ?? "https://books.toscrape.com/";
const quiet = logger.child({ proofCrawl: true });

function tally(pages: { changeStatus?: string }[]): Record<string, number> {
  const t: Record<string, number> = {};
  for (const p of pages) t[p.changeStatus ?? "untracked"] = (t[p.changeStatus ?? "untracked"] ?? 0) + 1;
  return t;
}

async function main() {
  console.log(`\n=== MAP ${seed} ===`);
  const map = await mapDomain(seed, { limit: 30 }, quiet);
  console.log("counts:", map.counts, "robotsSitemaps:", map.robotsSitemaps.length, "limitHit:", map.limitHit);
  console.log("sample:", map.urls.slice(0, 6));

  console.log(`\n=== CRAWL #1 ${seed} (limit 8, depth 2) ===`);
  const c1 = await crawlDomain(seed, { limit: 8, maxDepth: 2, minIntervalMs: 300 }, quiet);
  console.log("stats:", c1.stats);
  for (const p of c1.pages) {
    console.log(
      `  ${p.status.padEnd(8)} ${p.extractionMethod.padEnd(10)} rend=${p.rendered ? "y" : "n"} change=${p.changeStatus ?? "-"} ${p.sourceUrl}`,
    );
  }

  console.log(`\n=== CRAWL #2 (same seed — expect 'same' now that content is recorded) ===`);
  const c2 = await crawlDomain(seed, { limit: 8, maxDepth: 2, minIntervalMs: 300 }, quiet);
  console.log("change tally #1:", tally(c1.pages));
  console.log("change tally #2:", tally(c2.pages));

  const sampleUrl = c1.pages[0]?.sourceUrl;
  if (sampleUrl) {
    const rec = await getChanges(sampleUrl);
    console.log(`\nchange record for ${sampleUrl}:`, {
      contentHash: rec?.contentHash?.slice(0, 20),
      firstSeenAt: rec?.firstSeenAt,
      lastChangedAt: rec?.lastChangedAt,
      historyLen: rec?.history.length,
    });
  }
  process.exit(0);
}

void main();
