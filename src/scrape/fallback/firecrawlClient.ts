/**
 * Minimal production Firecrawl client for the approved fallback (WS6 Stage E).
 * The API key is read from the environment ONLY and never logged or persisted;
 * the fetch is injectable so tests never touch the network or a real key.
 *
 * This is distinct from bench/h2h/firecrawl-provider.ts (which measures Firecrawl
 * as a COMPETITOR). Here Firecrawl is a fallback tool the orchestrator may invoke.
 */
import { redactSecrets } from "../../proxy/redact";
import { looksLikeBotChallenge } from "../challenge";

export type FetchImpl = typeof fetch;

export interface FirecrawlScrapeOutcome {
  ok: boolean; // request completed AND returned usable, non-challenge content
  providerError?: string; // our call to Firecrawl failed (network/5xx) — NOT a target block
  targetBlocked?: boolean; // Firecrawl reached the target but it was still walled/empty
  markdown: string;
  text: string;
  finalUrl?: string;
  statusCode?: number;
  credits?: number;
  costUsd: number;
  latencyMs: number;
  rawRedacted: unknown; // redacted raw response for audit
}

function key(): string | undefined {
  return process.env.FIRECRAWL_API_KEY;
}

export function fallbackConfigured(): boolean {
  return !!key();
}

const strip = (md: string): string =>
  (md || "").replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#>*_`|~-]+/g, " ").replace(/\s+/g, " ").trim();

export async function firecrawlScrape(url: string, fetchImpl: FetchImpl = fetch, timeoutMs = 90_000): Promise<FirecrawlScrapeOutcome> {
  const started = Date.now();
  const base = process.env.FIRECRAWL_API_URL ?? "https://api.firecrawl.dev";
  const usdPerCredit = Number(process.env.FIRECRAWL_USD_PER_CREDIT ?? "0.00083");
  const assumedCredits = Number(process.env.FIRECRAWL_CREDITS_PER_PAGE ?? "1");
  if (!key()) {
    return { ok: false, providerError: "FIRECRAWL_API_KEY not set", markdown: "", text: "", costUsd: 0, latencyMs: 0, rawRedacted: { error: "no_key" } };
  }
  try {
    const res = await fetchImpl(`${base}/v1/scrape`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key()}` },
      body: JSON.stringify({ url, formats: ["markdown", "html"], maxAge: 0 }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const rawText = await res.text();
    const latencyMs = Date.now() - started;
    let json: { success?: boolean; data?: { markdown?: string; html?: string; metadata?: Record<string, unknown> }; error?: string } = {};
    try {
      json = JSON.parse(rawText) as typeof json;
    } catch {
      json = { success: false, error: `non-JSON response (${res.status})` };
    }
    const md = json.data?.markdown ?? "";
    const html = json.data?.html ?? "";
    const meta = json.data?.metadata ?? {};
    const credits = typeof meta.creditsUsed === "number" ? (meta.creditsUsed as number) : assumedCredits;
    const costUsd = credits * usdPerCredit;
    const rawRedacted = sanitize({ httpStatus: res.status, success: json.success, error: json.error, metadata: meta });

    // Our call itself failed (auth/5xx/non-JSON) — a PROVIDER failure, not a target block.
    if (!res.ok || json.success === false || !!json.error) {
      return { ok: false, providerError: redactSecrets(json.error ?? `HTTP ${res.status}`, [key()]), markdown: "", text: "", statusCode: res.status, credits, costUsd, latencyMs, rawRedacted };
    }
    // Firecrawl reached the target but it is STILL a challenge/empty — target blocked Firecrawl too.
    const text = strip(md);
    if (looksLikeBotChallenge(md) || looksLikeBotChallenge(html) || text.length < 200) {
      return { ok: false, targetBlocked: true, markdown: md, text, statusCode: typeof meta.statusCode === "number" ? (meta.statusCode as number) : res.status, credits, costUsd, latencyMs, rawRedacted };
    }
    return {
      ok: true,
      markdown: md,
      text,
      finalUrl: (typeof meta.url === "string" ? (meta.url as string) : undefined) ?? (typeof meta.sourceURL === "string" ? (meta.sourceURL as string) : undefined),
      statusCode: typeof meta.statusCode === "number" ? (meta.statusCode as number) : res.status,
      credits,
      costUsd,
      latencyMs,
      rawRedacted,
    };
  } catch (e) {
    const latencyMs = Date.now() - started;
    const msg = redactSecrets(e instanceof Error ? `${e.name}: ${e.message}` : String(e), [key()]);
    return { ok: false, providerError: msg, markdown: "", text: "", costUsd: 0, latencyMs, rawRedacted: { thrown: msg } };
  }
}

// Deep-scrub auth-bearing fields before persisting raw audit.
function sanitize(v: unknown): unknown {
  if (typeof v === "string") return redactSecrets(v, [key()]);
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(sanitize);
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    out[k] = /^(authorization|api[-_]?key|apikey)$/i.test(k) ? "***" : sanitize(val);
  }
  return out;
}
