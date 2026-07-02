import robotsParser from "robots-parser";
import { rawFetch, decodeHtml } from "../scrape/engines/fetch";
import { logger } from "../logger";
import type { Logger } from "../logger";

/**
 * robots.txt fetch + parse, cached per-origin. Used to (a) honour allow/deny,
 * (b) read crawl-delay, and (c) discover sitemap URLs. Fetching goes through the
 * SSRF-guarded rawFetch path.
 */
export const HERMES_UA = "HermesCrawler";

export interface RobotsInfo {
  isAllowed(url: string): boolean;
  crawlDelayMs: number | undefined;
  sitemaps: string[];
}

const cache = new Map<string, RobotsInfo>();

function permissive(): RobotsInfo {
  return { isAllowed: () => true, crawlDelayMs: undefined, sitemaps: [] };
}

export async function getRobots(seedUrl: string, log: Logger = logger): Promise<RobotsInfo> {
  let origin: string;
  try {
    origin = new URL(seedUrl).origin;
  } catch {
    return permissive();
  }
  const cached = cache.get(origin);
  if (cached) return cached;

  const robotsUrl = origin + "/robots.txt";
  let info: RobotsInfo;
  try {
    const raw = await rawFetch(robotsUrl, {}, 512 * 1024);
    if (raw.statusCode >= 200 && raw.statusCode < 300) {
      const body = decodeHtml(raw);
      const parsed = robotsParser(robotsUrl, body);
      const delaySec = parsed.getCrawlDelay(HERMES_UA);
      info = {
        isAllowed: (url: string) => parsed.isAllowed(url, HERMES_UA) !== false,
        crawlDelayMs: delaySec !== undefined ? Math.round(delaySec * 1000) : undefined,
        sitemaps: parsed.getSitemaps(),
      };
    } else {
      // 4xx/5xx robots ⇒ treat as allow-all (common convention).
      info = permissive();
    }
  } catch (e) {
    log.debug("robots fetch failed; treating as permissive", {
      origin,
      error: e instanceof Error ? e.message : String(e),
    });
    info = permissive();
  }
  cache.set(origin, info);
  return info;
}

/** Test/ops helper. */
export function _clearRobotsCache(): void {
  cache.clear();
}
