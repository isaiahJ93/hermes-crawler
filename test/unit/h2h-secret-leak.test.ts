import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { FirecrawlProvider } from "../../bench/h2h/firecrawl-provider";
import { redactBenchSecrets, sanitizeForAudit } from "../../bench/h2h/redact";
import { buildSummary, toCsv, toMarkdown, buildFailureCorpus } from "../../bench/h2h/report";
import type { RowRecord, RunMeta, NormalizedResult } from "../../bench/h2h/types";

/**
 * SECRET-LEAK REGRESSION. The one secret is FIRECRAWL_API_KEY. It must never
 * appear in: normalized results, raw audit, any report artifact, or thrown
 * errors — even when the API echoes the Authorization header back to us or an
 * error message embeds it. We use a distinctive fake key and assert its absence
 * everywhere output leaves memory.
 */
const FAKE_KEY = "fc-DEADBEEFsecretKEY0123456789";

function leaks(obj: unknown): boolean {
  return JSON.stringify(obj).includes(FAKE_KEY) || JSON.stringify(obj).includes("DEADBEEF");
}

describe("h2h secret-leak regression", () => {
  const prev = process.env.FIRECRAWL_API_KEY;
  beforeEach(() => { process.env.FIRECRAWL_API_KEY = FAKE_KEY; });
  afterEach(() => { if (prev === undefined) delete process.env.FIRECRAWL_API_KEY; else process.env.FIRECRAWL_API_KEY = prev; });

  it("redactBenchSecrets scrubs the live key AND any fc-shaped/Bearer token", () => {
    const s = `auth used ${FAKE_KEY} and Authorization: Bearer ${FAKE_KEY} plus fc-otherTOKEN12345`;
    const out = redactBenchSecrets(s);
    expect(out).not.toContain(FAKE_KEY);
    expect(out).not.toContain("fc-otherTOKEN12345");
    // Any surviving "Bearer" must be followed only by the *** placeholder, never a real token char.
    expect(out).not.toMatch(/Bearer\s+[A-Za-z0-9]/);
  });

  it("sanitizeForAudit drops authorization fields and scrubs nested strings", () => {
    const raw = {
      request: { headers: { Authorization: `Bearer ${FAKE_KEY}`, "x-api-key": FAKE_KEY } },
      echo: `we saw ${FAKE_KEY}`,
      nested: [{ apikey: FAKE_KEY, note: `token ${FAKE_KEY}` }],
    };
    const clean = sanitizeForAudit(raw);
    expect(leaks(clean)).toBe(false);
  });

  it("FirecrawlProvider never leaks the key even when the API echoes it back", async () => {
    // A malicious/naive endpoint that reflects the Authorization header AND embeds the key in an error.
    const echoingFetch = (async (_url: string, init?: RequestInit) => {
      const auth = (init?.headers as Record<string, string>)?.Authorization ?? "";
      const body = JSON.stringify({
        success: false,
        error: `invalid token ${FAKE_KEY}`,
        data: { markdown: "", metadata: { statusCode: 401, echoedAuth: auth } },
      });
      return new Response(body, { status: 401, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;

    const provider = new FirecrawlProvider(echoingFetch);
    const { normalized, rawAudit } = await provider.run("https://example.com/", { cache: "cold" });
    expect(leaks(normalized)).toBe(false);
    expect(leaks(rawAudit)).toBe(false);
    // sanity: the provider did surface an error class, just not the secret
    expect(normalized.errorClass).toContain("firecrawl_");
  });

  it("no report artifact (summary/csv/markdown/failure-corpus) contains the key", async () => {
    // Build a row whose fields deliberately embed the key, to prove the report scrubs.
    const poison = `leaked ${FAKE_KEY} here`;
    const nr = (provider: "hermes" | "firecrawl"): NormalizedResult => ({
      url: "https://example.com/",
      provider,
      success: false,
      statusCode: 401,
      markdown: poison,
      cleanText: poison,
      metadata: { note: poison },
      links: [poison],
      tables: { count: 0, rows: 0 },
      botChallenge: false,
      extractionMode: "api",
      renderUsed: false,
      proxyUsed: false,
      latencyMs: 10,
      estimatedCostUsd: 0,
      errorClass: "firecrawl_401",
      errorMessageRedacted: poison,
    });
    const row: RowRecord = {
      corpusId: "static-example",
      url: "https://example.com/",
      bucket: "static_html",
      category: "random",
      orderFirst: "hermes",
      hermes: { provider: "hermes", attempts: [], final: nr("hermes"), retried: false },
      firecrawl: { provider: "firecrawl", attempts: [], final: nr("firecrawl"), retried: false },
      h2h: "both_fail",
      h2hReason: poison,
    };
    const meta: RunMeta = {
      runId: "test", mode: "cold", phase: "test", startedAt: "2026-07-02T00:00:00Z",
      corpusVersion: "1.0.0", corpusSha256: "abc", crawlerFingerprint: "test", urlCount: 1, notes: [poison],
    };
    const summary = buildSummary(meta, [row]);
    expect(leaks(toMarkdown(summary))).toBe(false);
    expect(leaks(toCsv([row]))).toBe(false);
    expect(leaks(buildFailureCorpus([row]))).toBe(false);
    // summary.json content
    expect(leaks(summary)).toBe(false);
  });
});
