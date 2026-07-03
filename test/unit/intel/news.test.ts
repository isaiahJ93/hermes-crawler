import { describe, it, expect } from "vitest";
import { discoverFromXml, dedupeDiscovered, normalizeUrl } from "../../../src/intel/news/discovery";
import { extractNewsArticle, resolveCanonical, timestampCandidates, classifyPaywall } from "../../../src/intel/news/article";
import { clusterStories } from "../../../src/intel/news/cluster";
import { load } from "cheerio";
import type { NewsArticle } from "../../../src/intel/types";

const AT = "2026-07-03T00:00:00Z";

describe("news discovery (WS1)", () => {
  it("parses RSS items with titles + dates", async () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>Pub</title>
      <item><title>Contract awarded to Acme</title><link>https://pub.example/a/1</link><pubDate>Wed, 02 Jul 2026 10:00:00 GMT</pubDate></item>
      <item><title>Tender announced</title><link>https://pub.example/a/2</link><pubDate>Wed, 02 Jul 2026 11:00:00 GMT</pubDate></item>
      </channel></rss>`;
    const { items } = await discoverFromXml({ xml, sourceUrl: "https://pub.example/rss", discoveredAt: AT, publisher: "Pub" });
    expect(items.length).toBe(2);
    expect(items[0]?.discoveryMethod).toBe("rss");
    expect(items[0]?.suppliedTitle).toBe("Contract awarded to Acme");
    expect(items[0]?.suppliedPublishedAt).toBe("2026-07-02T10:00:00.000Z");
  });

  it("parses a news sitemap with news:publication_date + sitemap index", async () => {
    const news = `<?xml version="1.0"?><urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
      <url><loc>https://pub.example/story-x</loc><news:news><news:publication><news:name>Pub</news:name></news:publication>
      <news:publication_date>2026-07-02T09:00:00Z</news:publication_date><news:title>Story X</news:title></news:news></url></urlset>`;
    const r = await discoverFromXml({ xml: news, sourceUrl: "https://pub.example/news-sitemap.xml", discoveredAt: AT });
    expect(r.items[0]?.discoveryMethod).toBe("news_sitemap");
    expect(r.items[0]?.crawlPriority).toBe(8);
    const idx = `<?xml version="1.0"?><sitemapindex><sitemap><loc>https://pub.example/sm1.xml</loc></sitemap></sitemapindex>`;
    const r2 = await discoverFromXml({ xml: idx, sourceUrl: "https://pub.example/sitemap.xml", discoveredAt: AT });
    expect(r2.nestedSitemaps).toEqual(["https://pub.example/sm1.xml"]);
  });

  it("dedupes feed/AMP/tracking variants of one article", () => {
    const items = [
      { discoveredUrl: "https://pub.example/a/1?utm_source=rss", sourceFeedOrSitemap: "f", discoveryMethod: "rss" as const, discoveredAt: AT, canonicalCandidate: "https://pub.example/a/1?utm_source=rss", crawlPriority: 5 },
      { discoveredUrl: "https://www.pub.example/a/1/amp", sourceFeedOrSitemap: "s", discoveryMethod: "news_sitemap" as const, discoveredAt: AT, canonicalCandidate: "https://www.pub.example/a/1/amp", crawlPriority: 8 },
    ];
    const { unique, foldedCount } = dedupeDiscovered(items);
    expect(unique.length).toBe(1);
    expect(foldedCount).toBe(1);
    expect(unique[0]?.crawlPriority).toBe(8); // kept the higher-priority variant
  });

  it("normalizeUrl strips tracking params + AMP + www", () => {
    expect(normalizeUrl("https://www.pub.example/a/1/amp?utm_source=x&id=7#top")).toBe("https://pub.example/a/1?id=7");
  });
});

