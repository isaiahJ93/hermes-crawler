import { describe, it, expect } from "vitest";
import { companyResearchPipeline, newsMonitoringPipeline, marketLeadPipeline, type AcquireFn } from "../../../src/intel/pipelines";
import { computeFit } from "../../../src/intel/fit";
import { diffArticle, recordChange } from "../../../src/intel/history";
import { extractNewsArticle } from "../../../src/intel/news/article";

const TS = "2026-07-03T00:00:00Z";

type MockEntry = string | { html?: string; xml?: string; articleBody?: string; httpStatus?: number };
/** A deterministic in-memory crawler: maps URL → evidence. A bare string is html. */
function mockAcquire(map: Record<string, MockEntry>): AcquireFn {
  return async (url: string) => {
    const key = Object.keys(map).find(k => url === k || url.replace(/\/$/, "") === k.replace(/\/$/, ""));
    const raw = key ? map[key]! : {};
    const e = typeof raw === "string" ? { html: raw } : raw;
    return { url, finalUrl: url, html: e.html, xml: e.xml, articleBody: e.articleBody, httpStatus: e.httpStatus ?? (e.html || e.xml ? 200 : 404), extractionRoute: "mock", crawlTimestamp: TS };
  };
}

describe("company research pipeline (WS17-A)", () => {
  it("assembles a profile + lead from discovered pages with provenance", async () => {
    const acquire = mockAcquire({
      "https://acme.example/": `<html><head><script type="application/ld+json">{"@type":"Organization","name":"Acme Contracting LLC","sameAs":["https://linkedin.com/company/acme"]}</script></head><body><main><p>We are an EPC contractor providing engineering, procurement and construction across the GCC. ISO 9001 and ISO 45001 certified.</p></main></body></html>`,
      "https://acme.example/contact": `<body><main><h1>Contact Us</h1><p>Email procurement@acme.example or sales@acme.example. Call +971 4 123 4567.</p></main></body>`,
      "https://acme.example/services": `<body><main><h1>Our Services</h1><ul><li>Mechanical works</li><li>HVAC systems</li><li>Fire protection</li></ul></main></body>`,
    });
    const r = await companyResearchPipeline("acme.example", acquire, { targetCountries: ["GCC"], requiredCertifications: ["ISO 9001"] });
    expect(r.profile.legalName?.value).toBe("Acme Contracting LLC");
    expect(r.profile.companyType).toBe("epc");
    expect(r.profile.certifications).toEqual(expect.arrayContaining(["ISO 9001", "ISO 45001"]));
    expect(r.lead.publicContacts.some(c => c.value === "procurement@acme.example")).toBe(true);
    expect(r.provenanceCoverage).toBe(1); // legalName + companyType both have evidence
    expect(r.pages.find(p => p.pageType === "contact")).toBeTruthy();
    expect(r.pages.find(p => p.pageType === "services")).toBeTruthy();
  });
});

describe("news monitoring pipeline (WS17-B)", () => {
  it("discovers from RSS, extracts articles, extracts events, clusters", async () => {
    const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>Gulf News</title>
      <item><title>Acme wins contract</title><link>https://gulf.example/a1</link><pubDate>Wed, 02 Jul 2026 10:00:00 GMT</pubDate></item>
      <item><title>Acme wins contract</title><link>https://other.example/b1</link><pubDate>Wed, 02 Jul 2026 12:00:00 GMT</pubDate></item></channel></rss>`;
    const body = "Acme Contracting LLC was awarded a $50 million contract to build a new water treatment facility in Abu Dhabi. ".repeat(4);
    const art = (canon: string) => `<html><head><script type="application/ld+json">{"@type":"NewsArticle","headline":"Acme wins contract","datePublished":"2026-07-02T10:00:00Z","mainEntityOfPage":"${canon}"}</script></head><body><article><h1>Acme wins contract</h1><p>${body}</p></article></body></html>`;
    const acquire = mockAcquire({
      "https://gulf.example/rss": { xml: rss },
      "https://gulf.example/a1": { html: art("https://gulf.example/a1"), articleBody: body },
      "https://other.example/b1": { html: art("https://other.example/b1"), articleBody: body },
    });
    const r = await newsMonitoringPipeline(["https://gulf.example/rss"], acquire);
    expect(r.articles.length).toBe(2);
    expect(r.articles[0]?.paywallStatus).toBe("fully_public");
    // event extracted with value + org
    const evt = r.events.find(e => e.event.eventType === "contract_awarded");
    expect(evt?.event.value).toBe(50_000_000);
    expect(evt?.event.organisations).toContain("Acme Contracting LLC");
    // two different publishers, same body → syndication cluster
    const syn = r.clusters.find(c => c.clusterType === "syndicated");
    expect(syn?.publishers.length).toBe(2);
  });
});

