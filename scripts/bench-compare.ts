/**
 * THE number: Hermes Crawler vs CLOUD Firecrawl over the corpus. Same URLs, same
 * usable-content criterion, same quality/table signals; plus cost/page. Emits one
 * comparison table + the two-leg summary.
 *
 * REAL-HOST ONLY (needs a Firecrawl endpoint + key; render service up for our arm).
 *   npm run render &
 *   FIRECRAWL_API_KEY=fc-... FIRECRAWL_USD_PER_CREDIT=0.00083 \
 *   HERMES_COST_PER_PAGE_USD=0.0004 RENDER_SERVICE_URL=http://127.0.0.1:3000 \
 *   npx tsx scripts/bench-compare.ts [hermes|broad]
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadCorpus, type BenchTarget } from "../bench/corpus";
import { sampleOurs } from "../bench/ours";
import { sampleFirecrawl, assertFirecrawlEnv } from "../bench/firecrawl";
import { usableContent, qualitySignal, tableFidelity, tokenEstimate } from "../bench/metrics";

const leg = process.argv[2] as "hermes" | "broad" | undefined;
const oursCost = process.env.HERMES_COST_PER_PAGE_USD ? Number(process.env.HERMES_COST_PER_PAGE_USD) : undefined;
const usdPerCredit = process.env.FIRECRAWL_USD_PER_CREDIT ? Number(process.env.FIRECRAWL_USD_PER_CREDIT) : undefined;

const pad = (s: string, n: number) => (s + " ".repeat(n)).slice(0, n);
const money = (v: number | undefined) => (v === undefined ? "n/a" : `$${v.toFixed(5)}`);

async function one(t: BenchTarget) {
  const [ours, fc] = await Promise.all([sampleOurs(t.url), sampleFirecrawl(t.url)]);
  const ou = usableContent(ours);
  const fu = usableContent(fc);
  const oq = qualitySignal(ours);
  const fq = qualitySignal(fc);
  const ot = tableFidelity(ours);
  const ft = tableFidelity(fc);
  const fcCost = fc.creditsUsed !== undefined && usdPerCredit !== undefined ? fc.creditsUsed * usdPerCredit : undefined;
  const oTok = tokenEstimate(ours.markdown);
  const fTok = tokenEstimate(fc.markdown);
  const winner = oq.score === fq.score ? "tie" : oq.score > fq.score ? "ours" : "firecrawl";
  return { t, ours, fc, ou, fu, oq, fq, ot, ft, oTok, fTok, oursCost, fcCost, winner };
}

async function main() {
  assertFirecrawlEnv(); // loud failure if no key — this is the paid comparison

  const { targets, hermesHeld } = loadCorpus(leg);
  if ((!leg || leg === "hermes") && hermesHeld) {
    console.error(
      "\n⚠️  USE-CASE LEG HELD: bench/hermes-corpus.json is missing. The use-case number is NOT\n" +
        "   decision-grade until the operator seed list (real supplier/EPC/procurement/tender/\n" +
        "   directory/PDF domains) is supplied. See bench/hermes-corpus.example.json.\n",
    );
    if (leg === "hermes") process.exit(3);
  }
  if (targets.length === 0) {
    console.error("No targets to run.");
    process.exit(3);
  }

  console.log(
    "\n" + pad("ID", 20) + pad("LEG", 7) + pad("USABLE o/f", 12) + pad("QUALITY o/f", 15) +
    pad("TBLrows o/f", 12) + pad("TOKENS o/f", 16) + pad("COST o/f", 20) + "WIN",
  );
  console.log("-".repeat(130));

  const results = [];
  for (const t of targets) {
    const r = await one(t);
    results.push(r);
    console.log(
      pad(r.t.id, 20) + pad(r.t.leg, 7) +
      pad(`${r.ou.usable ? "Y" : "n"}/${r.fu.usable ? "Y" : "n"}`, 12) +
      pad(`${r.oq.score}/${r.fq.score}`, 15) +
      pad(`${r.ot.rows}/${r.ft.rows}`, 12) +
      pad(`${r.oTok}/${r.fTok}`, 16) +
      pad(`${money(r.oursCost)}/${money(r.fcCost)}`, 20) + r.winner,
    );
  }

  // ── two-leg summary ──
  for (const lg of ["hermes", "broad"] as const) {
    const rows = results.filter(r => r.t.leg === lg);
    if (rows.length === 0) continue;
    const oUsable = rows.filter(r => r.ou.usable).length;
    const fUsable = rows.filter(r => r.fu.usable).length;
    const oQ = Math.round(rows.reduce((s, r) => s + r.oq.score, 0) / rows.length);
    const fQ = Math.round(rows.reduce((s, r) => s + r.fq.score, 0) / rows.length);
    const oWins = rows.filter(r => r.winner === "ours").length;
    const fWins = rows.filter(r => r.winner === "firecrawl").length;
    const fCosts = rows.map(r => r.fcCost).filter((v): v is number => v !== undefined);
    const avgFcCost = fCosts.length ? fCosts.reduce((a, b) => a + b, 0) / fCosts.length : undefined;
    const n = rows.length;
    const pct = (k: number) => `${Math.round((k / n) * 1000) / 10}%`;
    const renderRate = rows.filter(r => r.ours.browserRequired).length;
    const proxyRate = rows.filter(r => r.ours.proxyRequired).length;
    const residentialRate = rows.filter(r => r.ours.proxyMode === "residential").length;
    const avgTokO = Math.round(rows.reduce((s, r) => s + r.oTok, 0) / n);
    const avgTokF = Math.round(rows.reduce((s, r) => s + r.fTok, 0) / n);
    const bytesArr = rows.map(r => r.ours.bytesTransferred).filter((v): v is number => v !== undefined);
    const avgBytesO = bytesArr.length ? Math.round(bytesArr.reduce((a, b) => a + b, 0) / bytesArr.length) : undefined;
    console.log(`\n=== ${lg.toUpperCase()} LEG (${n} pages) ===`);
    console.log(`  usable:  ours ${oUsable}/${n}   firecrawl ${fUsable}/${n}`);
    console.log(`  avg quality: ours ${oQ}   firecrawl ${fQ}   (quality wins: ours ${oWins} / fc ${fWins} / tie ${n - oWins - fWins})`);
    console.log(`  avg tokens/page (Hermes LLM cost): ours ${avgTokO}   firecrawl ${avgTokF}`);
    console.log(`  OUR escalation rates: render ${pct(renderRate)}   proxy ${pct(proxyRate)}   residential ${pct(residentialRate)}`);
    console.log(`  avg bytes/page (ours, proxy bill): ${avgBytesO ?? "n/a"}`);
    console.log(`  avg cost/page: ours ${money(oursCost)}   firecrawl ${money(avgFcCost)}`);
    console.log(`  ECON: monthly bill ≈ (render% + proxy% escalations) × volume × recrawl-interval; tokens/page × volume = Hermes LLM spend.`);
    console.log(`  VERDICT: ours ${oUsable >= fUsable && oQ >= fQ ? "≥" : "<"} firecrawl (usable + avg quality)`);
  }

  const outDir = path.resolve("bench/results");
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, `compare-${leg ?? "all"}.json`), JSON.stringify(results, null, 2));
  console.log(`\nWritten bench/results/compare-${leg ?? "all"}.json\n`);
  process.exit(0);
}

void main();