describe("news article extraction (WS2/3/4)", () => {
  const jsonld = (o: object) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

  it("resolves canonical from rel=canonical over og:url", () => {
    const $ = load(`<link rel="canonical" href="https://pub.example/canon"><meta property="og:url" content="https://pub.example/other">`);
    expect(resolveCanonical($, [], "https://pub.example/x").canonicalUrl).toBe("https://pub.example/canon");
  });

  it("collects timestamp candidates with confidence, never silently guessing", () => {
    const html = `<html>${jsonld({ "@type": "NewsArticle", datePublished: "2026-07-02T08:00:00Z" })}<time datetime="2026-07-02T07:00:00Z" pubdate></time></html>`;
    const $ = load(html);
    const cands = timestampCandidates($, [{ "@type": "NewsArticle", datePublished: "2026-07-02T08:00:00Z" }], "published");
    expect(cands[0]?.source).toBe("jsonld:datePublished");
    expect(cands[0]?.confidence).toBeGreaterThanOrEqual(0.9);
    expect(cands.length).toBeGreaterThanOrEqual(2); // jsonld + time
  });

  it("classifies a headline + subscribe prompt as a paywall, NOT a full article", () => {
    const $ = load("<html><body>x</body></html>");
    const bodyMetered = "Full lead paragraph with real reporting. ".repeat(30) + " Subscribe to continue reading.";
    expect(classifyPaywall($, [], bodyMetered, false)).toBe("metered_preview");
    const bodyHard = "Headline only. Subscribe to read the rest.";
    expect(classifyPaywall($, [{ "@type": "Article", isAccessibleForFree: false }], bodyHard, false)).toBe("hard_paywall");
    expect(classifyPaywall($, [], "anything", true)).toBe("bot_wall");
  });

  it("produces a typed NewsArticle with provenance and evidence-anchored fields", () => {
    const html = `<html lang="en"><head><title>t</title>
      ${jsonld({ "@type": "NewsArticle", headline: "Acme wins $50m contract", datePublished: "2026-07-02T08:00:00Z", author: { name: "Jane Doe" }, mainEntityOfPage: "https://pub.example/acme-contract" })}
      </head><body><article><h1>Acme wins $50m contract</h1><p>Body.</p><a href="https://other.example/report">source</a></article></body></html>`;
    const a = extractNewsArticle({ html, sourceUrl: "https://pub.example/acme-contract?utm_source=rss", articleBody: "Full body paragraph. ".repeat(40), crawlTimestamp: AT, extractionRoute: "render", publisher: "Pub" });
    expect(a.headline).toBe("Acme wins $50m contract");
    expect(a.canonicalUrl).toBe("https://pub.example/acme-contract");
    expect(a.publishedAt).toBe("2026-07-02T08:00:00.000Z");
    expect(a.authors).toContain("Jane Doe");
    expect(a.paywallStatus).toBe("fully_public");
    expect(a.provenance.find(p => p.fieldPath === "headline")).toBeTruthy();
    expect(a.citedSources).toContain("https://other.example/report");
  });
});

describe("story clustering (WS5)", () => {
  const mk = (id: string, domain: string, headline: string, body: string, canonical?: string): NewsArticle => ({
    articleId: id, canonicalUrl: canonical, publisherDomain: domain, headline, articleBody: body, authors: [], sections: [], categories: [], tags: [], entities: [], locations: [], organisations: [], people: [], products: [], projects: [], events: [], outboundLinks: [], citedSources: [], images: [], paywallStatus: "fully_public", consentStatus: "none", extractionConfidence: 1, provenance: [], sourceVariants: [], firstSeenAt: AT, lastSeenAt: AT, version: 1, publishedCandidates: [], updatedCandidates: [],
  });

  it("clusters DUPLICATES (same canonical) separately from SYNDICATION (cross-publisher overlap)", () => {
    const shared = "The government awarded a major contract to the engineering firm for the new facility today. ".repeat(6);
    const arts = [
      mk("d1", "pub.example", "Contract awarded", shared, "https://pub.example/x"),
      mk("d2", "pub.example", "Contract awarded", shared, "https://pub.example/x"), // duplicate of d1 (same canonical)
      mk("s1", "wire.example", "Contract awarded to firm", shared), // syndicated (diff publisher, same body)
      mk("u1", "unrelated.example", "Weather forecast", "Sunny with a chance of rain across the region tomorrow morning."),
    ];
    const clusters = clusterStories({ articles: arts });
    const dup = clusters.find(c => c.clusterType === "duplicate");
    const syn = clusters.find(c => c.clusterType === "syndicated");
    expect(dup?.articleIds.sort()).toContain("d1");
    expect(syn).toBeTruthy();
    expect(syn?.publishers.length).toBeGreaterThanOrEqual(2);
    // the unrelated weather story is never merged on topic
    expect(clusters.every(c => !c.articleIds.includes("u1"))).toBe(true);
  });
});
