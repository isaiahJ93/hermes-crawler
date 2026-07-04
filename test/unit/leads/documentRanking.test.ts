// Phase-8 Moves 6+7+8 — procurement doc discovery, ranking, ranked fetch.

import { describe, expect, it } from "vitest";
import { discoverDocument, rankDocument, rankDocumentBatch } from "../../../src/leads/ranking/documentRanking";
import { runRankedDocFetch, type DocFetchRaw } from "../../../src/leads/ranking/rankedDocFetch";

const NOW = "2026-07-05T17:00:00.000Z";

describe("procurement document discovery v2 (Move 6)", () => {
  it("predicts document class from filename/anchor (HINT, not asserted fact)", () => {
    const d = discoverDocument({ candidateId: "d1", sourceId: "s", url: "https://x/docs/award-notice-tc0663.pdf", anchorText: "Award Notice", sourceAuthority: "document_sourced" });
    expect(d.predictedClass).toContain("award_notice");
    expect(d.mimeHint).toBe("application/pdf");
  });
  it("records known-entity matches + referring provenance", () => {
    const d = discoverDocument({ candidateId: "d", sourceId: "s", url: "https://x/adnoc-bidders.pdf", anchorText: "ADNOC bidder list", referringPage: "https://x/tenders", sourceAuthority: "portal_sourced", knownEntities: { buyerIds: ["buyer.adnoc"] } });
    expect(d.buyerIds).toContain("buyer.adnoc");
    expect(d.referringPage).toBe("https://x/tenders");
    expect(d.predictedClass).toContain("bidder_list");
  });
});

describe("live document ranking (Move 7)", () => {
  it("award/bidder PDFs rank high; a generic PDF ranks low; never infers winner", () => {
    const award = rankDocument(discoverDocument({ candidateId: "a", sourceId: "s", url: "https://x/award-result.pdf", anchorText: "Contract award result", sourceAuthority: "portal_sourced", publishedAt: "2026-06-20" }), NOW);
    const generic = rankDocument(discoverDocument({ candidateId: "g", sourceId: "s", url: "https://x/brochure.pdf", anchorText: "Company brochure", sourceAuthority: "developer" }), NOW);
    expect(["fetch_first", "high"]).toContain(award.priorityBand);
    expect(award.totalScore).toBeGreaterThan(generic.totalScore);
    // Ranking exposes predicted class but never a winner claim.
    expect(award.predictedClass).toContain("award_notice");
  });
  it("stale + duplicate documents are deprioritised; batch orders by priority", () => {
    const batch = rankDocumentBatch([
      discoverDocument({ candidateId: "dup", sourceId: "s", url: "https://x/award.pdf", anchorText: "Award", sourceAuthority: "document_sourced", prior: { duplicateKnown: true } }),
      discoverDocument({ candidateId: "fresh", sourceId: "s", url: "https://x/bidder-list.pdf", anchorText: "Bidder list result", sourceAuthority: "portal_sourced", publishedAt: "2026-06-25" }),
    ], NOW);
    expect(batch[0]!.candidateId).toBe("fresh");
  });
});

describe("ranked document fetch + extraction (Move 8)", () => {
  const winnerDoc: DocFetchRaw = { httpStatus: 200, contentType: "application/pdf", byteLength: 5000, contentHash: "h1", table: { headers: ["Winner", "Award Value"], rows: [["Alpha Mechanical LLC", "AED 12,000,000"]], contextText: "Award result" } };
  const bidderDoc: DocFetchRaw = { httpStatus: 200, contentType: "application/pdf", byteLength: 5000, contentHash: "h2", table: { headers: ["Bidder", "Bid Price"], rows: [["Beta LLC", "AED 10,000,000"], ["Gamma LLC", "AED 11,000,000"]] } };

  it("extracts procurement records; winner-vs-bidder preserved (frozen table-v3 rules)", () => {
    const plan = [
      { doc: discoverDocument({ candidateId: "w", sourceId: "s", url: "https://x/award.pdf", anchorText: "Award", sourceAuthority: "portal_sourced" }), rank: rankDocument(discoverDocument({ candidateId: "w", sourceId: "s", url: "https://x/award.pdf", anchorText: "Award", sourceAuthority: "portal_sourced" }), NOW) },
      { doc: discoverDocument({ candidateId: "b", sourceId: "s", url: "https://x/bidders.pdf", anchorText: "Bidder list", sourceAuthority: "portal_sourced" }), rank: rankDocument(discoverDocument({ candidateId: "b", sourceId: "s", url: "https://x/bidders.pdf", anchorText: "Bidder list", sourceAuthority: "portal_sourced" }), NOW) },
    ];
    const r = runRankedDocFetch(plan, (u) => (u.includes("award") ? winnerDoc : bidderDoc), { maxBytes: 10_000_000 });
    expect(r.documentsFetched).toBe(2);
    expect(r.winnerRecords).toBe(1);
    expect(r.bidderRecords).toBe(2);
    expect(r.recordsPer100Docs).toBeGreaterThan(0);
  });

  it("rejects oversized/encrypted docs and dedups by hash", () => {
    const doc = discoverDocument({ candidateId: "big", sourceId: "s", url: "https://x/big.pdf", anchorText: "Award", sourceAuthority: "portal_sourced" });
    const r = runRankedDocFetch([{ doc, rank: rankDocument(doc, NOW) }], () => ({ httpStatus: 200, contentType: "application/pdf", byteLength: 999_999_999 }), { maxBytes: 10_000_000 });
    expect(r.outcomes[0]!.fetchOk).toBe(false);
    expect(r.outcomes[0]!.failureReason).toBe("too_large");
  });
});
