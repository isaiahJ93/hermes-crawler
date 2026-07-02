/**
 * Benchmark runner for the two-legs standard. Scrapes the corpus through our
 * pipeline, records extraction-quality signals, writes per-target JSON, and
 * surfaces rows that miss soft expectations as failure-mode candidates.
 *
 * Head-to-head vs Firecrawl is REAL-HOST verification (needs a Firecrawl
 * endpoint); see docs/REAL_HOST_VERIFICATION.md. Usage:
 *   npm run render &   # so JS-shell targets can escalate
 *   npx tsx scripts/bench.ts [hermes|broad]
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadCorpus, type BenchTarget } from "../bench/corpus";
import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { renderAvailable } from "../src/config";
import { logger } from "../src/logger";
import type { ScrapeResult } from "../src/types";

const quiet = logger.child({ bench: true });
const legFilter = process.argv[2];

function hasMarkdownTable(md: string | undefined): boolean {
  if (!md) return false;
  return /\n\s*\|.*\|.*\n\s*\|?\s*[-:]+\s*\|/.test(md) || /\|.*\|.*\|/.test(md);
}

function review(t: BenchTarget, r: ScrapeResult): string[] {
  const reasons: string[] = [];
  const e = t.expect ?? {};
  const textLen = r.cleanedText?.length ?? 0;
  if (e.minText && textLen < e.minText) reasons.push(`text ${textLen}<${e.minText}`);
  if (e.method && r.extractionMethod !== e.method) reasons.push(`method ${r.extractionMethod}!=${e.method}`);
  if (e.rendered !== undefined && r.rendered !== e.rendered) reasons.push(`rendered ${r.rendered}!=${e.rendered}`);
  if (e.documentStatus && r.documentStatus !== e.documentStatus) reasons.push(`doc ${r.documentStatus}!=${e.documentStatus}`);
  if (e.wantTable && !hasMarkdownTable(r.cleanedMarkdown)) reasons.push("no table in markdown");
  if (r.status === "failed") reasons.push(`FAILED:${r.error?.code}`);
  return reasons;
}

function pad(s: string, n: number): string {
  return (s + " ".repeat(n)).slice(0, n);
}

async function main() {
  if (!renderAvailable()) console.warn("RENDER_SERVICE_URL not set — JS-shell targets cannot escalate.");
  const legArg = legFilter === "hermes" || legFilter === "broad" ? legFilter : undefined;
  const { targets, hermesHeld } = loadCorpus(legArg);
  if (hermesHeld && legArg !== "broad") {
    console.warn("USE-CASE (hermes) leg HELD — supply bench/hermes-corpus.json for the real use-case run.");
  }
  const outDir = path.resolve("bench/results");
  await mkdir(outDir, { recursive: true });

  console.log(
    "\n" + pad("ID", 20) + pad("LEG", 7) + pad("STATUS", 9) + pad("METHOD", 9) +
    pad("REND", 6) + pad("PXY", 6) + pad("BYTES", 10) + pad("TXT", 8) + pad("TBL", 5) + "REVIEW",
  );
  console.log("-".repeat(120));

  const reviews: { id: string; kind: string; reasons: string[] }[] = [];
  const done: ScrapeResult[] = [];
  for (const t of targets) {
    let r: ScrapeResult;
    try {
      r = await scrapeUrl(t.url, {}, quiet);
    } catch (e) {
      console.log(pad(t.id, 20) + pad(t.leg, 7) + "THREW " + (e instanceof Error ? e.message : String(e)));
      reviews.push({ id: t.id, kind: t.kind, reasons: ["threw"] });
      continue;
    }
    done.push(r);
    await writeFile(path.join(outDir, `${t.id}.json`), JSON.stringify({ target: t, result: r }, null, 2));
    const reasons = review(t, r);
    if (reasons.length) reviews.push({ id: t.id, kind: t.kind, reasons });
    console.log(
      pad(t.id, 20) + pad(t.leg, 7) + pad(r.status, 9) + pad(r.extractionMethod, 9) +
      pad(r.rendered ? "yes" : "no", 6) + pad(r.diagnostics?.proxyMode ?? "-", 6) +
      pad(String(r.diagnostics?.bytesTransferred ?? 0), 10) +
      pad(String(r.cleanedText?.length ?? 0), 8) +
      pad(hasMarkdownTable(r.cleanedMarkdown) ? "y" : "n", 5) + (reasons.join("; ") || "ok"),
    );
  }

  const n = done.length || 1;
  const renderPct = Math.round((done.filter(r => r.diagnostics?.renderMode !== "none").length / n) * 1000) / 10;
  const proxyPct = Math.round((done.filter(r => r.diagnostics && r.diagnostics.proxyMode !== "none").length / n) * 1000) / 10;
  console.log(`\n${targets.length} targets · ${reviews.length} flagged for review (failure-mode candidates):`);
  for (const rv of reviews) console.log(`  - ${rv.id} (${rv.kind}): ${rv.reasons.join("; ")}`);
  console.log(`\nescalation rates: render ${renderPct}%   proxy ${proxyPct}%   (× volume × recrawl-interval = the bill)`);
  console.log("Per-target results in bench/results/*.json. Add persistent losses to bench/corpus.ts.\n");
  process.exit(0);
}

void main();
