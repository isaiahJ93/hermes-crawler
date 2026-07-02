/**
 * Hermes arm — runs a URL through our own scrapeUrl() pipeline in-process.
 *
 * Equivalence notes (documented, not hidden):
 *  - Hermes keeps its normal escalation behaviour (fetch → render on quality
 *    gate; proxy ladder on block signal) — Firecrawl manages the same concerns
 *    server-side, so BOTH arms run with their native escalation enabled.
 *  - Hermes has NO content cache (the change store records, it does not serve),
 *    so cold and warm runs are identical for this arm. Recorded in run notes.
 *  - Cost: HERMES_COST_PER_PAGE_USD (amortized infra, env) + measured proxy $.
 */
import { scrapeUrl } from "../../src/scrape/scrapeUrl";
import { logger } from "../../src/logger";
import { redactBenchSecrets, sanitizeForAudit } from "./redact";
import { challengeIn, computeSuccess, tableSignal } from "./normalize";
import type { BenchmarkProvider, NormalizedResult, ProviderOutcome, ProviderRunOptions } from "./types";

const quiet = logger.child({ benchArm: "hermes" });

export class HermesProvider implements BenchmarkProvider {
  readonly name = "hermes" as const;

  assertConfigured(): void {
    // In-process — nothing external required beyond the crawler's own config.
    // Render-dependent corpus entries additionally need RENDER_SERVICE_URL; the
    // runner preflights that (checkRenderRoute) rather than failing per-URL.
  }

  async run(url: string, opts: ProviderRunOptions): Promise<ProviderOutcome> {
    const t0 = Date.now();
    try {
      const r = await scrapeUrl(url, { waitFor: opts.waitForMs }, quiet);
      const latencyMs = Date.now() - t0;
      const d = r.diagnostics;
      const markdown = r.cleanedMarkdown ?? "";
      const cleanText = r.cleanedText ?? "";
      const botChallenge = r.metadata["botChallenge"] === true || challengeIn(markdown, cleanText);

      const perPage = Number(process.env.HERMES_COST_PER_PAGE_USD ?? "0");
      const fb = r.provenance.fallback;
      const fallbackAssisted = r.provenance.providerUsed === "firecrawl";
      const fallbackCostUsd = fb?.costUsd ?? 0;
      // Native compute cost always applies; fallback provider spend is added when used.
      const estimatedCostUsd = perPage + (d?.estimatedProxyCostUsd ?? 0) + fallbackCostUsd;

      const normalized: NormalizedResult = {
        url,
        provider: this.name,
        success: false, // set below via the shared rule
        statusCode: r.provenance.httpStatus,
        finalUrl: r.provenance.finalUrl ?? r.canonicalUrl,
        markdown,
        cleanText,
        metadata: sanitizeForAudit(r.metadata) as Record<string, unknown>,
        links: r.extractedLinks ?? [],
        tables: tableSignal(markdown),
        documentStatus: r.documentStatus,
        botChallenge,
        extractionMode: r.extractionMethod,
        renderUsed: r.rendered,
        proxyUsed: (d?.proxyMode ?? "none") !== "none",
        latencyMs,
        bytesTransferred: d?.bytesTransferred,
        estimatedCostUsd,
        errorClass: r.status === "failed" ? (r.error?.code ?? "failed") : undefined,
        errorMessageRedacted: r.error ? redactBenchSecrets(r.error.message ?? r.error.code) : undefined,
        providerUsed: r.provenance.providerUsed ?? "hermes",
        fallbackAssisted,
        fallbackCostUsd,
      };
      normalized.success = computeSuccess(normalized);

      // Raw audit: the ScrapeResult minus bulky duplicates, fully sanitized.
      const rawAudit = sanitizeForAudit({ ...r, cleanedMarkdown: undefined, cleanedText: undefined });
      return { normalized, rawAudit };
    } catch (e) {
      const latencyMs = Date.now() - t0;
      const msg = redactBenchSecrets(e instanceof Error ? e.message : String(e));
      const errorClass = e instanceof Error && "code" in e && typeof (e as { code?: unknown }).code === "string"
        ? (e as { code: string }).code
        : "exception";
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
        extractionMode: "unknown",
        renderUsed: false,
        proxyUsed: false,
        latencyMs,
        estimatedCostUsd: Number(process.env.HERMES_COST_PER_PAGE_USD ?? "0"),
        errorClass,
        errorMessageRedacted: msg,
      };
      return { normalized, rawAudit: { thrown: msg, errorClass } };
    }
  }
}
