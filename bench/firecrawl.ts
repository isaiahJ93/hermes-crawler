import type { ExtractionSample } from "./metrics";

/**
 * Cloud Firecrawl benchmark arm — the COMMERCIAL comparison (paid product with
 * fire-engine + managed proxies). Endpoint + key are env-supplied:
 *   FIRECRAWL_API_KEY         (required)
 *   FIRECRAWL_API_URL         (default https://api.firecrawl.dev)
 *   FIRECRAWL_CREDITS_PER_PAGE (assumed credits/scrape if the API omits it; default 1)
 * Fails LOUDLY if the key is absent — never silently skipped.
 */
export function firecrawlConfigured(): boolean {
  return !!process.env.FIRECRAWL_API_KEY;
}

export function assertFirecrawlEnv(): void {
  if (!process.env.FIRECRAWL_API_KEY) {
    throw new Error(
      "Cloud Firecrawl arm requires FIRECRAWL_API_KEY. This is the paid product comparison and " +
        "cannot run without it. On the real host set:\n" +
        "  FIRECRAWL_API_KEY=fc-...            (required)\n" +
        "  FIRECRAWL_API_URL=https://api.firecrawl.dev   (optional)\n" +
        "  FIRECRAWL_CREDITS_PER_PAGE=1        (optional, for cost/page)\n" +
        "  FIRECRAWL_USD_PER_CREDIT=0.00083    (optional, your plan's $/credit)",
    );
  }
}

export async function sampleFirecrawl(url: string): Promise<ExtractionSample> {
  assertFirecrawlEnv();
  const base = process.env.FIRECRAWL_API_URL ?? "https://api.firecrawl.dev";
  const assumedCredits = Number(process.env.FIRECRAWL_CREDITS_PER_PAGE ?? "1");
  const t0 = Date.now();
  try {
    const res = await fetch(`${base}/v1/scrape`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
      },
      body: JSON.stringify({ url, formats: ["markdown"] }),
      signal: AbortSignal.timeout(60000),
    });
    const json = (await res.json()) as {
      success?: boolean;
      data?: { markdown?: string; metadata?: { statusCode?: number; creditsUsed?: number } };
      error?: string;
    };
    const md = json.data?.markdown ?? "";
    const credits = json.data?.metadata?.creditsUsed ?? assumedCredits;
    return {
      arm: "firecrawl",
      url,
      ok: res.ok && json.success !== false && md.length > 0,
      httpStatus: json.data?.metadata?.statusCode ?? res.status,
      markdown: md,
      creditsUsed: credits,
      ms: Date.now() - t0,
      error: json.error,
    };
  } catch (e) {
    return { arm: "firecrawl", url, ok: false, markdown: "", ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) };
  }
}
