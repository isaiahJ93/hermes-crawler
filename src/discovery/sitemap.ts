import { gunzipSync } from "node:zlib";
import { parseStringPromise } from "xml2js";
import { rawFetch } from "../scrape/engines/fetch";
import { logger } from "../logger";
import type { Logger } from "../logger";

/**
 * Sitemap discovery: fetch and parse sitemap.xml / sitemap indexes (incl. .gz),
 * recursing indexes up to bounded limits. Returns the discovered page URLs.
 */
const MAX_SITEMAPS = 25;
const MAX_URLS = 5000;
const SITEMAP_MAX_BYTES = 20 * 1024 * 1024;

function decodeSitemapBody(bytes: Buffer, url: string, contentType?: string): string {
  const isGz = url.toLowerCase().endsWith(".gz") || (contentType ?? "").includes("gzip");
  const buf = isGz ? gunzipSync(bytes) : bytes;
  return buf.toString("utf8");
}

/** Parse one sitemap document → { urls, childSitemaps }. */
async function parseOne(xml: string): Promise<{ urls: string[]; children: string[] }> {
  const doc = await parseStringPromise(xml, { explicitArray: true, trim: true });
  const urls: string[] = [];
  const children: string[] = [];

  if (doc?.urlset?.url) {
    for (const entry of doc.urlset.url) {
      const loc = entry?.loc?.[0];
      if (typeof loc === "string" && loc.trim()) urls.push(loc.trim());
    }
  }
  if (doc?.sitemapindex?.sitemap) {
    for (const entry of doc.sitemapindex.sitemap) {
      const loc = entry?.loc?.[0];
      if (typeof loc === "string" && loc.trim()) children.push(loc.trim());
    }
  }
  return { urls, children };
}

/** Discover page URLs from one or more seed sitemap URLs. Bounded + dedup'd. */
export async function fetchSitemaps(
  seeds: string[],
  log: Logger = logger,
): Promise<string[]> {
  const seen = new Set<string>();
  const out = new Set<string>();
  const queue = [...new Set(seeds)];
  let processed = 0;

  while (queue.length > 0 && processed < MAX_SITEMAPS && out.size < MAX_URLS) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    processed++;
    try {
      const raw = await rawFetch(sm, {}, SITEMAP_MAX_BYTES);
      if (raw.statusCode < 200 || raw.statusCode >= 300) continue;
      const xml = decodeSitemapBody(raw.bytes, sm, raw.contentType);
      const { urls, children } = await parseOne(xml);
      for (const u of urls) {
        out.add(u);
        if (out.size >= MAX_URLS) break;
      }
      for (const c of children) {
        if (!seen.has(c) && processed + queue.length < MAX_SITEMAPS) queue.push(c);
      }
    } catch (e) {
      log.debug("sitemap fetch/parse failed", { sitemap: sm, error: e instanceof Error ? e.message : String(e) });
    }
  }

  if (out.size >= MAX_URLS || processed >= MAX_SITEMAPS) {
    log.info("sitemap discovery hit a cap", { urls: out.size, sitemapsProcessed: processed, cappedUrls: MAX_URLS, cappedSitemaps: MAX_SITEMAPS });
  }
  return [...out];
}
