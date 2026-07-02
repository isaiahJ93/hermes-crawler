/**
 * Corpus health validation (Phase 4A). Probes each corpus URL live and records
 * what a crawler would actually face: live status, final URL after redirects,
 * redirect count, content-type, content length, document magic bytes, soft-404
 * detection, and challenge detection. A corpus entry may only ship in a frozen
 * version if it is HEALTHY (or a deliberately-labelled wall / minimal target).
 *
 * This is measurement infrastructure — it never mutates the corpus; a human
 * (operator) curates based on the report, and any URL change bumps the version.
 */
import { looksLikeBotChallenge } from "../../src/scrape/challenge";

export interface HealthProbe {
  id: string;
  url: string;
  bucket: string;
  httpStatus: number;
  finalUrl: string;
  redirectCount: number;
  contentType?: string;
  contentBytes: number;
  magicHex?: string; // first 8 bytes (documents)
  soft404: boolean; // HTTP 200 but body looks like a not-found page
  challenge: boolean; // bot-challenge markers present
  live: boolean; // usable target (2xx/3xx, not soft-404; challenge OK only for wall buckets)
  verdict: string; // healthy | dead_4xx | dead_5xx | soft_404 | challenge | empty | error | wall_expected
  note?: string;
  verifiedAt: string;
}

const DOC_BUCKETS = new Set(["pdf", "docx", "xlsx_csv"]);
const WALL_BUCKETS = new Set(["challenge_walls"]);
const MINIMAL_BUCKETS = new Set(["minimal_empty"]);

const SOFT_404 = [
  /\bpage not found\b/i,
  /\b404\b[^0-9]{0,20}(not found|error|page)/i,
  /\bnot found\b.{0,40}<\/title>/i,
  /this page (doesn'?t|does not) exist/i,
  /the requested (url|page) was not found/i,
  /error 404/i,
];

function detectSoft404(head: string, bytes: number): boolean {
  if (bytes > 200_000) return false; // large pages are unlikely to be soft-404 shells
  return SOFT_404.some(re => re.test(head));
}

export interface ProbeOptions {
  timeoutMs?: number;
  now?: string; // ISO, injected for determinism
  fetchImpl?: typeof fetch;
}

/** Probe one URL. Never throws — failures become an `error` verdict. */
export async function probeUrl(entry: { id: string; url: string; bucket: string }, opts: ProbeOptions = {}): Promise<HealthProbe> {
  const verifiedAt = opts.now ?? new Date().toISOString();
  const f = opts.fetchImpl ?? fetch;
  const base: Omit<HealthProbe, "httpStatus" | "finalUrl" | "redirectCount" | "contentType" | "contentBytes" | "soft404" | "challenge" | "live" | "verdict"> = {
    id: entry.id,
    url: entry.url,
    bucket: entry.bucket,
    verifiedAt,
  };
  try {
    const res = await f(entry.url, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
    });
    const contentType = res.headers.get("content-type") ?? undefined;
    const buf = Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
    const head = buf.subarray(0, 4096).toString("latin1");
    const challenge = looksLikeBotChallenge(head);
    const soft404 = res.status === 200 && detectSoft404(head, buf.length);
    const magicHex = DOC_BUCKETS.has(entry.bucket) ? buf.subarray(0, 8).toString("hex") : undefined;
    const redirectCount = res.redirected ? 1 : 0; // fetch does not expose the exact count; 1 = "redirected"

    let verdict: string;
    let live: boolean;
    // A challenge-wall target legitimately answers a naive client with 403 or a
    // challenge shell — that IS the expected, correct target for detection.
    if (WALL_BUCKETS.has(entry.bucket) && (res.status === 403 || res.status === 429 || challenge)) { verdict = "wall_expected"; live = true; }
    else if (res.status >= 500) { verdict = "dead_5xx"; live = false; }
    else if (res.status >= 400) { verdict = "dead_4xx"; live = false; }
    else if (challenge) { verdict = "challenge"; live = false; }
    else if (soft404) { verdict = "soft_404"; live = false; }
    else if (buf.length < 10 && !MINIMAL_BUCKETS.has(entry.bucket)) { verdict = "empty"; live = MINIMAL_BUCKETS.has(entry.bucket); }
    else { verdict = "healthy"; live = true; }

    return { ...base, httpStatus: res.status, finalUrl: res.url || entry.url, redirectCount, contentType, contentBytes: buf.length, magicHex, soft404, challenge, live, verdict };
  } catch (e) {
    return { ...base, httpStatus: 0, finalUrl: entry.url, redirectCount: 0, contentBytes: 0, soft404: false, challenge: false, live: false, verdict: "error", note: (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 120) };
  }
}

/** Probe all entries with bounded concurrency. */
export async function validateCorpus(entries: Array<{ id: string; url: string; bucket: string }>, concurrency = 12, opts: ProbeOptions = {}): Promise<HealthProbe[]> {
  const out: HealthProbe[] = new Array(entries.length);
  let next = 0;
  async function worker() {
    for (;;) {
      const i = next++;
      if (i >= entries.length) return;
      out[i] = await probeUrl(entries[i]!, opts);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, () => worker()));
  return out;
}

export interface HealthSummary {
  total: number;
  healthy: number;
  wallExpected: number;
  unhealthy: number;
  byVerdict: Record<string, number>;
  byBucketHealthy: Record<string, number>;
  unhealthyList: Array<{ id: string; url: string; bucket: string; verdict: string; httpStatus: number; note?: string }>;
}

export function summarizeHealth(probes: HealthProbe[]): HealthSummary {
  const byVerdict: Record<string, number> = {};
  const byBucketHealthy: Record<string, number> = {};
  const unhealthyList: HealthSummary["unhealthyList"] = [];
  let healthy = 0, wallExpected = 0, unhealthy = 0;
  for (const p of probes) {
    byVerdict[p.verdict] = (byVerdict[p.verdict] ?? 0) + 1;
    if (p.verdict === "healthy") { healthy++; byBucketHealthy[p.bucket] = (byBucketHealthy[p.bucket] ?? 0) + 1; }
    else if (p.verdict === "wall_expected") { wallExpected++; byBucketHealthy[p.bucket] = (byBucketHealthy[p.bucket] ?? 0) + 1; }
    else { unhealthy++; unhealthyList.push({ id: p.id, url: p.url, bucket: p.bucket, verdict: p.verdict, httpStatus: p.httpStatus, note: p.note }); }
  }
  return { total: probes.length, healthy, wallExpected, unhealthy, byVerdict, byBucketHealthy, unhealthyList };
}
