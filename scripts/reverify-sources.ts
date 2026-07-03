// M2 — live reverification of the Gulf Evidence Map's source URLs (D5: Hermes
// Crawler native is the primary backend; the Firecrawl fallback stays disabled
// by default and is NOT enabled here).
//
//   npm run reverify:gulf                # probes every unique source_url
//
// Output: .data/teams/reverify-gulf-map.json — url → { retrievalTier, fetchedAt,
// httpStatus?, blockSignature?, note }. The gulf-map transformer refuses to run
// without an entry for every URL (no silent retrieval-tier defaults).
//
// Politeness: sequential, 1.5s spacing, one attempt per URL (blocked is a
// first-class result, not something to retry into submission).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { parseCsv } from "../src/contracts/transform/gulfmap";
import type { ReverifyEntry, ReverifyMap } from "../src/contracts/transform/gulfmap";

const CSV_PATH =
  process.env.GULF_MAP_CSV ??
  "/Users/isaiah/tenderready/lib/evidence-maps/gulf-general.source.csv";
const OUT_PATH = process.env.REVERIFY_OUT ?? ".data/teams/reverify-gulf-map.json";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function probe(url: string): Promise<ReverifyEntry> {
  const fetchedAt = new Date().toISOString();
  try {
    const result = await scrapeUrl(url, {});
    const challenged = Boolean(
      (result.metadata as Record<string, unknown> | undefined)?.botChallenge,
    );
    if (result.status === "success" && !challenged) {
      return {
        retrievalTier: result.rendered ? "browser_retrieval" : "headless_fetch",
        fetchedAt,
        httpStatus: result.provenance.httpStatus,
        note: `engine=${result.extractionMethod} size=${result.cleanedText?.length ?? 0}`,
      };
    }
    const reason =
      result.diagnostics?.blockReason ??
      result.error?.code ??
      (challenged ? "bot_challenge" : `status=${result.status}`);
    return {
      retrievalTier: "blocked",
      fetchedAt,
      httpStatus: result.provenance.httpStatus,
      blockSignature: String(reason),
      note: `engine=${result.extractionMethod} rendered=${result.rendered}`,
    };
  } catch (err) {
    return {
      retrievalTier: "blocked",
      fetchedAt,
      blockSignature: `unretrievable:${(err as Error).message.slice(0, 120)}`,
    };
  }
}

async function main(): Promise<void> {
  const rows = parseCsv(readFileSync(CSV_PATH, "utf8"));
  const urls = [...new Set(rows.map((r) => (r.source_url ?? "").trim()).filter(Boolean))];
  console.log(`reverifying ${urls.length} unique source URLs (native, sequential)...`);
  const map: ReverifyMap = {};
  for (const [i, url] of urls.entries()) {
    process.stdout.write(`[${i + 1}/${urls.length}] ${url.slice(0, 90)} ... `);
    const entry = await probe(url);
    map[url] = entry;
    console.log(
      `${entry.retrievalTier}${entry.blockSignature ? ` (${entry.blockSignature})` : ""}`,
    );
    await sleep(1500);
  }
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify(map, null, 2));
  const blocked = Object.values(map).filter((e) => e.retrievalTier === "blocked").length;
  console.log(`\nwrote ${OUT_PATH} — ${urls.length - blocked} retrievable, ${blocked} blocked`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
