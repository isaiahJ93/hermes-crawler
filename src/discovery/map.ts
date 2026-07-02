import { rawFetch, decodeHtml } from "../scrape/engines/fetch";
import { extractLinks } from "../vendor/firecrawl/extract-links";
import { getRobots } from "./robots";
import { fetchSitemaps } from "./sitemap";
import { scopeFromSeed, inScope, normalizeUrl, dedupeKey } from "./urlScope";
import { logger } from "../logger";
import type { Logger } from "../logger";

export interface MapOptions {
  limit?: number;
  includeSubdomains?: boolean;
  includePaths?: string[];
  excludePaths?: string[];
  /** Also pull in-scope links from the seed page (default true). */
  discoverLinks?: boolean;
  /** Honour robots.txt disallow when listing (default true). */
  respectRobots?: boolean;
}

export interface MapResult {
  seed: string;
  urls: string[];
  counts: { fromSitemap: number; fromLinks: number; total: number };
  robotsSitemaps: string[];
  limitHit: boolean;
}

/**
 * Enumerate in-scope URLs for a Hermes-supplied domain via sitemap + link
 * discovery. Self-hosted map has no fire-engine search / web-index, so this is
 * the sitemap-and-links path (per ARCHITECTURE_MAP §3).
 */
export async function mapDomain(
  seed: string,
  opts: MapOptions = {},
  log: Logger = logger,
): Promise<MapResult> {
  const limit = opts.limit ?? 100;
  const scope = scopeFromSeed(seed, opts);
  const normSeed = normalizeUrl(seed);
  if (!scope || !normSeed) {
    return { seed, urls: [], counts: { fromSitemap: 0, fromLinks: 0, total: 0 }, robotsSitemaps: [], limitHit: false };
  }
  const l = log.child({ map: scope.rootHost });

  const robots = await getRobots(normSeed, l);
  const origin = new URL(normSeed).origin;
  const respectRobots = opts.respectRobots ?? true;

  // 1) sitemaps: robots-declared + conventional location
  const sitemapSeeds = [...new Set([...robots.sitemaps, origin + "/sitemap.xml"])];
  const sitemapUrls = await fetchSitemaps(sitemapSeeds, l);

  // 2) shallow link discovery from the seed page (for sitemap-less sites)
  let linkUrls: string[] = [];
  if (opts.discoverLinks ?? true) {
    try {
      const raw = await rawFetch(normSeed, {}, 10 * 1024 * 1024);
      if (raw.statusCode >= 200 && raw.statusCode < 400 && (raw.contentType ?? "").includes("html")) {
        linkUrls = extractLinks(decodeHtml(raw), raw.finalUrl);
      }
    } catch (e) {
      l.debug("map link discovery failed", { error: e instanceof Error ? e.message : String(e) });
    }
  }

  // merge, scope-filter, dedupe, robots-filter, cap
  const seenKeys = new Set<string>();
  const result: string[] = [];
  let fromSitemap = 0;
  let fromLinks = 0;
  let limitHit = false;

  const consider = (url: string, source: "sitemap" | "links"): void => {
    if (result.length >= limit) {
      limitHit = true;
      return;
    }
    const n = normalizeUrl(url);
    if (!n || !inScope(n, scope)) return;
    if (respectRobots && !robots.isAllowed(n)) return;
    const key = dedupeKey(n);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    result.push(n);
    if (source === "sitemap") fromSitemap++;
    else fromLinks++;
  };

  // seed first, then sitemap URLs, then link URLs
  consider(normSeed, "links");
  for (const u of sitemapUrls) consider(u, "sitemap");
  for (const u of linkUrls) consider(u, "links");

  l.info("map complete", { total: result.length, fromSitemap, fromLinks, limitHit });
  return {
    seed: normSeed,
    urls: result,
    counts: { fromSitemap, fromLinks, total: result.length },
    robotsSitemaps: robots.sitemaps,
    limitHit,
  };
}
