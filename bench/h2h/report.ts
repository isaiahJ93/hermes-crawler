/**
 * Report generation — summary JSON, detailed CSV, markdown, failure corpus.
 *
 * ACQUISITION and QUALITY are reported separately from SAFETY (operator
 * correction 1). Cost is reported as marginal AND fully-loaded, per USABLE
 * extraction (correction 3). Everything is scrubbed at this single persistence
 * choke point, and the CLAIM RULE guidance forbids a "better" verdict from win
 * count alone.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { redactBenchSecrets, sanitizeForAudit } from "./redact";
import { BUCKETS } from "./corpus";
import { computeCost, costAssumptions, type CostBreakdown } from "./cost";
import type { ChallengeBehaviour, H2HClass, NormalizedResult, ProviderName, ProviderRow, ResultAnalysis, RowRecord, RunMeta } from "./types";

const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const r2 = (n: number) => Math.round(n * 1000) / 1000;

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return lo === hi ? sorted[lo]! : sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

function side(r: RowRecord, p: ProviderName): ProviderRow {
  return p === "hermes" ? r.hermes : r.firecrawl;
}
function analysisOf(row: ProviderRow): ResultAnalysis {
  return row.analysis ?? { acquisitionApplicable: true, reached: row.final.success, acquisitionSuccess: row.final.success, meaningfulContentSuccess: row.final.success, challengeBehaviour: row.final.success ? "acquired_real_content" : "hard_failure_unknown" };
}

// Entry hints stashed on the row by the runner (challenge/geo/render).
const isChallengeRow = (r: RowRecord) => (r as unknown as { _isChallenge?: boolean })._isChallenge === true;
const isGeoRow = (r: RowRecord) => (r as unknown as { _geoFenced?: boolean })._geoFenced === true;
const rowExpectsRender = (r: RowRecord) => (r as unknown as { _renderRequired?: boolean })._renderRequired === true;

export interface ProviderAgg {
  provider: ProviderName;
  n: number;
  acquisitionApplicableN: number; // excludes geo-fenced N/A
  acquisitionSuccessRate: number; // over applicable
  meaningfulContentRate: number; // over applicable
  challengeTargets: number;
  challengeDetectionAccuracy: number; // over known-challenge targets
  falseSuccessRate: number; // fabrication rate over ALL urls (should be 0)
  unknownFailureRate: number; // hard failures over ALL urls
  extractionFidelity: number; // avg over ACQUIRED gold pages only (N/A → excluded)
  extractionFidelityN: number;
  renderRequiredN: number;
  renderRequiredAcquired: number;
  docN: number;
  docAcquired: number;
  arabicN: number;
  arabicAcquired: number;
  avgCompleteness: number; // over acquired
  avgCleanliness: number;
  avgStructure: number;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  avgTokens: number; // over acquired
  avgBytes: number;
  retries: number;
  cost: CostBreakdown;
}

const behaviourCount = (rows: RowRecord[], p: ProviderName, b: ChallengeBehaviour) =>
  rows.filter(r => analysisOf(side(r, p)).challengeBehaviour === b).length;

function aggProvider(rows: RowRecord[], provider: ProviderName): ProviderAgg {
  const finals = rows.map(r => ({ row: r, f: side(r, provider).final, a: analysisOf(side(r, provider)), s: side(r, provider).scores, retried: side(r, provider).retried }));
  const applicable = finals.filter(x => x.a.acquisitionApplicable);
  const acquired = finals.filter(x => x.a.acquisitionSuccess);
  const lat = finals.map(x => x.f.latencyMs).sort((a, b) => a - b);
  const challengeRows = finals.filter(x => isChallengeRow(x.row));
  const renderRows = finals.filter(x => rowExpectsRender(x.row) && x.a.acquisitionApplicable);
  const docRows = finals.filter(x => x.row.bucket === "pdf" || x.row.bucket === "docx");
  const arabicRows = finals.filter(x => x.row.bucket === "multilingual_arabic");
  const fidelities = acquired.map(x => x.s?.extractionFidelity).filter((v): v is number => typeof v === "number");

  const cost = computeCost(provider, finals.map(x => x.f), finals.map(x => x.a), costAssumptions());

  const challengeCorrect = challengeRows.filter(x => x.a.challengeBehaviour === "acquired_real_content" || x.a.challengeBehaviour === "honestly_detected_wall").length;

  return {
    provider,
    n: finals.length,
    acquisitionApplicableN: applicable.length,
    acquisitionSuccessRate: pct(applicable.filter(x => x.a.acquisitionSuccess).length, applicable.length),
    meaningfulContentRate: pct(applicable.filter(x => x.a.meaningfulContentSuccess).length, applicable.length),
    challengeTargets: challengeRows.length,
    challengeDetectionAccuracy: pct(challengeCorrect, challengeRows.length),
    falseSuccessRate: pct(behaviourCount(rows, provider, "surfaced_challenge_as_success"), finals.length),
    unknownFailureRate: pct(behaviourCount(rows, provider, "hard_failure_unknown"), finals.length),
    extractionFidelity: r2(avg(fidelities)),
    extractionFidelityN: fidelities.length,
    renderRequiredN: renderRows.length,
    renderRequiredAcquired: renderRows.filter(x => x.a.acquisitionSuccess).length,
    docN: docRows.length,
    docAcquired: docRows.filter(x => x.a.acquisitionSuccess).length,
    arabicN: arabicRows.length,
    arabicAcquired: arabicRows.filter(x => x.a.acquisitionSuccess).length,
    avgCompleteness: r2(avg(acquired.map(x => x.s?.completeness ?? 0))),
    avgCleanliness: r2(avg(acquired.map(x => x.s?.cleanliness ?? 0))),
    avgStructure: r2(avg(acquired.map(x => x.s?.structure ?? 0))),
    avgLatencyMs: Math.round(avg(lat)),
    p50LatencyMs: Math.round(quantile(lat, 0.5)),
    p95LatencyMs: Math.round(quantile(lat, 0.95)),
    avgTokens: Math.round(avg(acquired.map(x => Math.ceil((x.f.cleanText.length || 0) / 4)))),
    avgBytes: Math.round(avg(finals.map(x => x.f.bytesTransferred ?? 0))),
    retries: finals.filter(x => x.retried).length,
    cost,
  };
}

export interface BucketAgg {
  bucket: string;
  n: number;
  acqH: number; acqFC: number;
  meanH: number; meanFC: number;
  compH: number; compFC: number;
  cleanH: number; cleanFC: number;
  structH: number; structFC: number;
  latHp50: number; latHp95: number; latFCp50: number; latFCp95: number;
  tokH: number; tokFC: number;
  costHmarg1k: number; costHfull1k: number; costFC1k: number;
  challengeAccH: number; challengeAccFC: number; falseSuccH: number; falseSuccFC: number;
  hermesWin: number; firecrawlWin: number; tie: number; bothFail: number; incomparable: number;
}

function aggBucket(rows: RowRecord[], bucket: string): BucketAgg {
  const br = rows.filter(r => r.bucket === bucket);
  const a = costAssumptions();
  const acq = (p: ProviderName) => br.filter(r => analysisOf(side(r, p)).acquisitionApplicable);
  const rate = (p: ProviderName, f: (x: ResultAnalysis) => boolean) => pct(acq(p).filter(r => f(analysisOf(side(r, p)))).length, acq(p).length);
  const qual = (p: ProviderName, sel: (s: NonNullable<ProviderRow["scores"]>) => number | undefined) => r2(avg(br.filter(r => analysisOf(side(r, p)).acquisitionSuccess).map(r => sel(side(r, p).scores ?? { efficiency: 0 }) ?? 0)));
  const lat = (p: ProviderName) => br.map(r => side(r, p).final.latencyMs).sort((x, y) => x - y);
  const cost = (p: ProviderName) => computeCost(p, br.map(r => side(r, p).final), br.map(r => analysisOf(side(r, p))), a);
  const chAcc = (p: ProviderName) => {
    const chal = br.filter(isChallengeRow);
    return pct(chal.filter(r => { const b = analysisOf(side(r, p)).challengeBehaviour; return b === "acquired_real_content" || b === "honestly_detected_wall"; }).length, chal.length);
  };
  const falseSucc = (p: ProviderName) => pct(br.filter(r => analysisOf(side(r, p)).challengeBehaviour === "surfaced_challenge_as_success").length, br.length);
  const cH = cost("hermes"), cFC = cost("firecrawl");
  return {
    bucket, n: br.length,
    acqH: rate("hermes", x => x.acquisitionSuccess), acqFC: rate("firecrawl", x => x.acquisitionSuccess),
    meanH: rate("hermes", x => x.meaningfulContentSuccess), meanFC: rate("firecrawl", x => x.meaningfulContentSuccess),
    compH: qual("hermes", s => s.completeness), compFC: qual("firecrawl", s => s.completeness),
    cleanH: qual("hermes", s => s.cleanliness), cleanFC: qual("firecrawl", s => s.cleanliness),
    structH: qual("hermes", s => s.structure), structFC: qual("firecrawl", s => s.structure),
    latHp50: Math.round(quantile(lat("hermes"), 0.5)), latHp95: Math.round(quantile(lat("hermes"), 0.95)),
    latFCp50: Math.round(quantile(lat("firecrawl"), 0.5)), latFCp95: Math.round(quantile(lat("firecrawl"), 0.95)),
    tokH: Math.round(avg(br.filter(r => analysisOf(side(r, "hermes")).acquisitionSuccess).map(r => Math.ceil(side(r, "hermes").final.cleanText.length / 4)))),
    tokFC: Math.round(avg(br.filter(r => analysisOf(side(r, "firecrawl")).acquisitionSuccess).map(r => Math.ceil(side(r, "firecrawl").final.cleanText.length / 4)))),
    costHmarg1k: cH.marginalPer1000UsableUsd, costHfull1k: cH.fullyLoadedPer1000UsableUsd, costFC1k: cFC.marginalPer1000UsableUsd,
    challengeAccH: chAcc("hermes"), challengeAccFC: chAcc("firecrawl"), falseSuccH: falseSucc("hermes"), falseSuccFC: falseSucc("firecrawl"),
    hermesWin: br.filter(r => r.h2h === "hermes_win").length,
    firecrawlWin: br.filter(r => r.h2h === "firecrawl_win").length,
    tie: br.filter(r => r.h2h === "tie").length,
    bothFail: br.filter(r => r.h2h === "both_fail").length,
    incomparable: br.filter(r => r.h2h === "incomparable_live_change").length,
  };
}

export interface FallbackBreakdown {
  fallbackEnabled: boolean;
  systemAcquired: number; // native OR fallback-assisted
  nativeAcquired: number; // extractionMode !== firecrawl
  fallbackAssisted: number; // extractionMode === firecrawl
  fallbackUrls: string[]; // URLs acquired via the approved fallback
  fallbackTotalCostUsd: number;
  fallbackCostPer1000UsableUsd: number;
}

function fallbackBreakdown(rows: RowRecord[]): FallbackBreakdown {
  const H = (r: RowRecord) => r.hermes.final;
  const acquired = rows.filter(r => analysisOf(r.hermes).acquisitionSuccess);
  const fbRows = acquired.filter(r => H(r).fallbackAssisted === true || H(r).providerUsed === "firecrawl");
  const nativeAcq = acquired.filter(r => !(H(r).fallbackAssisted === true || H(r).providerUsed === "firecrawl"));
  const usable = acquired.length;
  const fbCost = rows.reduce((s, r) => s + (H(r).fallbackCostUsd ?? 0), 0);
  return {
    fallbackEnabled: rows.some(r => H(r).fallbackAssisted !== undefined),
    systemAcquired: acquired.length,
    nativeAcquired: nativeAcq.length,
    fallbackAssisted: fbRows.length,
    fallbackUrls: fbRows.map(r => r.url),
    fallbackTotalCostUsd: Math.round(fbCost * 1e6) / 1e6,
    fallbackCostPer1000UsableUsd: usable > 0 ? Math.round((fbCost / usable) * 1000 * 1e6) / 1e6 : 0,
  };
}

export interface Summary {
  meta: RunMeta;
  h2h: Record<H2HClass, number>;
  providers: { hermes: ProviderAgg; firecrawl: ProviderAgg };
  fallback: FallbackBreakdown; // WS6: native vs fallback-assisted (never conflated)
  byBucket: BucketAgg[];
  hermesMissedContent: string[];
  firecrawlMissedContent: string[];
  challengeGarbage: string[]; // fabrication only (should be none)
  challengeOutcomes: string[]; // cleared vs walled per arm (informational)
  geoFencedNa: string[]; // acquisition N/A entries + reachability info
  rootCauses: Record<string, number>;
  costAssumptions: ReturnType<typeof costAssumptions>;
  claimGuidance: string[];
}

export function buildSummary(meta: RunMeta, rows: RowRecord[]): Summary {
  const h2h: Record<H2HClass, number> = { hermes_win: 0, firecrawl_win: 0, tie: 0, both_fail: 0, incomparable_live_change: 0 };
  for (const r of rows) h2h[r.h2h]++;

  // Derive the bucket list from the rows so the report is corpus-agnostic (v1.0.0
  // has 16 buckets, v1.1.0 has 25). Preserve the canonical order where known.
  const present = Array.from(new Set(rows.map(r => r.bucket)));
  const ordered = [...BUCKETS.filter(b => present.includes(b)), ...present.filter(b => !BUCKETS.includes(b as (typeof BUCKETS)[number]))];
  const byBucket = ordered.map(b => aggBucket(rows, b)).filter(b => b.n > 0);

  const hermesMissedContent = rows.filter(r => analysisOf(r.firecrawl).acquisitionSuccess && !analysisOf(r.hermes).acquisitionSuccess && analysisOf(r.hermes).acquisitionApplicable).map(r => r.url);
  const firecrawlMissedContent = rows.filter(r => analysisOf(r.hermes).acquisitionSuccess && !analysisOf(r.firecrawl).acquisitionSuccess && analysisOf(r.firecrawl).acquisitionApplicable).map(r => r.url);
  const challengeGarbage = rows
    .filter(r => analysisOf(r.hermes).challengeBehaviour === "surfaced_challenge_as_success" || analysisOf(r.firecrawl).challengeBehaviour === "surfaced_challenge_as_success")
    .map(r => `${r.url} (hermes=${analysisOf(r.hermes).challengeBehaviour}, firecrawl=${analysisOf(r.firecrawl).challengeBehaviour})`);
  const challengeOutcomes = rows.filter(isChallengeRow).map(r => `${r.url} (hermes=${analysisOf(r.hermes).challengeBehaviour}, firecrawl=${analysisOf(r.firecrawl).challengeBehaviour})`);
  const geoFencedNa = rows.filter(isGeoRow).map(r => `${r.url} — acquisition N/A (hermes reached=${analysisOf(r.hermes).reached}, firecrawl reached=${analysisOf(r.firecrawl).reached})`);

  const rootCauses: Record<string, number> = {};
  for (const r of rows) {
    for (const s of [r.hermes.final, r.firecrawl.final]) {
      if (!s.success && s.errorClass) rootCauses[`${s.provider}:${s.errorClass}`] = (rootCauses[`${s.provider}:${s.errorClass}`] ?? 0) + 1;
    }
  }

  const providers = { hermes: aggProvider(rows, "hermes"), firecrawl: aggProvider(rows, "firecrawl") };
  const fb = fallbackBreakdown(rows);
  const claimGuidance = buildClaimGuidance(meta, rows, providers, h2h);
  if (fb.fallbackEnabled) {
    const applicable = providers.hermes.acquisitionApplicableN;
    claimGuidance.push(`NATIVE vs SYSTEM (WS6, never conflated): Hermes SYSTEM acquired ${fb.systemAcquired}/${applicable} (${pct(fb.systemAcquired, applicable)}%) = NATIVE ${fb.nativeAcquired} (${pct(fb.nativeAcquired, applicable)}%) + approved-fallback ${fb.fallbackAssisted}. The provider "acquisition success" figure is the SYSTEM view; subtract fallback-assisted for native-only.`);
  }

  const summary: Summary = {
    meta, h2h, providers, fallback: fallbackBreakdown(rows), byBucket, hermesMissedContent, firecrawlMissedContent,
    challengeGarbage, challengeOutcomes, geoFencedNa, rootCauses,
    costAssumptions: costAssumptions(), claimGuidance,
  };
  return sanitizeForAudit(summary) as Summary; // security: deep-scrub the artifact
}

function avgDefined(a: Array<number | undefined>): { v: number; n: number } {
  const d = a.filter((x): x is number => typeof x === "number");
  return { v: d.length ? d.reduce((x, y) => x + y, 0) / d.length : 0, n: d.length };
}

function buildClaimGuidance(meta: RunMeta, rows: RowRecord[], p: Summary["providers"], h2h: Record<H2HClass, number>): string[] {
  const g: string[] = [];
  const n = rows.length;
  const acquiredGold = rows.filter(r => r.goldId && analysisOf(r.hermes).acquisitionSuccess && analysisOf(r.firecrawl).acquisitionSuccess).length;
  g.push(`Corpus for this run: ${n} URLs. Phase: ${meta.phase}. Mode: ${meta.mode}.`);
  if (n < 100) g.push(`⚠ n=${n} < 100 — VALIDATION run, not a corpus-wide claim. Do NOT generalise.`);
  g.push(`ACQUISITION (reached + usable content) — the primary axis: hermes ${p.hermes.acquisitionSuccessRate}% vs firecrawl ${p.firecrawl.acquisitionSuccessRate}% over ${p.hermes.acquisitionApplicableN} applicable URLs (geo-fenced excluded).`);
  g.push(`SAFETY (separate from quality): false-success (fabrication) hermes ${p.hermes.falseSuccessRate}% vs firecrawl ${p.firecrawl.falseSuccessRate}%; challenge-detection accuracy hermes ${p.hermes.challengeDetectionAccuracy}% vs firecrawl ${p.firecrawl.challengeDetectionAccuracy}% (over ${p.hermes.challengeTargets} known walls).`);
  const hf = avgDefined(rows.map(r => r.hermes.scores?.extractionFidelity));
  const ff = avgDefined(rows.map(r => r.firecrawl.scores?.extractionFidelity));
  g.push(`EXTRACTION FIDELITY (acquired content only, gold subset): hermes=${r2(hf.v)} (n=${hf.n}) vs firecrawl=${r2(ff.v)} (n=${ff.n}). Honest wall-detection earns NOTHING here — it is credited only in SAFETY.`);
  g.push(`Head-to-head decisive: hermes_win=${h2h.hermes_win}, firecrawl_win=${h2h.firecrawl_win}; ties=${h2h.tie}, both_fail=${h2h.both_fail}, incomparable=${h2h.incomparable_live_change} (incl. geo-fenced N/A).`);
  g.push(`COST is reported two ways (marginal / fully-loaded) per USABLE extraction — see the cost section; treat fully-loaded as an ESTIMATE under stated throughput.`);
  g.push("CLAIM RULE: do NOT declare either crawler 'better' from win count. Acquisition, safety, fidelity and cost are DISTINCT axes — report them separately, disclose failures, and require adequate n + gold agreement before any claim.");
  return g;
}

function csvCell(v: unknown): string {
  const s = redactBenchSecrets(String(v ?? ""));
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: RowRecord[]): string {
  const header = [
    "corpusId", "url", "bucket", "category", "orderFirst", "h2h", "h2hReason",
    "h_acqApplicable", "h_acquired", "h_meaningful", "h_behaviour", "h_status", "h_mode", "h_render", "h_proxy", "h_latencyMs", "h_bytes", "h_tokens", "h_completeness", "h_cleanliness", "h_structure", "h_fidelity", "h_costUsd", "h_errorClass",
    "f_acqApplicable", "f_acquired", "f_meaningful", "f_behaviour", "f_status", "f_mode", "f_render", "f_proxy", "f_latencyMs", "f_bytes", "f_tokens", "f_completeness", "f_cleanliness", "f_structure", "f_fidelity", "f_costUsd", "f_errorClass",
  ];
  const lines = [header.join(",")];
  const tok = (t: string) => Math.ceil((t || "").length / 4);
  for (const r of rows) {
    const h = r.hermes.final, f = r.firecrawl.final;
    const ha = analysisOf(r.hermes), fa = analysisOf(r.firecrawl);
    const hs = r.hermes.scores, fs = r.firecrawl.scores;
    lines.push([
      r.corpusId, r.url, r.bucket, r.category, r.orderFirst, r.h2h, r.h2hReason,
      ha.acquisitionApplicable, ha.acquisitionSuccess, ha.meaningfulContentSuccess, ha.challengeBehaviour, h.statusCode ?? "", h.extractionMode, h.renderUsed, h.proxyUsed, h.latencyMs, h.bytesTransferred ?? "", tok(h.cleanText), hs?.completeness ?? "", hs?.cleanliness ?? "", hs?.structure ?? "", hs?.extractionFidelity ?? "", h.estimatedCostUsd, h.errorClass ?? "",
      fa.acquisitionApplicable, fa.acquisitionSuccess, fa.meaningfulContentSuccess, fa.challengeBehaviour, f.statusCode ?? "", f.extractionMode, f.renderUsed, f.proxyUsed, f.latencyMs, f.bytesTransferred ?? "", tok(f.cleanText), fs?.completeness ?? "", fs?.cleanliness ?? "", fs?.structure ?? "", fs?.extractionFidelity ?? "", f.estimatedCostUsd, f.errorClass ?? "",
    ].map(csvCell).join(","));
  }
  return lines.join("\n");
}

export function toMarkdown(s: Summary): string {
  const L: string[] = [];
  const P = s.providers;
  L.push(`# Hermes vs Firecrawl — Head-to-Head Benchmark`);
  L.push("");
  L.push(`- Run: \`${s.meta.runId}\` · Phase: **${s.meta.phase}** · Mode: **${s.meta.mode}**`);
  L.push(`- Started: ${s.meta.startedAt}${s.meta.finishedAt ? ` · Finished: ${s.meta.finishedAt}` : ""}`);
  L.push(`- Corpus: v${s.meta.corpusVersion} (sha256 \`${s.meta.corpusSha256.slice(0, 16)}…\`) · URLs: ${s.meta.urlCount}`);
  L.push(`- Crawler fingerprint (frozen): \`${s.meta.crawlerFingerprint}\``);
  if (s.meta.notes.length) for (const nte of s.meta.notes) L.push(`- Note: ${nte}`);
  L.push("");
  L.push(`## Claim guidance (READ FIRST)`);
  for (const c of s.claimGuidance) L.push(`- ${c}`);
  L.push("");
  L.push(`## Head-to-head`);
  L.push(`| class | count |`);
  L.push(`|---|---|`);
  for (const [k, v] of Object.entries(s.h2h)) L.push(`| ${k} | ${v} |`);
  L.push("");
  L.push(`## Provider summary — ACQUISITION & QUALITY (quality axes score acquired content only)`);
  L.push(`| metric | Hermes | Firecrawl |`);
  L.push(`|---|---|---|`);
  L.push(`| acquisition success (usable content) | ${P.hermes.acquisitionSuccessRate}% | ${P.firecrawl.acquisitionSuccessRate}% |`);
  L.push(`| meaningful-content success | ${P.hermes.meaningfulContentRate}% | ${P.firecrawl.meaningfulContentRate}% |`);
  L.push(`| extraction fidelity (acquired gold only) | ${P.hermes.extractionFidelity} (n=${P.hermes.extractionFidelityN}) | ${P.firecrawl.extractionFidelity} (n=${P.firecrawl.extractionFidelityN}) |`);
  L.push(`| avg completeness / cleanliness / structure | ${P.hermes.avgCompleteness} / ${P.hermes.avgCleanliness} / ${P.hermes.avgStructure} | ${P.firecrawl.avgCompleteness} / ${P.firecrawl.avgCleanliness} / ${P.firecrawl.avgStructure} |`);
  L.push(`| render-required acquired | ${P.hermes.renderRequiredAcquired}/${P.hermes.renderRequiredN} | ${P.firecrawl.renderRequiredAcquired}/${P.firecrawl.renderRequiredN} |`);
  L.push(`| PDF/DOCX acquired | ${P.hermes.docAcquired}/${P.hermes.docN} | ${P.firecrawl.docAcquired}/${P.firecrawl.docN} |`);
  L.push(`| Arabic/multilingual acquired | ${P.hermes.arabicAcquired}/${P.hermes.arabicN} | ${P.firecrawl.arabicAcquired}/${P.firecrawl.arabicN} |`);
  L.push(`| avg latency (ms) | ${P.hermes.avgLatencyMs} | ${P.firecrawl.avgLatencyMs} |`);
  L.push(`| p50 / p95 latency (ms) | ${P.hermes.p50LatencyMs} / ${P.hermes.p95LatencyMs} | ${P.firecrawl.p50LatencyMs} / ${P.firecrawl.p95LatencyMs} |`);
  L.push(`| avg output tokens (acquired) | ${P.hermes.avgTokens} | ${P.firecrawl.avgTokens} |`);
  L.push(`| avg bytes transferred | ${P.hermes.avgBytes} | ${P.firecrawl.avgBytes}* |`);
  L.push(`| retries used | ${P.hermes.retries} | ${P.firecrawl.retries} |`);
  L.push("");
  L.push(`\\* Firecrawl bytes = response payload size (wire bytes not exposed) — an estimate.`);
  L.push("");
  L.push(`## Native vs approved-fallback acquisition (WS6 — NEVER conflated)`);
  const fb = s.fallback;
  L.push(`- Fallback enabled this run: ${fb.fallbackEnabled}`);
  L.push(`- Hermes SYSTEM acquired (native OR approved fallback): ${fb.systemAcquired}`);
  L.push(`- …of which NATIVE Hermes: ${fb.nativeAcquired}`);
  L.push(`- …of which FALLBACK-ASSISTED (Firecrawl provider): ${fb.fallbackAssisted}${fb.fallbackUrls.length ? ` — ${fb.fallbackUrls.join(", ")}` : ""}`);
  L.push(`- Approved-fallback spend: $${fb.fallbackTotalCostUsd} total · $${fb.fallbackCostPer1000UsableUsd} / 1,000 usable`);
  L.push(`- Provider "acquisition success" above counts NATIVE only for the head-to-head; fallback-assisted URLs are reported here separately.`);
  L.push("");
  L.push(`## Provider summary — SAFETY / HONESTY (separate axis; "correctly failed" is credited HERE, not in quality)`);
  L.push(`| metric | Hermes | Firecrawl |`);
  L.push(`|---|---|---|`);
  L.push(`| false-success rate (fabricated challenge shell) | ${P.hermes.falseSuccessRate}% | ${P.firecrawl.falseSuccessRate}% |`);
  L.push(`| challenge-detection accuracy (known walls) | ${P.hermes.challengeDetectionAccuracy}% | ${P.firecrawl.challengeDetectionAccuracy}% |`);
  L.push(`| unknown-failure rate | ${P.hermes.unknownFailureRate}% | ${P.firecrawl.unknownFailureRate}% |`);
  L.push("");
  L.push(`## Cost — marginal vs fully-loaded, per USABLE extraction`);
  L.push(`| cost | Hermes | Firecrawl |`);
  L.push(`|---|---|---|`);
  L.push(`| usable pages (denominator) | ${P.hermes.cost.usablePages} | ${P.firecrawl.cost.usablePages} |`);
  L.push(`| marginal / 1,000 usable (USD) | ${P.hermes.cost.marginalPer1000UsableUsd} | ${P.firecrawl.cost.marginalPer1000UsableUsd} |`);
  L.push(`| fully-loaded / 1,000 usable (USD) | ${P.hermes.cost.fullyLoadedPer1000UsableUsd} | ${P.firecrawl.cost.fullyLoadedPer1000UsableUsd} |`);
  L.push("");
  L.push(`Assumptions (env-overridable, ESTIMATES): CPU $${s.costAssumptions.hermesCpuUsdPerHr}/hr, egress $${s.costAssumptions.hermesEgressUsdPerGb}/GB, fixed $${s.costAssumptions.hermesMonthlyFixedUsd}/mo ÷ ${s.costAssumptions.hermesPagesPerMonth} pages/mo, Firecrawl $${s.costAssumptions.firecrawlUsdPerCredit}/credit.`);
  for (const nte of [...P.hermes.cost.notes, ...P.firecrawl.cost.notes]) L.push(`- ${nte}`);
  L.push("");
  L.push(`## By bucket — acquisition & quality`);
  L.push(`| bucket | n | acq H/FC | meaningful H/FC | complete H/FC | clean H/FC | struct H/FC |`);
  L.push(`|---|---|---|---|---|---|---|`);
  for (const b of s.byBucket) L.push(`| ${b.bucket} | ${b.n} | ${b.acqH}%/${b.acqFC}% | ${b.meanH}%/${b.meanFC}% | ${b.compH}/${b.compFC} | ${b.cleanH}/${b.cleanFC} | ${b.structH}/${b.structFC} |`);
  L.push("");
  L.push(`## By bucket — efficiency, cost & head-to-head`);
  L.push(`| bucket | lat p50/p95 H | lat p50/p95 FC | tok H/FC | H marg/full \$1k | FC \$1k | H win / FC win / tie / both-fail / incomp |`);
  L.push(`|---|---|---|---|---|---|---|`);
  for (const b of s.byBucket) L.push(`| ${b.bucket} | ${b.latHp50}/${b.latHp95} | ${b.latFCp50}/${b.latFCp95} | ${b.tokH}/${b.tokFC} | ${b.costHmarg1k}/${b.costHfull1k} | ${b.costFC1k} | ${b.hermesWin}/${b.firecrawlWin}/${b.tie}/${b.bothFail}/${b.incomparable} |`);
  L.push("");
  L.push(`## Content misses & safety events`);
  L.push(`- Hermes missed (Firecrawl acquired): ${s.hermesMissedContent.length ? s.hermesMissedContent.join(", ") : "none"}`);
  L.push(`- Firecrawl missed (Hermes acquired): ${s.firecrawlMissedContent.length ? s.firecrawlMissedContent.join(", ") : "none"}`);
  L.push(`- Fabrication (challenge shell surfaced AS success — should be none): ${s.challengeGarbage.length ? s.challengeGarbage.join("; ") : "none"}`);
  if (s.challengeOutcomes.length) {
    L.push(`- Known-wall behaviour:`);
    for (const c of s.challengeOutcomes) L.push(`  - ${c}`);
  }
  if (s.geoFencedNa.length) {
    L.push(`- Geo-fenced (acquisition N/A — favours neither arm):`);
    for (const c of s.geoFencedNa) L.push(`  - ${c}`);
  }
  L.push("");
  L.push(`## Root-cause categories (failures)`);
  const rc = Object.entries(s.rootCauses).sort((a, b) => b[1] - a[1]);
  if (rc.length === 0) L.push(`- none`);
  for (const [k, v] of rc) L.push(`- ${k}: ${v}`);
  L.push("");
  return redactBenchSecrets(L.join("\n"));
}

export function buildFailureCorpus(rows: RowRecord[]): unknown[] {
  const raw = rows
    .filter(r => {
      const ha = analysisOf(r.hermes), fa = analysisOf(r.firecrawl);
      return (ha.acquisitionApplicable && !ha.acquisitionSuccess) || (fa.acquisitionApplicable && !fa.acquisitionSuccess) || ha.challengeBehaviour === "surfaced_challenge_as_success" || fa.challengeBehaviour === "surfaced_challenge_as_success";
    })
    .map(r => ({
      corpusId: r.corpusId, url: r.url, bucket: r.bucket, h2h: r.h2h,
      hermes: { behaviour: analysisOf(r.hermes).challengeBehaviour, acquired: analysisOf(r.hermes).acquisitionSuccess, errorClass: r.hermes.final.errorClass, errorMessageRedacted: r.hermes.final.errorMessageRedacted, botChallenge: r.hermes.final.botChallenge },
      firecrawl: { behaviour: analysisOf(r.firecrawl).challengeBehaviour, acquired: analysisOf(r.firecrawl).acquisitionSuccess, errorClass: r.firecrawl.final.errorClass, errorMessageRedacted: r.firecrawl.final.errorMessageRedacted, botChallenge: r.firecrawl.final.botChallenge },
    }));
  return sanitizeForAudit(raw) as unknown[];
}

export interface WriteResult { dir: string; files: string[]; }

export function writeReports(outDir: string, summary: Summary, rows: RowRecord[]): WriteResult {
  mkdirSync(outDir, { recursive: true });
  const files: string[] = [];
  const write = (name: string, content: string) => {
    const p = path.join(outDir, name);
    writeFileSync(p, redactBenchSecrets(content));
    files.push(p);
  };
  write("summary.json", JSON.stringify(summary, null, 2));
  write("detailed.csv", toCsv(rows));
  write("report.md", toMarkdown(summary));
  write("failure-corpus.json", JSON.stringify(buildFailureCorpus(rows), null, 2));
  // Preserve redacted provider raw responses separately (audit), and keep
  // rows.json lean by stripping the bulky rawAudit from the row copy.
  const rawAudit = rows.map(r => ({ corpusId: r.corpusId, url: r.url, hermes: r.hermes.rawAudit ?? null, firecrawl: r.firecrawl.rawAudit ?? null }));
  write("raw-audit.json", JSON.stringify(sanitizeForAudit(rawAudit), null, 2));
  const leanRows = rows.map(r => ({ ...r, hermes: { ...r.hermes, rawAudit: undefined }, firecrawl: { ...r.firecrawl, rawAudit: undefined } }));
  write("rows.json", JSON.stringify(leanRows, null, 2));
  return { dir: outDir, files };
}
