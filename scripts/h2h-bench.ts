/**
 * Head-to-head benchmark CLI — Hermes Crawler vs cloud Firecrawl.
 *
 *   # Phase 1: 10-URL validation (cold), then STOP for review
 *   npm run h2h -- --phase1 --cold
 *
 *   # Phase 2: full corpus, cold
 *   npm run h2h -- --all --cold
 *
 *   # Warm/cached second pass (run separately, per spec)
 *   npm run h2h -- --all --warm
 *
 *   # subset by ids
 *   npm run h2h -- --ids static-example,jsshell-quotes --cold
 *
 * Flags: --phase1 | --all | --ids a,b,c ; --cold | --warm ; --judge ;
 *        --polite <ms> ; --waitFor <ms> ; --out <dir>
 *
 * FIRECRAWL_API_KEY is read from the environment ONLY (loaded from .env if
 * present). It is never printed. Requires the render service for render-gated
 * URLs — start it first: `RENDER_SERVICE_URL=http://127.0.0.1:3000 npm run render`.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { CORPUS, PHASE1_IDS, phase1Corpus, corpusById, type CorpusEntry } from "../bench/h2h/corpus";
import { corpusV11Entries } from "../bench/h2h/corpus-v1_1";
import { runBenchmark } from "../bench/h2h/runner";
import { buildSummary, writeReports } from "../bench/h2h/report";
import { judgeAvailable } from "../bench/h2h/judge";

/** Minimal .env loader — no dependency; only sets keys not already in env. */
function loadDotEnv(): void {
  const f = path.resolve(".env");
  if (!existsSync(f)) return;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m) continue;
    const [, k, vRaw] = m;
    if (process.env[k!] === undefined) process.env[k!] = vRaw!.replace(/^["']|["']$/g, "");
  }
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
function has(name: string): boolean {
  return process.argv.includes(name);
}

async function main() {
  loadDotEnv();
  if (!process.env.FIRECRAWL_API_KEY) {
    console.error("FIRECRAWL_API_KEY not set (env or .env). The Firecrawl arm cannot run. Aborting.");
    process.exit(2);
  }

  const mode: "cold" | "warm" = has("--warm") ? "warm" : "cold";
  const corpusVersion = arg("--corpus") ?? "1.0.0";
  let entries: CorpusEntry[];
  let phase: string;
  if (corpusVersion === "1.1.0" && has("--all")) {
    entries = corpusV11Entries() as unknown as CorpusEntry[];
    phase = "phase4-v1.1.0";
  } else if (has("--all")) {
    entries = CORPUS;
    phase = "phase2-full";
  } else if (arg("--ids")) {
    const ids = arg("--ids")!.split(",").map(s => s.trim()).filter(Boolean);
    entries = ids.map(id => {
      const e = corpusById(id);
      if (!e) throw new Error(`unknown corpus id: ${id}`);
      return e;
    });
    phase = "subset";
  } else {
    entries = phase1Corpus(); // default = Phase 1
    phase = "phase1-validation";
  }

  const withJudge = has("--judge");
  const startedAt = new Date().toISOString();
  const runId = `h2h-${startedAt.replace(/[:.]/g, "-")}-${createHash("sha256").update(startedAt + phase).digest("hex").slice(0, 6)}`;
  const outDir = arg("--out") ?? path.resolve("bench/results", runId);

  console.log(`\n=== Hermes vs Firecrawl H2H ===`);
  console.log(`phase=${phase} mode=${mode} urls=${entries.length} judge=${withJudge && judgeAvailable() ? "on" : "off"}`);
  console.log(`FIRECRAWL_API_KEY: present (${(process.env.FIRECRAWL_API_KEY ?? "").length} chars, not shown)`);
  console.log(`render service: ${process.env.RENDER_SERVICE_URL ?? "(unset — render-gated URLs may not escalate)"}`);
  if (phase === "phase1-validation") console.log(`Phase-1 ids: ${PHASE1_IDS.join(", ")}`);
  console.log("");

  const { meta, rows, judged } = await runBenchmark({
    entries,
    mode,
    phase,
    corpusVersion,
    runId,
    startedAt,
    politeMs: arg("--polite") ? Number(arg("--polite")) : 1500,
    waitForMs: arg("--waitFor") ? Number(arg("--waitFor")) : undefined,
    timeoutMs: arg("--timeout") ? Number(arg("--timeout")) : undefined,
    withJudge,
    onProgress: msg => console.log(msg),
  });

  const summary = buildSummary(meta, rows);
  const written = writeReports(outDir, summary, rows);
  if (Object.keys(judged).length) {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(path.join(outDir, "judge.json"), JSON.stringify(judged, null, 2));
    written.files.push(path.join(outDir, "judge.json"));
  }

  console.log(`\n--- head-to-head ---`);
  for (const [k, v] of Object.entries(summary.h2h)) console.log(`  ${k}: ${v}`);
  console.log(`\n--- acquisition (primary) / safety ---`);
  const P = summary.providers;
  console.log(`  acquisition: hermes=${P.hermes.acquisitionSuccessRate}%  firecrawl=${P.firecrawl.acquisitionSuccessRate}% (over ${P.hermes.acquisitionApplicableN} applicable)`);
  console.log(`  false-success (fabrication): hermes=${P.hermes.falseSuccessRate}%  firecrawl=${P.firecrawl.falseSuccessRate}%`);
  console.log(`  cost/1k usable — marginal: hermes=$${P.hermes.cost.marginalPer1000UsableUsd} firecrawl=$${P.firecrawl.cost.marginalPer1000UsableUsd}; fully-loaded hermes=$${P.hermes.cost.fullyLoadedPer1000UsableUsd}`);
  console.log(`\n--- claim guidance ---`);
  for (const c of summary.claimGuidance) console.log(`  • ${c}`);
  console.log(`\nreports written:\n  ${written.files.join("\n  ")}`);
  if (phase === "phase1-validation") {
    console.log(`\n★ PHASE 1 COMPLETE — review the report above before running --all (Phase 2).`);
  }
}

void main().catch(e => {
  // The key never reaches here (providers redact), but scrub the top-level throw too.
  const msg = e instanceof Error ? e.message : String(e);
  console.error("h2h-bench failed:", msg.replace(/fc-[A-Za-z0-9_-]{8,}/g, "***"));
  process.exit(1);
});
