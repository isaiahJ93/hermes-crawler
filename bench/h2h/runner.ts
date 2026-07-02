/**
 * Head-to-head orchestrator.
 *
 * Execution rules (spec):
 *  - Same URL + equivalent settings through both providers.
 *  - Cold run bypasses caches (Firecrawl maxAge:0; Hermes has no content cache).
 *  - Provider ORDER alternates per URL (index parity) to reduce timing bias.
 *  - Polite rate limit between URLs.
 *  - At most ONE retry per provider; retries are recorded as separate attempts.
 *  - A 200 challenge shell is NEVER success (enforced in normalize.computeSuccess).
 *  - All failures preserved — no silent drops.
 *  - Crawler + corpus fingerprints are FROZEN into run metadata before execution.
 *  - Hermes is NEVER modified during a run (observation only).
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { CORPUS, CORPUS_VERSION, type CorpusEntry } from "./corpus";
import { goldById } from "./gold";
import { effectiveSuccess } from "./normalize";
import { scorePair } from "./score";
import { classify } from "./classify";
import { judgeAvailable, judgePair, type JudgeOutcome } from "./judge";
import { HermesProvider } from "./hermes-provider";
import { FirecrawlProvider } from "./firecrawl-provider";
import type {
  AttemptRecord, BenchmarkProvider, NormalizedResult, ProviderName, ProviderRow, RowRecord, RunMeta,
} from "./types";

export interface RunConfig {
  entries: CorpusEntry[];
  mode: "cold" | "warm";
  phase: string;
  corpusVersion?: string; // defaults to v1.0.0 CORPUS_VERSION
  runId: string; // caller-supplied (avoids Date.now/random in library code)
  startedAt: string; // ISO, caller-supplied
  politeMs?: number; // delay between URLs (default 1500)
  waitForMs?: number;
  timeoutMs?: number;
  withJudge?: boolean;
  onProgress?: (msg: string) => void;
}

/** sha256 over the exact entries used (id|url|bucket) — ties a report to a corpus. */
export function corpusFingerprint(entries: CorpusEntry[]): string {
  const h = createHash("sha256");
  for (const e of entries) h.update(`${e.id}|${e.url}|${e.bucket}|${e.category}\n`);
  return h.digest("hex");
}

