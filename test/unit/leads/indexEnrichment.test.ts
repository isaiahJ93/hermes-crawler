// Phase-8 Moves 1+2+3 — index quality, metadata enrichment, conflict resolution.

import { describe, expect, it } from "vitest";
import { assessIndexQuality, needsEnrichment, orderByQuality } from "../../../src/leads/ranking/indexQuality";
import { bestTitle, enrichCandidate, resolveTitle } from "../../../src/leads/ranking/metadataEnrichment";

const NOW = "2026-07-05T15:00:00.000Z";

describe("index quality hierarchy (Move 1)", () => {
  it("a title+date RSS is rich; a bare sitemap is bare + needs enrichment", () => {
    const rss = assessIndexQuality({ endpointId: "e1", sourceId: "s", endpointType: "rss", now: NOW, items: [{ url: "u1", title: "Contract awarded", publishedAt: "2026-06-01" }, { url: "u2", title: "EPC appointment", publishedAt: "2026-06-02" }] });
    expect(rss.qualityBand).toBe("rich");
    expect(rss.preferredForRanking).toBe(true);
    const bare = assessIndexQuality({ endpointId: "e2", sourceId: "s", endpointType: "sitemap_index", now: NOW, items: [{ url: "u1" }, { url: "u2" }, { url: "u3" }] });
    expect(bare.qualityBand).toBe("bare");
    expect(needsEnrichment(bare)).toBe(true);
  });

  it("measures title coverage rather than inferring it", () => {
    const partial = assessIndexQuality({ endpointId: "e", sourceId: "s", endpointType: "archive_page", now: NOW, items: [{ url: "u1", title: "Award" }, { url: "u2" }, { url: "u3" }, { url: "u4" }] });
    expect(partial.titleCoverage).toBeCloseTo(0.25, 2);
    expect(partial.qualityBand).toBe("thin");
  });

  it("orders richer indexes first; bare last (fallback)", () => {
    const rich = assessIndexQuality({ endpointId: "rich", sourceId: "s", endpointType: "rss", now: NOW, items: [{ url: "u", title: "Contract awarded to Alpha", publishedAt: "2026-06-01" }] });
    const bare = assessIndexQuality({ endpointId: "bare", sourceId: "s", endpointType: "sitemap_index", now: NOW, items: [{ url: "u" }] });
    expect(orderByQuality([bare, rich])[0]!.endpointId).toBe("rich");
  });
});

describe("cheap metadata pre-enrichment (Move 2)", () => {
  it("extracts title/h1/OG/JSON-LD from a bounded HTML prefix (no full body)", () => {
    const html = `<html><head><title>ADNOC awards EPC contract</title><meta property="og:title" content="ADNOC EPC award"><script type="application/ld+json">{"@type":"NewsArticle","headline":"Main contract awarded","datePublished":"2026-06-10"}</script></head><body><h1>Contract awarded to Alpha LLC</h1><a href="/docs/award.pdf">Award notice</a></body></html>`;
    const e = enrichCandidate({ candidateId: "c", sourceId: "s", url: "https://x/news/a", now: NOW, response: { httpStatus: 200, htmlPrefix: html, bytesRead: html.length, latencyMs: 40 } });
    expect(e.title).toContain("ADNOC");
    expect(e.heading).toContain("Alpha");
    expect(e.jsonLdHeadline).toContain("Main contract");
    expect(e.publishedAt).toBe("2026-06-10");
    expect(e.linkedDocuments).toHaveLength(1);
    expect(e.quality).toBe("rich");
  });

  it("classifies shell / blocked / failed honestly", () => {
    expect(enrichCandidate({ candidateId: "c", sourceId: "s", url: "u", now: NOW, response: { httpStatus: 200, htmlPrefix: '<div id="__next"></div>' } }).quality).toBe("shell");
    expect(enrichCandidate({ candidateId: "c", sourceId: "s", url: "u", now: NOW, response: { httpStatus: 200, htmlPrefix: '<input name="password">Subscribe to read' } }).quality).toBe("blocked");
    expect(enrichCandidate({ candidateId: "c", sourceId: "s", url: "u", now: NOW, response: { httpStatus: 404 } }).quality).toBe("failed");
    expect(enrichCandidate({ candidateId: "c", sourceId: "s", url: "u", now: NOW, response: { botChallenge: true } }).quality).toBe("blocked");
  });

  it("records bytesRead + method (cheap, not a full fetch)", () => {
    const e = enrichCandidate({ candidateId: "c", sourceId: "s", url: "u", now: NOW, method: "head", response: { httpStatus: 200, htmlPrefix: "<title>x title here</title>", bytesRead: 200, latencyMs: 20 } });
    expect(e.bytesRead).toBe(200);
    expect(e.acquisitionMethod).toBe("head");
  });
});

describe("metadata conflict resolution (Move 3)", () => {
  it("canonical/index title outranks generic html <title>; retains all values", () => {
    const c = resolveTitle("c", [{ value: "Home | ADNOC", source: "html_title" }, { value: "ADNOC awards EPC contract to Alpha LLC", source: "rss_title" }]);
    expect(c.selectedValue).toContain("EPC contract");
    expect(c.values.length).toBe(2); // both retained
  });

  it("material disagreement between near-equal-confidence sources → review", () => {
    const c = resolveTitle("c", [{ value: "Award to Alpha LLC", source: "jsonld_headline" }, { value: "Completely different topic", source: "og_title" }]);
    expect(c.reviewRequired).toBe(true);
  });

  it("bestTitle prefers the index title over a generic page title", () => {
    const { title } = bestTitle({ candidateId: "c", sourceId: "s", url: "u", linkedDocuments: [], acquisitionMethod: "bounded_static_get", bytesRead: 0, latencyMs: 0, quality: "usable", enrichedAt: NOW, title: "Home" }, "EPC contract awarded to Beta");
    expect(title).toContain("EPC contract");
  });
});
