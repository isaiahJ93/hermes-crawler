/**
 * Before/after URL-by-URL diff of two h2h runs on the SAME corpus (Phase 4K).
 * Surfaces improvements, REGRESSIONS (acquire→fail — the thing we must never do),
 * native-vs-fallback shifts, and per-bucket acquisition deltas.
 *
 *   npm run h2h:diff -- <baseline-run-dir> <improved-run-dir>
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { RowRecord } from "../bench/h2h/types";

const acq = (r: RowRecord) => (r.hermes.analysis?.acquisitionSuccess ?? r.hermes.final.success);
const facq = (r: RowRecord) => (r.firecrawl.analysis?.acquisitionSuccess ?? r.firecrawl.final.success);
const fb = (r: RowRecord) => r.hermes.final.fallbackAssisted === true || r.hermes.final.providerUsed === "firecrawl";
const nativeAcq = (r: RowRecord) => acq(r) && !fb(r);

function load(dir: string): Map<string, RowRecord> {
  const rows = JSON.parse(readFileSync(path.join(dir, "rows.json"), "utf8")) as RowRecord[];
  return new Map(rows.map(r => [r.corpusId, r]));
}

function main() {
  const [baseDir, impDir] = [process.argv[2], process.argv[3]];
  if (!baseDir || !impDir) { console.error("usage: h2h:diff <baseline-dir> <improved-dir>"); process.exit(2); }
  const base = load(baseDir);
  const imp = load(impDir);

  const improvements: string[] = []; // native fail → native acquire
  const regressions: string[] = []; // native acquire → native fail (CRITICAL)
  const fallbackNowNative: string[] = []; // was fallback-assisted, now native
  const stillFallback: string[] = [];
  const bucketDelta: Record<string, { baseNative: number; impNative: number; n: number }> = {};

  for (const [id, ri] of imp) {
    const rb = base.get(id);
    if (!rb) continue;
    const bucket = ri.bucket;
    bucketDelta[bucket] ??= { baseNative: 0, impNative: 0, n: 0 };
    bucketDelta[bucket].n++;
    if (nativeAcq(rb)) bucketDelta[bucket].baseNative++;
    if (nativeAcq(ri)) bucketDelta[bucket].impNative++;

    const bN = nativeAcq(rb), iN = nativeAcq(ri);
    const note = `${id} (${bucket}) ${ri.url} — base=${acq(rb) ? (fb(rb) ? "fallback" : "native") : (rb.hermes.final.errorClass ?? "fail")} → imp=${acq(ri) ? (fb(ri) ? "fallback" : "native/" + ri.hermes.final.extractionMode) : (ri.hermes.final.errorClass ?? "fail")}`;
    if (!bN && iN) improvements.push(note);
    if (bN && !iN) regressions.push(note);
    if (fb(rb) && nativeAcq(ri)) fallbackNowNative.push(note);
    if (fb(ri)) stillFallback.push(`${id} ${ri.url}`);
  }

  const sum = (m: Map<string, RowRecord>, f: (r: RowRecord) => boolean) => [...m.values()].filter(f).length;
  const L: string[] = [];
  L.push(`# Before/after diff — baseline \`${path.basename(baseDir)}\` → improved \`${path.basename(impDir)}\``);
  L.push("");
  L.push(`## Totals (n=${imp.size})`);
  L.push(`| metric | baseline | improved | Δ |`);
  L.push(`|---|---|---|---|`);
  const bNat = sum(base, nativeAcq), iNat = sum(imp, nativeAcq);
  const bSys = sum(base, acq), iSys = sum(imp, acq);
  const bFb = sum(base, fb), iFb = sum(imp, fb);
  L.push(`| native acquisitions | ${bNat} | ${iNat} | ${iNat - bNat >= 0 ? "+" : ""}${iNat - bNat} |`);
  L.push(`| system acquisitions | ${bSys} | ${iSys} | ${iSys - bSys >= 0 ? "+" : ""}${iSys - bSys} |`);
  L.push(`| fallback-assisted | ${bFb} | ${iFb} | ${iFb - bFb} |`);
  L.push("");
  L.push(`## REGRESSIONS (native acquire → fail) — must be zero: **${regressions.length}**`);
  for (const r of regressions) L.push(`- ⚠ ${r}`);
  if (regressions.length === 0) L.push(`- none ✅`);
  L.push("");
  L.push(`## Improvements (fail → native acquire): ${improvements.length}`);
  for (const r of improvements) L.push(`- ${r}`);
  L.push("");
  L.push(`## Fallback eliminated by native improvement: ${fallbackNowNative.length}`);
  for (const r of fallbackNowNative) L.push(`- ${r}`);
  L.push("");
  L.push(`## Per-bucket native acquisition Δ`);
  L.push(`| bucket | n | base native | imp native | Δ |`);
  L.push(`|---|---|---|---|---|`);
  for (const [b, d] of Object.entries(bucketDelta).sort((a, b2) => (a[1].impNative - a[1].baseNative) - (b2[1].impNative - b2[1].baseNative))) {
    const delta = d.impNative - d.baseNative;
    if (delta !== 0) L.push(`| ${b} | ${d.n} | ${d.baseNative} | ${d.impNative} | ${delta >= 0 ? "+" : ""}${delta} |`);
  }
  L.push("");

  const out = path.join(impDir, "before-after-diff.md");
  writeFileSync(out, L.join("\n"));
  console.log(`regressions=${regressions.length} improvements=${improvements.length} nativeΔ=${iNat - bNat} fallbackNowNative=${fallbackNowNative.length}`);
  console.log(`→ ${out}`);
}

main();
