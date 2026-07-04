// Phase-8.1 Moves 1+2 — news/award index recovery + source-universe qualification.

import { describe, expect, it } from "vitest";
import {
  classifyItem, isWholeSiteSitemap, QUALIFICATION_CRITERIA, qualifyUniverse, verifyRoute,
  type RouteItem,
} from "../../../src/leads/ranking/newsIndexRecovery";

const NOW = "2026-07-05T22:00:00.000Z";
const parseRss = (body: string): RouteItem[] => [...body.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>[\s\S]*?<title>([^<]+)<\/title>[\s\S]*?(?:<pubDate>([^<]+)<\/pubDate>)?[\s\S]*?<\/item>/g)].map((m) => ({ url: m[1], title: m[2], publishedAt: m[3] }));

describe("news/award index recovery (Move 1)", () => {
  it("verifies a real RSS route with metadata coverage", () => {
    const rss = `<rss><channel>
      <item><link>https://x/news/award-1</link><title>Main contract awarded to Alpha</title><pubDate>2026-06-01</pubDate></item>
      <item><link>https://x/news/epc-2</link><title>EPC contract awarded</title><pubDate>2026-06-02</pubDate></item>
    </channel></rss>`;
    const r = verifyRoute({ routeId: "r1", sourceId: "s", url: "https://x/rss", routeType: "rss", probe: { httpStatus: 200, body: rss }, parse: parseRss, now: NOW, discoveryEvidence: ["probed /rss"] });
    expect(r.verified).toBe(true);
    expect(r.itemCount).toBe(2);
    expect(r.metadataCoverage.title).toBe(1);
    expect(r.metadataCoverage.publishedAt).toBe(1);
  });

  it("rejects shell HTML, empty, login, error — never admits a guessed route", () => {
    expect(verifyRoute({ routeId: "r", sourceId: "s", url: "u", routeType: "rss", probe: { httpStatus: 200, body: '<div id="__next"></div>' }, parse: () => [], now: NOW, discoveryEvidence: [] }).verified).toBe(false);
    expect(verifyRoute({ routeId: "r", sourceId: "s", url: "u", routeType: "rss", probe: { httpStatus: 404 }, parse: parseRss, now: NOW, discoveryEvidence: [] }).failureReason).toBe("http_404");
    expect(verifyRoute({ routeId: "r", sourceId: "s", url: "u", routeType: "rss", probe: { httpStatus: 200, loginRequired: true }, parse: parseRss, now: NOW, discoveryEvidence: [] }).publicAccess).toBe(false);
    expect(verifyRoute({ routeId: "r", sourceId: "s", url: "u", routeType: "rss", probe: { httpStatus: 200, body: "<rss></rss>" }, parse: () => [], now: NOW, discoveryEvidence: [] }).failureReason).toBe("no_records");
  });

  it("flags whole-site sitemaps (must not be a principal commercial index)", () => {
    expect(isWholeSiteSitemap("https://ewec.ae/sitemap.xml")).toBe(true);
    expect(isWholeSiteSitemap("https://ewec.ae/news-sitemap.xml")).toBe(false);
    expect(isWholeSiteSitemap("https://ewec.ae/en/rss")).toBe(false);
  });
});

describe("commercial source-universe qualification (Move 2)", () => {
  it("classifies items into commercial vs corporate classes", () => {
    expect(classifyItem({ title: "Main contract awarded to Alpha" })).toBe("award");
    expect(classifyItem({ title: "Design consultant appointed" })).toBe("appointment");
    expect(classifyItem({ title: "Our values and vision" })).toBe("corporate");
    expect(classifyItem({ title: "Careers at NEOM" })).toBe("careers");
    expect(classifyItem({ title: "Strategic partnership announced" })).toBe("brand");
  });

  it("qualifies a commercial-heavy route; rejects a corporate-heavy one (pre-registered criteria)", () => {
    const commercial = qualifyUniverse("r1", "s", [
      { title: "Contract awarded to Alpha", url: "u1", publishedAt: "2026-06-01" },
      { title: "EPC contract awarded", url: "u2", publishedAt: "2026-06-02" },
      { title: "Tender result published", url: "u3", publishedAt: "2026-06-03" },
      { title: "Consultant appointed", url: "u4", publishedAt: "2026-06-04" },
      { title: "Our values", url: "u5", publishedAt: "2026-06-05" },
    ]);
    expect(commercial.qualifiedForPoweredRun).toBe(true);
    expect(commercial.commercialSignalRate).toBeGreaterThanOrEqual(QUALIFICATION_CRITERIA.minCommercialSignalRate);

    const corporate = qualifyUniverse("r2", "s", [
      { title: "Who we are", url: "u1" }, { title: "Our values", url: "u2" }, { title: "Vision & mission", url: "u3" },
      { title: "Careers", url: "u4" }, { title: "Sustainability report", url: "u5" },
    ]);
    expect(corporate.qualifiedForPoweredRun).toBe(false);
    expect(corporate.qualificationReason).toMatch(/corporate-noise|commercial-signal/);
  });

  it("rejects too-small samples honestly", () => {
    const tiny = qualifyUniverse("r", "s", [{ title: "Contract awarded", url: "u", publishedAt: "2026-06-01" }]);
    expect(tiny.qualifiedForPoweredRun).toBe(false);
    expect(tiny.qualificationReason).toMatch(/sample/);
  });
});
