import { describe, it, expect } from "vitest";
import { mapDomain } from "../../src/discovery/map";
import { crawlDomain } from "../../src/crawl/crawl";
import { logger } from "../../src/logger";

/**
 * Network smoke for map + crawl on a real crawlable domain (static — no render
 * needed). Bounded small so it stays fast and polite.
 */
const quiet = logger.child({ smoke: "crawl" });
const SEED = "https://books.toscrape.com/";
const host = "books.toscrape.com";

describe("map + crawl — real domain, scoped", () => {
  it("map discovers in-scope URLs", async () => {
    const r = await mapDomain(SEED, { limit: 20 }, quiet);
    expect(r.urls.length).toBeGreaterThan(5);
    for (const u of r.urls) expect(new URL(u).hostname).toBe(host);
  });

  it("crawl stays in scope, rate-limited, and change-tracks", async () => {
    const r = await crawlDomain(SEED, { limit: 3, maxDepth: 1, minIntervalMs: 200 }, quiet);
    expect(r.scopeHost).toBe(host);
    expect(r.pages.length).toBeGreaterThan(0);
    expect(r.pages.length).toBeLessThanOrEqual(3);
    for (const p of r.pages) {
      expect(new URL(p.sourceUrl).hostname).toBe(host);
      expect(p.changeStatus).toBeDefined(); // tracked
    }
    expect(r.stats.attempted).toBe(r.pages.length);
    expect(r.stats.discovered).toBeGreaterThan(0);
  });
});
