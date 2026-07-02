/**
 * Corpus health-check CLI (Phase 4A). Probes the v1.1.0 candidate corpus live and
 * writes a health report so dead/soft-404/challenge URLs can be curated before the
 * version is frozen.
 *
 *   npm run corpus:health
 *
 * Never mutates the corpus. Writes bench/results/corpus-health-<ts>/.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CORPUS_V1_1_CANDIDATES, candidateStats } from "../bench/h2h/corpus-v1_1";
import { validateCorpus, summarizeHealth } from "../bench/h2h/corpus-health";

async function main() {
  const stats = candidateStats();
  console.log(`\n=== Corpus v1.1.0 candidate health check ===`);
  console.log(`candidates: ${stats.total} · categories: ${JSON.stringify(stats.byCategory)}`);
  const randomPct = Math.round(((stats.byCategory.random ?? 0) / stats.total) * 1000) / 10;
  console.log(`random-web share: ${randomPct}% (target ≥70%)`);
  console.log(`buckets: ${Object.keys(stats.byBucket).length}/25`);
  console.log(`probing (concurrency 12) …\n`);

  const started = new Date().toISOString();
  const probes = await validateCorpus(CORPUS_V1_1_CANDIDATES, 12, { now: started });
  const summary = summarizeHealth(probes);

  console.log(`healthy=${summary.healthy} wall_expected=${summary.wallExpected} unhealthy=${summary.unhealthy}`);
  console.log(`byVerdict: ${JSON.stringify(summary.byVerdict)}`);
  console.log(`\n--- UNHEALTHY (curate/replace before freezing) ---`);
  for (const u of summary.unhealthyList) console.log(`  [${u.verdict}] ${u.httpStatus} ${u.bucket} ${u.id} — ${u.url}${u.note ? ` (${u.note})` : ""}`);

  console.log(`\n--- healthy count by bucket ---`);
  for (const b of Object.keys(stats.byBucket).sort()) {
    console.log(`  ${b}: ${summary.byBucketHealthy[b] ?? 0}/${stats.byBucket[b]} healthy`);
  }

  const dir = path.resolve("bench/results", `corpus-health-${started.replace(/[:.]/g, "-")}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "health-probes.json"), JSON.stringify(probes, null, 2));
  writeFileSync(path.join(dir, "health-summary.json"), JSON.stringify({ started, stats, summary }, null, 2));
  console.log(`\nreports → ${dir}`);
  const healthyTotal = summary.healthy + summary.wallExpected;
  console.log(`\nUSABLE (healthy + wall_expected): ${healthyTotal} — target ≥200`);
}

void main().catch(e => { console.error("corpus:health failed:", e instanceof Error ? e.message : String(e)); process.exit(1); });
