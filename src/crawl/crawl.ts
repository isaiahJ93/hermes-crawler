import { scrapeUrl } from "../scrape/scrapeUrl";
import { recordAndDiff } from "../changes/detect";
import { recordDiagnostics } from "../diagnostics/store";
import { mapDomain } from "../discovery/map";
import { getRobots } from "../discovery/robots";
import { DomainRateLimiter } from "../ratelimit/domainLimiter";
import { scopeFromSeed, inScope, normalizeUrl, dedupeKey } from "../discovery/urlScope";
import { logger } from "../logger";
import type { Logger } from "../logger";
import type { ScrapeOptions, ScrapeResult } from "../types";

export interface CrawlOptions {
  limit?: number; // max pages to scrape
  maxDepth?: number; // link-follow depth from the seed
  includeSubdomains?: boolean;
  includePaths?: string[];
  excludePaths?: string[];
  minIntervalMs?: number; // per-domain politeness floor
  useSitemap?: boolean; // seed the frontier from sitemaps (default true)
  respectRobots?: boolean; // default true
  trackChanges?: boolean; // default true
  scrapeOptions?: ScrapeOptions;
}

export interface CrawlStats {
  attempted: number;
  succeeded: number;
  partial: number;
  failed: number;
  rendered: number;
  skippedRobots: number;
  discovered: number;
  limitHit: boolean;
  maxDepthReached: number;
}

export interface CrawlResult {
  seed: string;
  scopeHost: string;
  pages: ScrapeResult[];
  stats: CrawlStats;
}

/** Recursive crawl bounded to the seed's domain (per your seeding model). */
export async function crawlDomain(
  seed: string,
  opts: CrawlOptions = {},
  log: Logger = logger,
): Promise<CrawlResult> {
  const limit = opts.limit ?? 20;
  const maxDepth = opts.maxDepth ?? 2;
  const respectRobots = opts.respectRobots ?? true;
  const trackChanges = opts.trackChanges ?? true;
  const limiter = new DomainRateLimiter(opts.minIntervalMs ?? 1000);

  const scope = scopeFromSeed(seed, opts);
  const normSeed = normalizeUrl(seed);
  const empty: CrawlResult = {
    seed,
    scopeHost: scope?.rootHost ?? "",
    pages: [],
    stats: { attempted: 0, succeeded: 0, partial: 0, failed: 0, rendered: 0, skippedRobots: 0, discovered: 0, limitHit: false, maxDepthReached: 0 },
  };
  if (!scope || !normSeed) return empty;

  const l = log.child({ crawl: scope.rootHost });
  const robots = await getRobots(normSeed, l);

  const seen = new Set<string>();
  const frontier: { url: string; depth: number }[] = [];
  const enqueue = (url: string, depth: number): void => {
    const n = normalizeUrl(url);
    if (!n || !inScope(n, scope)) return;
    const key = dedupeKey(n);
    if (seen.has(key)) return;
    seen.add(key);
    frontier.push({ url: n, depth });
  };

  enqueue(normSeed, 0);
  if (opts.useSitemap ?? true) {
    const mapped = await mapDomain(normSeed, {
      limit: Math.max(limit * 4, 200),
      includeSubdomains: opts.includeSubdomains,
      includePaths: opts.includePaths,
      excludePaths: opts.excludePaths,
      discoverLinks: false,
      respectRobots,
    }, l);
    for (const u of mapped.urls) enqueue(u, 0);
  }

  const stats: CrawlStats = { ...empty.stats };
  const pages: ScrapeResult[] = [];

  while (frontier.length > 0 && pages.length < limit) {
    const { url, depth } = frontier.shift()!;
    stats.maxDepthReached = Math.max(stats.maxDepthReached, depth);

    if (respectRobots && !robots.isAllowed(url)) {
      stats.skippedRobots++;
      continue;
    }

    await limiter.acquire(url, robots.crawlDelayMs);
    stats.attempted++;
    let result = await scrapeUrl(url, opts.scrapeOptions ?? {}, l);
    if (trackChanges) {
      try {
        result = await recordAndDiff(result);
      } catch (e) {
        l.warn("change tracking failed (continuing)", { error: e instanceof Error ? e.message : String(e) });
      }
    }
    try {
      await recordDiagnostics(result);
    } catch (e) {
      l.warn("diagnostics persist failed (continuing)", { error: e instanceof Error ? e.message : String(e) });
    }
    pages.push(result);

    if (result.status === "success") stats.succeeded++;
    else if (result.status === "partial") stats.partial++;
    else stats.failed++;
    if (result.rendered) stats.rendered++;

    if (depth < maxDepth && pages.length < limit) {
      for (const link of result.extractedLinks) {
        const before = seen.size;
        enqueue(link, depth + 1);
        if (seen.size > before) stats.discovered++;
      }
    }
  }

  stats.limitHit = frontier.length > 0 && pages.length >= limit;
  l.info("crawl complete", { pages: pages.length, ...stats });
  return { seed: normSeed, scopeHost: scope.rootHost, pages, stats };
}
