/**
 * Hermes Domain Benchmark CLI — adapter → structured opportunity records.
 * SEPARATE from the generic h2h benchmark (never folded into that score).
 *
 *   RENDER_SERVICE_URL=http://127.0.0.1:3000 npm run h2h:domain
 *   npm run h2h:domain -- --no-firecrawl-context   # skip the Firecrawl context calls
 *
 * FIRECRAWL_API_KEY (env/.env) enables the informational Firecrawl-context column.
 * Bahrain PublicTenders needs the render service.
 */
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DOMAIN_TARGETS, scoreDomainTarget, domainReportMarkdown, type DomainScore } from "../bench/h2h/domain";
import { crawlerFingerprint } from "../bench/h2h/runner";

function loadDotEnv(): void {
  const f = path.resolve(".env");
  if (!existsSync(f)) return;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m) continue;
    if (process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}

async function main() {
  loadDotEnv();
  const withContext = !process.argv.includes("--no-firecrawl-context") && !!process.env.FIRECRAWL_API_KEY;
  const startedAt = new Date().toISOString();
  const fp = crawlerFingerprint();

  console.log(`\n=== Hermes Domain Benchmark ===`);
  console.log(`firecrawl context: ${withContext ? "on" : "off"} · render: ${process.env.RENDER_SERVICE_URL ?? "(unset)"}`);
  console.log(`sources: ${DOMAIN_TARGETS.map(t => `${t.id}(${t.status})`).join(", ")}\n`);

  const scores: DomainScore[] = [];
  for (const t of DOMAIN_TARGETS) {
    console.log(`- scoring ${t.id} …`);
    const s = await scoreDomainTarget(t, withContext);
    console.log(`  status=${s.status} records=${s.recordCount} rowRecall=${s.rowRecall} fieldRecall=${s.fieldRecallAvg} paginationComplete=${s.paginationComplete}${s.error ? ` ERROR=${s.error}` : ""}`);
    scores.push(s);
  }

  const outDir = path.resolve("bench/results", `domain-${startedAt.replace(/[:.]/g, "-")}`);
  mkdirSync(outDir, { recursive: true });
  const md = domainReportMarkdown(scores, { startedAt, crawlerFingerprint: fp });
  writeFileSync(path.join(outDir, "domain-report.md"), md);
  writeFileSync(path.join(outDir, "domain-summary.json"), JSON.stringify({ startedAt, crawlerFingerprint: fp, scores }, null, 2));
  console.log(`\nreports:\n  ${path.join(outDir, "domain-report.md")}\n  ${path.join(outDir, "domain-summary.json")}`);
}

void main().catch(e => {
  console.error("h2h-domain failed:", (e instanceof Error ? e.message : String(e)).replace(/fc-[A-Za-z0-9_-]{8,}/g, "***"));
  process.exit(1);
});
