// Move 1 — feed/newsroom discovery fixtures (spec test list).

import { describe, expect, it } from "vitest";
import {
  classifyCandidate, discoverFeeds, mineCandidatesFromHtml, mineRobotsSitemaps,
} from "../../../src/leads/discovery/feeds";
import { fixtureSearchProvider, makeBudgetedSearch } from "../../../src/leads/discovery/search";
import type { AcquiredEvidence } from "../../../src/intel/pipelines";
import type { ResearchSource } from "../../../src/leads/registry/types";

const NOW = "2026-07-04T03:00:00.000Z";

function mockAcquire(pages: Record<string, Partial<AcquiredEvidence>>) {
  return async (url: string): Promise<AcquiredEvidence> => {
    const page = pages[url];
    if (!page) return { url, botChallenge: false, httpStatus: 404, extractionRoute: "none", crawlTimestamp: NOW };
    return { url, botChallenge: false, httpStatus: 200, extractionRoute: "fetch", crawlTimestamp: NOW, ...page };
  };
}

const RSS = (dates: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${dates
  .map((d, i) => `<item><title>Story ${i}</title><link>https://pub.test/a${i}</link><pubDate>${d}</pubDate></item>`)
  .join("")}</channel></rss>`;

const sourceOf = (over: Partial<ResearchSource>): ResearchSource => ({
  sourceId: "src.news.test", name: "Test Pub", sourceType: "news_publisher",
  authority: "reputable_secondary", geographies: ["AE"], sectors: ["business"],
  entityTypes: ["company"], opportunityTypes: [], accessMethod: "rss",
  baseUrl: "https://pub.test", loginRequired: false, enabled: true,
  knownLimitations: [], provenancePolicy: "SECONDARY", ...over,
});

describe("feed candidate mining", () => {
  it("mines link rel=alternate and feed-ish/newsroom anchors", () => {
    const html = `<html><head>
      <link rel="alternate" type="application/rss+xml" href="/feeds/news.xml">
      </head><body>
      <a href="/rss">RSS</a>
      <a href="/media-centre/press-releases">Press releases</a>
      <a href="/about">About us</a>
      </body></html>`;
    const found = mineCandidatesFromHtml(html, "https://pub.test/");
    const urls = found.map((c) => c.url);
    expect(urls).toContain("https://pub.test/feeds/news.xml");
    expect(urls).toContain("https://pub.test/rss");
    expect(urls).toContain("https://pub.test/media-centre/press-releases");
    expect(urls).not.toContain("https://pub.test/about");
    expect(found.find((c) => c.url.endsWith("news.xml"))!.discoveredVia).toBe("link_rel_alternate");
  });

  it("mines robots.txt Sitemap lines", () => {
    const robots = "User-agent: *\nDisallow: /admin\nSitemap: https://pub.test/sitemap_index.xml\nsitemap: /news-sitemap.xml";
    const found = mineRobotsSitemaps(robots, "https://pub.test");
    expect(found.map((c) => c.url)).toEqual([
      "https://pub.test/sitemap_index.xml",
      "https://pub.test/news-sitemap.xml",
    ]);
  });
});

describe("candidate classification", () => {
  const fresh = ["Thu, 02 Jul 2026 10:00:00 GMT", "Wed, 01 Jul 2026 10:00:00 GMT", "Tue, 30 Jun 2026 10:00:00 GMT"];

  it("classifies a live RSS feed with cadence and freshness", async () => {
    const acquire = mockAcquire({ "https://pub.test/rss": { xml: RSS(fresh) } });
    const r = await classifyCandidate({ url: "https://pub.test/rss", discoveredVia: "anchor_text" }, acquire, NOW);
    expect(r.class).toBe("valid_feed");
    expect(r.itemCount).toBe(3);
    expect(r.cadenceGuess).toBe("daily");
  });

  it("marks an old feed stale, never fresh (no invented dates)", async () => {
    const acquire = mockAcquire({ "https://pub.test/rss": { xml: RSS(["Mon, 05 Jan 2026 10:00:00 GMT"]) } });
    const r = await classifyCandidate({ url: "https://pub.test/rss", discoveredVia: "anchor_text" }, acquire, NOW);
    expect(r.class).toBe("stale");
  });

  it("classifies malformed XML honestly", async () => {
    const acquire = mockAcquire({ "https://pub.test/rss": { xml: "<?xml version='1.0'?><rss><channel></channel></rss>" } });
    const r = await classifyCandidate({ url: "https://pub.test/rss", discoveredVia: "anchor_text" }, acquire, NOW);
    expect(r.class).toBe("malformed");
  });

  it("classifies blocked and login-required distinctly", async () => {
    const blocked = mockAcquire({ "https://pub.test/rss": { httpStatus: 403 } });
    expect((await classifyCandidate({ url: "https://pub.test/rss", discoveredVia: "common_path" }, blocked, NOW)).class).toBe("blocked");
    const login = mockAcquire({ "https://pub.test/rss": { httpStatus: 401 } });
    expect((await classifyCandidate({ url: "https://pub.test/rss", discoveredVia: "common_path" }, login, NOW)).class).toBe("login_required");
  });

  it("newsroom HTML index becomes a crawl fallback when it links dated articles", async () => {
    const html = `<html><body>
      <a href="/news/2026/adnoc-awards-contract">ADNOC awards contract</a>
      <a href="/news/2026/project-launch">Project launch</a>
      <a href="/press-release/new-facility-2026">New facility</a>
      </body></html>`;
    const acquire = mockAcquire({ "https://pub.test/media-centre": { html } });
    const r = await classifyCandidate({ url: "https://pub.test/media-centre", discoveredVia: "seed_discovery_url" }, acquire, NOW);
    expect(r.class).toBe("newsroom_crawl");
    expect(r.itemCount).toBeGreaterThanOrEqual(3);
  });

  it("detects Arabic-language feeds", async () => {
    const arabic = `<?xml version="1.0"?><rss version="2.0"><channel><title>أخبار</title>
      <item><title>مناقصة جديدة للبنية التحتية</title><link>https://pub.test/ar1</link><pubDate>Thu, 02 Jul 2026 10:00:00 GMT</pubDate></item>
      <item><title>ترسية عقد</title><link>https://pub.test/ar2</link><pubDate>Wed, 01 Jul 2026 10:00:00 GMT</pubDate></item>
      </channel></rss>`;
    const acquire = mockAcquire({ "https://pub.test/rss": { xml: arabic } });
    const r = await classifyCandidate({ url: "https://pub.test/rss", discoveredVia: "anchor_text" }, acquire, NOW);
    expect(r.language).toBe("ar");
  });
});

describe("end-to-end feed discovery", () => {
  it("discovers via base-page link tag, classifies, and reports working feeds", async () => {
    const acquire = mockAcquire({
      "https://pub.test": { html: `<link rel="alternate" type="application/rss+xml" href="/feeds/latest.xml">` },
      "https://pub.test/robots.txt": { articleBody: "Sitemap: https://pub.test/news-sitemap.xml" },
      "https://pub.test/feeds/latest.xml": { xml: RSS(["Thu, 02 Jul 2026 10:00:00 GMT", "Wed, 01 Jul 2026 09:00:00 GMT", "Tue, 30 Jun 2026 08:00:00 GMT"]) },
    });
    const r = await discoverFeeds(sourceOf({}), acquire, NOW);
    expect(r.outcome).toBe("valid_feed");
    expect(r.working.map((w) => w.url)).toContain("https://pub.test/feeds/latest.xml");
  });

  it("no-feed-found honesty: nothing works ⇒ no_feed_found, nothing saved as working", async () => {
    const acquire = mockAcquire({ "https://pub.test": { html: "<html><body>hello</body></html>" } });
    const r = await discoverFeeds(sourceOf({}), acquire, NOW);
    expect(r.outcome).toBe("no_feed_found");
    expect(r.working).toHaveLength(0);
  });
});

describe("D2 budgeted search discipline", () => {
  it("caps queries, dedupes URLs, and logs provenance", async () => {
    const provider = fixtureSearchProvider({
      "adnoc press releases": [
        { url: "https://www.adnoc.ae/en/news-and-media", title: "ADNOC news", engine: "fixture" },
        { url: "https://www.adnoc.ae/en/news-and-media", title: "dup", engine: "fixture" },
      ],
      "dewa media": [{ url: "https://www.dewa.gov.ae/en/about-us/media-publications", engine: "fixture" }],
    });
    const search = makeBudgetedSearch(provider, { maxQueriesPerMission: 2, maxResultsPerQuery: 5 }, () => NOW);
    const r1 = await search.search("adnoc press releases");
    expect(r1.pointers).toHaveLength(1); // deduped
    await search.search("dewa media");
    const r3 = await search.search("a third query");
    expect(r3.available).toBe(false); // budget exhausted
    expect(search.provenanceLog).toHaveLength(2);
    expect(search.provenanceLog[0]).toMatchObject({ query: "adnoc press releases", rank: 1, discoveredAt: NOW });
    // cache: repeating a spent query still answers without new budget
    const cached = await search.search("adnoc press releases");
    expect(cached.pointers).toHaveLength(1);
  });
});