describe("market/lead pipeline (WS17-C)", () => {
  it("researches candidates, dedups, ranks by explainable fit", async () => {
    const mk = (name: string, extra = "") => `<html><head><script type="application/ld+json">{"@type":"Organization","name":"${name}"}</script></head><body><main><p>Contracting company in the UAE providing construction services. ${extra}</p></main></body></html>`;
    const acquire = mockAcquire({
      "https://a.example/": mk("A Contracting LLC", "ISO 9001 certified. Email info@a.example."),
      "https://a.example/contact": `<body><main>info@a.example</main></body>`,
      "https://b.example/": mk("B Ltd"),
    });
    const r = await marketLeadPipeline(["a.example", "b.example"], { targetCountries: ["UAE"], requiredCertifications: ["ISO 9001"] }, acquire);
    expect(r.leads.length).toBe(2);
    // A (certified + contactable) should outrank B
    expect(r.leads[0]?.domain).toBe("a.example");
    expect(["high", "medium"]).toContain(r.leads[0]?.priorityBand);
  });
});

describe("commercial fit (WS11) + change history (WS15/WS7)", () => {
  it("fit exposes per-signal evidence + gaps, never invents facts", () => {
    const profile = { domain: "x.example", services: ["construction"], certifications: ["ISO 9001"], sectors: [], industries: [], countriesServed: ["UAE"], marketsServed: [], capabilityDocuments: [], projectReferences: [], publicContacts: [{ kind: "email" as const, value: "a@x.example", evidenceText: "", sourceUrl: "", confidence: 1 }], description: "", lastSeenAt: TS } as never;
    const fit = computeFit(profile, { targetCountries: ["UAE"], requiredCertifications: ["ISO 9001"], targetSectors: ["mining"] });
    expect(fit.signals.find(s => s.signal === "target_geography")?.value).toContain("UAE");
    expect(fit.gaps).toContain("relevant_industry"); // no mining evidence → gap, not invented
    expect(fit.scoringVersion).toBe("fit-v1");
  });

  it("change history distinguishes extractor change from genuine data change", () => {
    const obs1 = { fieldPath: "legalName", entityId: "e", value: "Acme LLC", observedAt: "2026-01-01T00:00:00Z", extractorVersion: "v1" };
    const r1 = recordChange(undefined, obs1);
    expect(r1.cause).toBe("data_genuinely_changed");
    const r2 = recordChange(r1, { ...obs1, value: "Acme Contracting LLC", observedAt: "2026-02-01T00:00:00Z", extractorVersion: "v2" }, "v1");
    expect(r2.cause).toBe("extractor_improved"); // extractor version bumped, not real change
    const r3 = recordChange(r1, { ...obs1, value: "Acme Global LLC", observedAt: "2026-03-01T00:00:00Z", extractorVersion: "v1", contentChanged: true }, "v1");
    expect(r3.cause).toBe("data_genuinely_changed");
  });

  it("article diff ignores shell noise, flags corrections + new entities", () => {
    const base = { html: "", sourceUrl: "https://p/x", crawlTimestamp: TS, extractionRoute: "mock" };
    const v1 = extractNewsArticle({ ...base, articleBody: "Original report about the project. ".repeat(10), html: `<h1>Story</h1>` });
    const v2 = extractNewsArticle({ ...base, articleBody: "Correction: the figure was revised. Original report about the project mentions Acme Contracting LLC. ".repeat(10), html: `<h1>Story</h1>` });
    v2.organisations = ["Acme Contracting LLC"];
    const d = diffArticle(v1, v2);
    expect(d.changed).toBe(true);
    expect(d.correctionNoticed).toBe(true);
    expect(d.addedEntities).toContain("acme contracting llc");
  });
});
