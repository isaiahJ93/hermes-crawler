/**
 * Run a Hermes source adapter and emit normalized opportunity JSON.
 *
 *   npm run render &                                  # PublicTenders needs render
 *   RENDER_SERVICE_URL=http://127.0.0.1:3000 npm run adapter -- bahrain_tenderboard
 *
 * ADAPTER_MAX_PAGES caps pagination (prove-first; default 3).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { getAdapter, ADAPTERS } from "../src/adapters";

async function main() {
  const name = process.argv[2] ?? "bahrain_tenderboard";
  const maxPages = Number(process.env.ADAPTER_MAX_PAGES ?? 3);
  const adapter = getAdapter(name);
  if (!adapter) {
    console.error(`unknown adapter '${name}'. known: ${Object.keys(ADAPTERS).join(", ")}`);
    process.exit(2);
  }

  const result = await adapter.collect({ maxPages });
  const { stats, records } = result;

  console.log(`\n=== ${result.source} v${adapter.version} (${adapter.country}) ===`);
  console.log(`pagesFetched=${stats.pagesFetched} records=${stats.recordCount} byType=${JSON.stringify(stats.byType)} modes=${JSON.stringify(stats.extractionModes)}`);
  const conf = records.map(r => r.confidence);
  const avg = conf.length ? conf.reduce((a, b) => a + b, 0) / conf.length : 0;
  console.log(`confidence: avg=${avg.toFixed(2)} min=${conf.length ? Math.min(...conf) : 0} max=${conf.length ? Math.max(...conf) : 0}`);
  const a = result.access;
  console.log(`access: wall=${a.wallClass} paths=${JSON.stringify(a.paths)} proxyNeeded=${a.proxyNeeded} botChallenge=${a.botChallenge} firecrawlDependent=${a.firecrawlDependent} officialChannel=${a.officialChannel.available}`);
  const pg = result.pagination;
  console.log(`pagination: mechanism=${pg.mechanism} fetched=${pg.pagesFetched}/${pg.totalPagesKnown ?? "?"} moreAvailable=${pg.moreAvailable} truncatedByCap=${pg.truncatedByCap} stop=${pg.stopReason}`);
  if (stats.warnings.length) console.log(`warnings:\n  - ${stats.warnings.join("\n  - ")}`);

  const tender = records.find(r => r.recordType === "tender");
  const award = records.find(r => r.recordType === "award");
  if (tender) console.log(`\nsample TENDER record:\n${JSON.stringify(tender, null, 1)}`);
  if (award) console.log(`\nsample AWARD record:\n${JSON.stringify(award, null, 1)}`);

  const dir = "./.data/adapters";
  mkdirSync(dir, { recursive: true });
  const path = `${dir}/${result.source}.json`;
  writeFileSync(path, JSON.stringify(result, null, 2));
  console.log(`\nfull normalized JSON (${records.length} records) → ${path}`);
}

void main();
