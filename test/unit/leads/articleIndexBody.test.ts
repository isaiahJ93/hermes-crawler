// Phase-6 Moves 1+2+3 — feed/index registration, body acquisition, relevance v2.

import { describe, expect, it } from "vitest";
import { orderEndpoints, registerVerifiedEndpoint, validateIndexPayload, type ArticleIndexEndpoint } from "../../../src/leads/discovery/articleIndex";
import { acquireArticleBody, bodyJobKey, bodyRelevance, indexRelevance } from "../../../src/leads/discovery/articleBody";

const NOW = "2026-07-04T22:00:00.000Z";

describe("feed/index registration (Move 1)", () => {
  it("validates a real RSS feed and extracts items", () => {
    const rss = `<rss><channel>
      <item><title>ADNOC awards EPC contract</title><link>https://adnoc.ae/news/epc-award</link></item>
      <item><title>New tender issued</title><link>https://adnoc.ae/news/tender</link></item>
    </channel></rss>`;
    const v = validateIndexPayload("rss", { httpStatus: 200, body: rss });
    expect(v.valid).toBe(true);
    if (v.valid) { expect(v.itemCount).toBe(2); expect(v.items[0]!.url).toContain("epc-award"); }
  });

  it("rejects a 404, a 403, and an SPA HTML shell — never admits a guessed feed", () => {
    expect(validateIndexPayload("rss", { httpStatus: 404, body: "" }).valid).toBe(false);
    expect(validateIndexPayload("rss", { httpStatus: 403, body: "" }).valid).toBe(false);
    const shell = validateIndexPayload("json_feed", { httpStatus: 200, body: '<!doctype html><div id="__next"></div>' });
    expect(shell.valid).toBe(false);
    if (!shell.valid) expect(["malformed", "html_shell", "empty"]).toContain(shell.reason);
  });

  it("validates a news sitemap and a JSON feed", () => {
    const sm = `<urlset><url><loc>https://x.ae/news/a</loc><news:publication_date>2026-06-01</news:publication_date></url></urlset>`;
    expect(validateIndexPayload("news_sitemap", { httpStatus: 200, body: sm }).valid).toBe(true);
    const jf = JSON.stringify({ items: [{ url: "https://x.ae/news/b", title: "Award", date_published: "2026-06-02" }] });
    const v = validateIndexPayload("json_feed", { httpStatus: 200, body: jf });
    expect(v.valid).toBe(true);
  });

  it("registerVerifiedEndpoint only accepts a successful validation", () => {
    const cand = { sourceId: "src.mubadala", endpointUrl: "https://mubadala.com/rss", endpointType: "rss" as const, authority: "developer", publicAccess: true, loginRequired: false, discoveredFrom: "site /rss probe", knownLimitations: [] };
    const good = registerVerifiedEndpoint(cand, { valid: true, itemCount: 5, items: [], endpointType: "rss" }, NOW);
    expect("rejected" in good).toBe(false);
    const bad = registerVerifiedEndpoint(cand, { valid: false, reason: "html_shell" }, NOW);
    expect("rejected" in bad).toBe(true);
  });

  it("orders endpoints by type priority then item count", () => {
    const eps: ArticleIndexEndpoint[] = [
      { sourceId: "s", endpointUrl: "u1", endpointType: "archive_page", authority: "a", publicAccess: true, loginRequired: false, discoveredFrom: "d", knownLimitations: [], itemCountLastRun: 50 },
      { sourceId: "s", endpointUrl: "u2", endpointType: "rss", authority: "a", publicAccess: true, loginRequired: false, discoveredFrom: "d", knownLimitations: [], itemCountLastRun: 10 },
    ];
    expect(orderEndpoints(eps)[0]!.endpointType).toBe("rss"); // feed beats archive page
  });
});

describe("article body acquisition (Move 2)", () => {
  const longBody = "The main contract for the substation project was awarded to Powerline Contracting LLC. ".repeat(8);
  it("acquires a real body and rejects a navigation-only shell", () => {
    const ok = acquireArticleBody({ url: "https://x.ae/news/a?utm_source=z", source: "src.x", sourceAuthority: "document_sourced", discoveryPath: "rss", now: NOW, raw: { httpStatus: 200, articleText: longBody } });
    expect(ok.ok).toBe(true);
    if (ok.ok) { expect(ok.body.canonicalUrl).not.toContain("utm_source"); expect(ok.body.contentHash).toBeTruthy(); }
    const shell = acquireArticleBody({ url: "https://x.ae/news/b", source: "src.x", sourceAuthority: "document_sourced", discoveryPath: "rss", now: NOW, raw: { httpStatus: 200, html: "<nav>menu</nav><footer>links</footer>" } });
    expect(shell.ok).toBe(false);
  });

  it("rejects too-short and paywalled bodies; dedups by content hash", () => {
    expect(acquireArticleBody({ url: "u", source: "s", sourceAuthority: "a", discoveryPath: "d", now: NOW, raw: { httpStatus: 200, articleText: "short" } }).ok).toBe(false);
    expect(acquireArticleBody({ url: "u", source: "s", sourceAuthority: "a", discoveryPath: "d", now: NOW, raw: { httpStatus: 200, html: "<div>Subscribe to read the full article</div>" } }).ok).toBe(false);
    const seen = new Set<string>();
    const first = acquireArticleBody({ url: "u1", source: "s", sourceAuthority: "a", discoveryPath: "d", now: NOW, raw: { httpStatus: 200, articleText: longBody }, seenContentHashes: seen });
    if (first.ok) seen.add(first.body.contentHash);
    const dup = acquireArticleBody({ url: "u2", source: "s", sourceAuthority: "a", discoveryPath: "d", now: NOW, raw: { httpStatus: 200, articleText: longBody }, seenContentHashes: seen });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.reason).toBe("duplicate");
  });

  it("bodyJobKey is deterministic across tracking-param variants", () => {
    expect(bodyJobKey("https://x/a?utm_source=1")).toBe(bodyJobKey("https://x/a?utm_source=2"));
  });
});

describe("relevance classifier v2 (Move 3)", () => {
  it("index stage is high-recall; body stage is high-precision", () => {
    expect(indexRelevance({ title: "ADNOC awards EPC contract", url: "u" }).relevant).toBe(true);
    expect(indexRelevance({ title: "New solar project announced", url: "u" }).relevant).toBe(true); // recall bias
    expect(indexRelevance({ title: "Company celebrates Ramadan", url: "/lifestyle/x" }).relevant).toBe(false);
  });

  it("body stage grades high/medium/research_candidate/irrelevant", () => {
    expect(bodyRelevance("The contract was awarded to Alpha Contracting LLC for the EPC package.").grade).toBe("high");
    expect(bodyRelevance("The tender and supplier package will cover Beta Engineering LLC works.").grade).toBe("medium");
    expect(bodyRelevance("A new supplier framework is planned.").grade).toBe("research_candidate");
    expect(bodyRelevance("The company celebrated its CSR and sustainability report milestones.").grade).toBe("irrelevant");
  });
});
