// Phase-3 Moves 6+7 — search templates + document-led discovery tests.

import { describe, expect, it } from "vitest";
import { buildQuery, followThrough, queryTemplatesFor } from "../../../src/leads/discovery/searchTemplates";
import { fixtureSearchProvider } from "../../../src/leads/discovery/search";
import { extractDocumentEntities } from "../../../src/leads/discovery/documentLed";
import type { SourceRef } from "../../../src/contracts/types";

const NOW = "2026-07-04T08:00:00.000Z";
const REF: SourceRef = { sourceUrl: "https://tenderboard.gov.bh/award.pdf", retrievalTier: "headless_fetch", sourceTier: "document_sourced", fetchedAt: NOW };

describe("search query templates (Move 6)", () => {
  it("builds purpose-specific queries with geo/capability/buyer", () => {
    expect(buildQuery({ purpose: "capability_pdf", companyName: "Alpha MEP", capability: "HVAC" })).toContain("capability statement");
    expect(buildQuery({ purpose: "official_register", buyer: "ADNOC", sector: "oil_gas" })).toMatch(/supplier register/i);
    expect(buildQuery({ purpose: "buyer_category_document", buyer: "DEWA" })).toContain("filetype:pdf");
    expect(buildQuery({ purpose: "official_register", geography: "UAE", language: "ar" })).toContain("سجل الموردين");
  });

  it("generates a systematic template set per goal", () => {
    const set = queryTemplatesFor({ buyer: "ADNOC", capability: "MEP", geography: "UAE", languages: ["en", "ar"] });
    const purposes = new Set(set.map((s) => s.purpose));
    expect(purposes.has("official_register")).toBe(true);
    expect(purposes.has("public_award")).toBe(true);
    expect(set.some((s) => s.language === "ar")).toBe(true);
  });

  it("follow-through: a snippet NEVER becomes evidence; only a retrieved authoritative page does", async () => {
    const provider = fixtureSearchProvider({
      "q": [
        { url: "https://www.adnoc.ae/official-page", title: "ADNOC", snippet: "supplier register", engine: "fixture" },
        { url: "https://random-blog.example/rumor", title: "blog", snippet: "claims X", engine: "fixture" },
      ],
    });
    const result = await provider.search("q", 5);
    const ft = await followThrough(
      result,
      async (url) => ({ ok: url.includes("adnoc.ae") }), // only the official page retrieves
      (url) => /adnoc\.ae|\.gov\./.test(url), // authoritative = official/gov
    );
    const official = ft.find((f) => f.officialUrl.includes("adnoc.ae"))!;
    expect(official.becameEvidence).toBe(true);
    const blog = ft.find((f) => f.officialUrl.includes("random-blog"))!;
    expect(blog.becameEvidence).toBe(false); // snippet is never evidence
  });
});

describe("document-led discovery (Move 7)", () => {
  it("extracts winning bidder + role from an award PDF", () => {
    const { entities } = extractDocumentEntities({
      text: "Tender TC0663. Winning bidder: Gulf Mechanical Contracting LLC (Reg No: CN-1234567). Contract value AED 12,000,000.",
      sourceUrl: "https://tenderboard.gov.bh/award.pdf",
      now: NOW, date: "2026-06-15", defaultRole: "winning_bidder",
      buyerRelationship: "Bahrain Tender Board", provenance: REF,
    });
    const winner = entities.find((e) => e.name.includes("Gulf Mechanical"))!;
    expect(winner.role).toBe("winning_bidder");
    expect(winner.registrationNumber).toBe("CN-1234567");
    expect(winner.buyerRelationship).toBe("Bahrain Tender Board");
    expect(winner.evidenceSpan.length).toBeGreaterThan(0);
  });

  it("extracts a bidder list with distinct roles", () => {
    const { entities } = extractDocumentEntities({
      text: "Bidders:\nAlpha Construction LLC\nBeta Engineering Group\nGamma Trading Co",
      sourceUrl: "https://x/bidders.pdf", now: NOW, defaultRole: "bidder", provenance: REF,
    });
    expect(entities.length).toBeGreaterThanOrEqual(3);
    expect(entities.every((e) => e.role === "bidder")).toBe(true);
  });

  it("extracts Arabic company names", () => {
    const { entities } = extractDocumentEntities({
      text: "الفائز بالمناقصة: شركة الخليج للمقاولات ذ.م.م",
      sourceUrl: "https://x/ar.pdf", now: NOW, defaultRole: "winning_bidder", provenance: REF,
    });
    expect(entities.some((e) => /شركة/.test(e.name))).toBe(true);
  });

  it("routes suffix-ambiguous names to human review, does not merge", () => {
    const { entities, ambiguous } = extractDocumentEntities({
      text: "Alpha Construction LLC bid.\nAlpha Construction WLL also bid.",
      sourceUrl: "https://x/b.pdf", now: NOW, defaultRole: "bidder", provenance: REF,
    });
    // Two distinct ids kept (not merged), one ambiguity item raised.
    expect(entities.length).toBe(2);
    expect(ambiguous.some((a) => a.kind === "entity_merge_ambiguous")).toBe(true);
  });
});
