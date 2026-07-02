/**
 * Firecrawl arm — the official cloud API (paid product: fire-engine, managed
 * proxies, stealth). Key is env-only (FIRECRAWL_API_KEY); it is never logged,
 * never persisted, and every string that leaves this module passes redaction.
 *
 * Equivalence notes:
 *  - formats: markdown + html + links (html feeds the SAME challenge detector
 *    both arms use; it is kept out of the normalized row).
 *  - cache: cold sends maxAge:0 (bypass Firecrawl's cache); warm omits it.
 *  - bytesTransferred is the response payload size — an ESTIMATE (the API does
 *    not expose wire bytes). Flagged in reports.
 *  - cost: creditsUsed from the response when present, else
 *    FIRECRAWL_CREDITS_PER_PAGE (default 1), × FIRECRAWL_USD_PER_CREDIT.
 */
import { redactBenchSecrets, sanitizeForAudit } from "./redact";
import { challengeIn, computeSuccess, stripMarkdown, tableSignal } from "./normalize";
import type { BenchmarkProvider, NormalizedResult, ProviderOutcome, ProviderRunOptions } from "./types";

interface FirecrawlScrapeResponse {
  success?: boolean;
  data?: {
    markdown?: string;
    html?: string;
    links?: string[];
    metadata?: Record<string, unknown> & {
      statusCode?: number;
      sourceURL?: string;
      url?: string;
      creditsUsed?: number;
      error?: string;
    };
  };
  error?: string;
}

export type FetchImpl = typeof fetch;

export class FirecrawlProvider implements BenchmarkProvider {
  readonly name = "firecrawl" as const;
  private readonly fetchImpl: FetchImpl;

  /** fetchImpl is injectable for the secret-leak regression test. */
  constructor(fetchImpl: FetchImpl = fetch) {
    this.fetchImpl = fetchImpl;
  }

  assertConfigured(): void {
    if (!process.env.FIRECRAWL_API_KEY) {
      throw new Error(
        "FIRECRAWL_API_KEY is required for the Firecrawl arm (env-only; never hardcode). " +
          "Optional: FIRECRAWL_API_URL, FIRECRAWL_USD_PER_CREDIT, FIRECRAWL_CREDITS_PER_PAGE.",
      );
    }
  }

  async run(url: string, opts: ProviderRunOptions): Promise<ProviderOutcome> {
    this.assertConfigured();
    const base = process.env.FIRECRAWL_API_URL ?? "https://api.firecrawl.dev";
    const usdPerCredit = Number(process.env.FIRECRAWL_USD_PER_CREDIT ?? "0.00083");
    const assumedCredits = Number(process.env.FIRECRAWL_CREDITS_PER_PAGE ?? "1");
    const t0 = Date.now();

    try {
      const body: Record<string, unknown> = {
        url,
        formats: ["markdown", "html", "links"],
        ...(opts.waitForMs ? { waitFor: opts.waitForMs } : {}),
        ...(opts.cache === "cold" ? { maxAge: 0 } : {}),
      };
      const res = await this.fetchImpl(`${base}/v1/scrape`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 90_000),
      });
      const rawText = await res.text();
      const latencyMs = Date.now() - t0;
      let json: FirecrawlScrapeResponse = {};
      try {
        json = JSON.parse(rawText) as FirecrawlScrapeResponse;
      } catch {
        json = { success: false, error: `non-JSON response (${res.status})` };
      }

      const md = json.data?.markdown ?? "";
      const html = json.data?.html ?? "";
      const meta = json.data?.metadata ?? {};
      const cleanText = stripMarkdown(md);
      const botChallenge = challengeIn(md, html);
      const credits = typeof meta.creditsUsed === "number" ? meta.creditsUsed : assumedCredits;
      const apiError = json.success === false || !!json.error || !!meta.error;

      const normalized: NormalizedResult = {
        url,
        provider: this.name,
        success: false, // set below via the shared rule
        statusCode: typeof meta.statusCode === "number" ? meta.statusCode : res.status,
        finalUrl: (typeof meta.url === "string" && meta.url) || (typeof meta.sourceURL === "string" ? meta.sourceURL : undefined),
        markdown: md,
        cleanText,
        metadata: sanitizeForAudit(meta) as Record<string, unknown>,
        links: Array.isArray(json.data?.links) ? json.data.links.filter((l): l is string => typeof l === "string") : [],
        tables: tableSignal(md),
        documentStatus: undefined, // Firecrawl does not expose a document taxonomy
        botChallenge,
        extractionMode: "api", // managed black box; render/proxy internals not observable
        renderUsed: true, // fire-engine renders by default — flagged as an assumption in reports
        proxyUsed: true, // managed proxies — assumption, same flag
        latencyMs,
        bytesTransferred: Buffer.byteLength(rawText, "utf8"),
        estimatedCostUsd: credits * usdPerCredit,
        errorClass: apiError ? `firecrawl_${res.status}` : undefined,
        errorMessageRedacted: apiError ? redactBenchSecrets(json.error ?? String(meta.error ?? `HTTP ${res.status}`)) : undefined,
      };
      normalized.success = computeSuccess(normalized);

      // Raw audit: full response body, sanitized; html kept for audit (it is
      // provider output, not credentials). Request auth is NEVER included.
      const rawAudit = sanitizeForAudit({ httpStatus: res.status, response: json });
      return { normalized, rawAudit };
    } catch (e) {
      const latencyMs = Date.now() - t0;
      const msg = redactBenchSecrets(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      const normalized: NormalizedResult = {
        url,
        provider: this.name,
        success: false,
        markdown: "",
        cleanText: "",
        metadata: {},
        links: [],
        tables: { count: 0, rows: 0 },
        botChallenge: false,
        extractionMode: "api",
        renderUsed: false,
        proxyUsed: false,
        latencyMs,
        estimatedCostUsd: 0,
        errorClass: e instanceof Error && e.name === "TimeoutError" ? "timeout" : "exception",
        errorMessageRedacted: msg,
      };
      return { normalized, rawAudit: { thrown: msg } };
    }
  }
}