/** Best-effort crawler fingerprint: git SHA if available, else a source tree hash. */
export function crawlerFingerprint(): string {
  try {
    const sha = execSync("git rev-parse HEAD", { cwd: process.cwd(), stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    if (sha) return `git:${sha}`;
  } catch { /* not a git repo (this workspace isn't) — fall through */ }
  try {
    const files = execSync("ls -la src bench/h2h", { cwd: process.cwd(), stdio: ["ignore", "pipe", "ignore"] }).toString();
    return `tree:${createHash("sha256").update(files).digest("hex").slice(0, 16)}`;
  } catch {
    return "unknown";
  }
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Run one provider with at most one retry. Retry only when the first attempt failed. */
async function runWithRetry(
  provider: BenchmarkProvider,
  entry: CorpusEntry,
  mode: "cold" | "warm",
  waitForMs: number | undefined,
  timeoutMs: number | undefined,
): Promise<ProviderRow> {
  const attempts: AttemptRecord[] = [];
  let lastRawAudit: unknown;
  const doAttempt = async (n: number): Promise<NormalizedResult> => {
    const startedAt = new Date().toISOString();
    const { normalized, rawAudit } = await provider.run(entry.url, { cache: mode, waitForMs, timeoutMs });
    lastRawAudit = rawAudit; // already redacted by the provider
    attempts.push({ attempt: n, startedAt, finishedAt: new Date().toISOString(), outcome: normalized });
    return normalized;
  };
  let final = await doAttempt(1);
  let retried = false;
  if (!final.success) {
    retried = true;
    final = await doAttempt(2); // single retry, recorded separately
  }
  return { provider: provider.name, attempts, final, retried, rawAudit: lastRawAudit };
}

/** Stash the entry's classification hints on the row so the report can read them. */
function stashHints(row: RowRecord, entry: CorpusEntry): void {
  const gold = entry.goldId ? goldById(entry.goldId) : undefined;
  Object.assign(row, {
    _isChallenge: !!(entry.expect?.isChallenge || gold?.isChallenge),
    _geoFenced: !!entry.expect?.geoFenced,
    _renderRequired: !!(entry.expect?.rendered || gold?.renderRequired),
  });
}

export interface RunOutput {
  meta: RunMeta;
  rows: RowRecord[];
  judged: Record<string, JudgeOutcome>;
}

export async function runBenchmark(cfg: RunConfig, providers?: { hermes: BenchmarkProvider; firecrawl: BenchmarkProvider }): Promise<RunOutput> {
  const hermes = providers?.hermes ?? new HermesProvider();
  const firecrawl = providers?.firecrawl ?? new FirecrawlProvider();
  // Fail loudly BEFORE any network if the paid arm is unconfigured.
  firecrawl.assertConfigured();
  hermes.assertConfigured();

  const politeMs = cfg.politeMs ?? 1500;
  const meta: RunMeta = {
    runId: cfg.runId,
    mode: cfg.mode,
    phase: cfg.phase,
    startedAt: cfg.startedAt,
    corpusVersion: cfg.corpusVersion ?? CORPUS_VERSION,
    corpusSha256: corpusFingerprint(cfg.entries),
    crawlerFingerprint: crawlerFingerprint(),
    urlCount: cfg.entries.length,
    notes: [
      "Hermes has no content cache; cold==warm for the Hermes arm (change store records, it does not serve).",
      "Firecrawl render/proxy are managed and not directly observable — renderUsed/proxyUsed are ASSUMPTIONS for that arm.",
      `Firecrawl request: POST ${process.env.FIRECRAWL_API_URL ?? "https://api.firecrawl.dev"}/v1/scrape formats=[markdown,html,links]${cfg.mode === "cold" ? " maxAge=0(cache bypass)" : " (warm: maxAge omitted → vendor cache may serve)"}.`,
      cfg.mode === "warm"
        ? "⚠ WARM CACHE SEMANTICS DIFFER: Firecrawl may serve its own cache; Hermes has none (re-fetches). Do NOT read cache-policy differences as crawler-quality wins — compare warm-vs-warm only for latency/cost shape, not extraction quality."
        : "Cold run: Firecrawl cache bypassed (maxAge=0); Hermes always re-fetches. Symmetric for extraction quality.",
      "Crawler fingerprint: this workspace is not a git repo, so the fingerprint is a source-tree hash (tree:…), not a commit SHA. Freeze = the tree was unchanged for the whole run (no Hermes edits mid-run).",
    ],
  };

  const rows: RowRecord[] = [];
  const judged: Record<string, JudgeOutcome> = {};

  for (let i = 0; i < cfg.entries.length; i++) {
    const entry = cfg.entries[i]!;
    const gold = entry.goldId ? goldById(entry.goldId) : undefined;
    const orderFirst: ProviderName = i % 2 === 0 ? "hermes" : "firecrawl";
    cfg.onProgress?.(`[${i + 1}/${cfg.entries.length}] ${entry.id} (${orderFirst} first) ${entry.url}`);

    // Alternate provider order to reduce timing bias.
    let hRow: ProviderRow;
    let fRow: ProviderRow;
    if (orderFirst === "hermes") {
      hRow = await runWithRetry(hermes, entry, cfg.mode, cfg.waitForMs, cfg.timeoutMs);
      fRow = await runWithRetry(firecrawl, entry, cfg.mode, cfg.waitForMs, cfg.timeoutMs);
    } else {
      fRow = await runWithRetry(firecrawl, entry, cfg.mode, cfg.waitForMs, cfg.timeoutMs);
      hRow = await runWithRetry(hermes, entry, cfg.mode, cfg.waitForMs, cfg.timeoutMs);
    }

    // Entry-aware success correction (providers are context-free; the runner
    // knows the entry's minText + gold completeness). Honesty guards preserved.
    for (const row of [hRow, fRow]) {
      row.final.success = effectiveSuccess(row.final, entry.expect?.minText, gold?.mustNotOmit);
    }

    const scores = scorePair(entry, gold, hRow.final, fRow.final);
    hRow.scores = scores.hermes;
    fRow.scores = scores.firecrawl;
    hRow.analysis = scores.hermesAnalysis;
    fRow.analysis = scores.firecrawlAnalysis;
    const { cls, reason } = classify(entry, gold, hRow.final, fRow.final, scores);

    const row: RowRecord = {
      corpusId: entry.id,
      url: entry.url,
      bucket: entry.bucket,
      category: entry.category,
      orderFirst,
      hermes: hRow,
      firecrawl: fRow,
      h2h: cls,
      h2hReason: reason,
      goldId: entry.goldId,
    };
    stashHints(row, entry);
    rows.push(row);

    // Optional blinded judge — coin flip derived from the URL (no Math.random).
    if (cfg.withJudge && judgeAvailable()) {
      const flip = (createHash("sha256").update(entry.url).digest()[0]! % 2) as 0 | 1;
      judged[entry.id] = await judgePair(entry.url, gold, hRow.final, fRow.final, flip);
    }

    if (i < cfg.entries.length - 1) await sleep(politeMs);
  }

  meta.finishedAt = new Date().toISOString();
  return { meta, rows, judged };
}

export { CORPUS };
