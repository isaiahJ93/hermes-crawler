import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { logger } from "../src/logger";
import type { ExtractionSample } from "./metrics";

const quiet = logger.child({ benchArm: "hermes" });

/** Run a URL through OUR pipeline and normalize to a comparable sample. */
export async function sampleOurs(url: string): Promise<ExtractionSample> {
  const t0 = Date.now();
  try {
    const r = await scrapeUrl(url, {}, quiet);
    const d = r.diagnostics;
    return {
      arm: "hermes",
      url,
      ok: r.status !== "failed",
      status: r.status,
      httpStatus: r.provenance.httpStatus,
      markdown: r.cleanedMarkdown ?? "",
      rendered: r.rendered,
      method: r.extractionMethod,
      ms: Date.now() - t0,
      error: r.error?.code,
      bytesTransferred: d?.bytesTransferred,
      retries: d?.retryCount,
      browserRequired: d ? d.renderMode !== "none" : r.rendered,
      proxyRequired: d ? d.proxyMode !== "none" : undefined,
      proxyMode: d?.proxyMode,
    };
  } catch (e) {
    return { arm: "hermes", url, ok: false, markdown: "", ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) };
  }
}
