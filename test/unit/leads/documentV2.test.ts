// Phase-4 Move 3 — deep document intelligence v2 tests.

import { describe, expect, it } from "vitest";
import {
  compareAmendment, documentStatus, extractDocumentV2, parseTextTable,
} from "../../../src/leads/discovery/documentV2";
import type { SourceRef } from "../../../src/contracts/types";

const NOW = "2026-07-04T14:00:00.000Z";
const REF: SourceRef = { sourceUrl: "https://tenderboard.gov.bh/a.pdf", retrievalTier: "headless_fetch", sourceTier: "document_sourced", fetchedAt: NOW };

describe("document v2 (Move 3)", () => {
  it("parses an award table and distinguishes it from a bidder table", () => {
    const award = parseTextTable("Tender | Winner | Award Value | Award Date\nTC0663 | Gulf Mechanical LLC | AED 12,000,000 | 2026-06-15");
    expect(award?.kind).toBe("award");
    const bidders = parseTextTable("No | Bidder | Bid Price\n1 | Alpha LLC | AED 10,000,000\n2 | Beta LLC | AED 11,000,000");
    expect(bidders?.kind).toBe("bidder");
  });

  it("extracts direct table facts (value, date) with cell provenance, not interpretation", () => {
    const r = extractDocumentV2({
      text: "Tender | Winner | Award Value | Award Date\nTC0663 | Gulf Mechanical Contracting LLC | AED 12,000,000 | 2026-06-15",
      sourceUrl: "https://x/a.pdf", now: NOW, defaultRole: "winning_bidder", provenance: REF,
    });
    const valueFact = r.facts.find((f) => f.value)!;
    expect(valueFact.value!.amount).toBe(12000000);
    expect(valueFact.interpretationOnly).toBe(false);
    expect(valueFact.cell).toBeDefined();
    expect(r.entities.some((e) => e.role === "winning_bidder")).toBe(true);
  });

  it("captures CPV / UNSPSC category codes", () => {
    const r = extractDocumentV2({ text: "Category CPV: 45310000-3 Electrical installation work. UNSPSC: 72151500", sourceUrl: "https://x/plan.pdf", now: NOW, provenance: REF });
    expect(r.facts.some((f) => f.categoryCode?.scheme === "CPV" && f.categoryCode.code.startsWith("45310000"))).toBe(true);
    expect(r.facts.some((f) => f.categoryCode?.scheme === "UNSPSC")).toBe(true);
  });

  it("preserves original-language text and notes Arabic normalization", () => {
    const r = extractDocumentV2({ text: "الفائز: شركة الخليج ذ.م.م Award Value AED 5,000,000", sourceUrl: "https://x/ar.pdf", now: NOW, provenance: REF });
    expect(r.normalizedEnglishNote).toContain("Arabic");
    expect(r.originalLanguageText).toContain("شركة");
  });

  it("compares amendments: deadline and value changes, cancellation", () => {
    const v1 = extractDocumentV2({ text: "Award Value | Award Date\nAED 10,000,000 | 2026-06-01", sourceUrl: "https://x/a.pdf", now: NOW, provenance: REF });
    const v2 = extractDocumentV2({ text: "Award Value | Award Date\nAED 12,000,000 | 2026-07-01", sourceUrl: "https://x/a.pdf", now: NOW, provenance: REF });
    const diffs = compareAmendment(v1, v2);
    expect(diffs.some((d) => d.changeKind === "deadline_change")).toBe(true);
    expect(diffs.some((d) => d.changeKind === "value_change")).toBe(true);
  });

  it("detects duplicate documents by content hash", () => {
    const s = documentStatus([
      { id: "d1", contentHash: "aaa", date: "2026-06-01" },
      { id: "d2", contentHash: "aaa", date: "2026-06-01" },
      { id: "d3", contentHash: "bbb", date: "2026-06-02" },
    ]);
    expect(s.duplicates).toEqual([{ id: "d2", duplicateOf: "d1" }]);
    expect(s.canonical).toEqual(["d1", "d3"]);
  });
});
