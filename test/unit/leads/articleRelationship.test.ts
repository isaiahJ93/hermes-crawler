// Phase-5 Moves 1+2 — article discovery + relationship extraction tests.

import { describe, expect, it } from "vitest";
import {
  canonicalise, classifyArticleRelevance, discoverArticles,
} from "../../../src/leads/discovery/articleDiscovery";
import { extractRelationships } from "../../../src/leads/discovery/relationshipExtraction";

const NOW = "2026-07-04T18:00:00.000Z";

describe("article discovery (Move 1)", () => {
  it("discovers article links + JSON-LD, canonicalises, dedupes", () => {
    const html = `<html><body>
      <a href="/en/news/2026/adnoc-awards-epc-contract">ADNOC awards EPC contract</a>
      <a href="/en/news/2026/adnoc-awards-epc-contract?utm_source=x">dup with tracking</a>
      <a href="/en/careers/apply">Careers</a>
      <script type="application/ld+json">{"@type":"NewsArticle","headline":"Project financing closed","url":"https://x.ae/news/financing","datePublished":"2026-06-20"}</script>
      </body></html>`;
    const r = discoverArticles(html, "https://x.ae/newsroom", { companyControlled: true, maxArticles: 50, now: NOW });
    const urls = r.candidates.map((c) => c.canonicalUrl);
    expect(urls.some((u) => u.includes("adnoc-awards-epc-contract"))).toBe(true);
    expect(urls.some((u) => u.includes("/news/financing"))).toBe(true);
    expect(urls.some((u) => u.includes("careers"))).toBe(false); // not article-ish
    expect(r.duplicatesFolded).toBeGreaterThanOrEqual(1); // tracking-param dup folded
  });

  it("canonicalise strips tracking params and AMP", () => {
    expect(canonicalise("https://x.ae/news/a?utm_source=z&id=5")).toContain("id=5");
    expect(canonicalise("https://x.ae/news/a?utm_source=z&id=5")).not.toContain("utm_source");
  });

  it("relevance classifier: not every article is commercial", () => {
    expect(classifyArticleRelevance({ url: "https://x/news/adnoc-awards-contract", canonicalUrl: "u", discoveredVia: "article_link", fromPage: "p", companyControlled: true }).relevant).toBe(true);
    expect(classifyArticleRelevance({ url: "https://x/news/csr-tree-planting", canonicalUrl: "u", discoveredVia: "article_link", fromPage: "p", title: "Company plants trees for CSR", companyControlled: true }).relevant).toBe(false);
  });

  it("drops stale articles beyond the window", () => {
    const html = `<script type="application/ld+json">{"@type":"NewsArticle","headline":"old","url":"https://x/news/old","datePublished":"2023-01-01"}</script>`;
    const r = discoverArticles(html, "https://x/n", { companyControlled: true, maxArticles: 50, now: NOW });
    expect(r.staleDropped).toBeGreaterThanOrEqual(1);
  });
});

describe("relationship extraction (Move 2)", () => {
  const base = { projectEntityId: "project.dc1", projectName: "DC1", sourceUrl: "https://news/dc1", sourceAuthority: "inferred_from_similar" as const, publicationDate: "2026-06-20", now: NOW };

  it("extracts an explicit award as a main_contractor edge", () => {
    const r = extractRelationships({ ...base, text: "The main contract was awarded to Alpha Construction LLC." });
    expect(r.edges.some((e) => e.predicate === "AWARDED_MAIN_CONTRACT_FOR" && e.role === "main_contractor" && e.subjectName.includes("Alpha"))).toBe(true);
    expect(r.edges[0]!.direct).toBe(true);
  });

  it("HARD RULE: MOU / intent is NEVER an award", () => {
    const r = extractRelationships({ ...base, text: "Beta Engineering Group signed an MOU with the developer to explore the project." });
    expect(r.edges.filter((e) => e.predicate === "AWARDED_MAIN_CONTRACT_FOR")).toHaveLength(0);
    expect(r.rejectedNonAward.length).toBeGreaterThan(0);
  });

  it("HARD RULE: 'working on' / 'supporting' are not award relationships", () => {
    const r = extractRelationships({ ...base, text: "Gamma Contracting LLC is working on and supporting the delivery of the project." });
    expect(r.edges.filter((e) => ["AWARDED_MAIN_CONTRACT_FOR", "EPC_FOR"].includes(e.predicate))).toHaveLength(0);
  });

  it("HARD RULE: bidder is never winner; prequalified is never awarded", () => {
    const bid = extractRelationships({ ...base, text: "Delta LLC submitted a bid for the tender." });
    expect(bid.edges.some((e) => e.predicate === "BID_FOR" && e.role === "bidder")).toBe(true);
    expect(bid.edges.some((e) => e.role === "winner")).toBe(false);
    const pq = extractRelationships({ ...base, text: "Epsilon LLC was prequalified for the package." });
    expect(pq.edges.some((e) => e.predicate === "PREQUALIFIED_FOR" && e.role === "prequalified_party")).toBe(true);
    expect(pq.edges.some((e) => e.predicate === "AWARDED_MAIN_CONTRACT_FOR")).toBe(false);
  });

  it("distinguishes consultant appointment from EPC award", () => {
    const r = extractRelationships({ ...base, text: "Zeta Consultants LLC was appointed as design consultant. Eta Engineering LLC was named as EPC contractor." });
    expect(r.edges.some((e) => e.role === "consultant" && e.predicate === "DESIGNS")).toBe(true);
    expect(r.edges.some((e) => e.role === "epc" && e.predicate === "EPC_FOR")).toBe(true);
  });

  it("every edge carries evidence span, date, authority, method", () => {
    const r = extractRelationships({ ...base, text: "The contract was awarded to Theta Industries LLC." });
    const e = r.edges[0]!;
    expect(e.evidenceSpan.length).toBeGreaterThan(0);
    expect(e.publicationDate).toBe("2026-06-20");
    expect(e.extractionMethod).toBe("phrase_rule");
  });
});
