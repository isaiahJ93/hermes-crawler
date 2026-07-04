// Phase-5 Moves 3+5+6 — traversal profiles, attachment graph, table v3 tests.

import { describe, expect, it } from "vitest";
import {
  archiveSafety, classifyAttachment, dedupDocuments, defaultTraversalProfile,
  mineDocumentLinks, pathAllowed,
} from "../../../src/leads/discovery/traversalProfiles";
import { extractProcurementRecords } from "../../../src/leads/discovery/procurementTableV3";

describe("source traversal profiles (Move 3)", () => {
  const profile = defaultTraversalProfile("src.x", ["https://x.ae/news"]);
  it("allows news/project paths, denies careers/privacy/investor", () => {
    expect(pathAllowed(profile, "https://x.ae/en/news/2026/award").allowed).toBe(true);
    expect(pathAllowed(profile, "https://x.ae/careers/apply").allowed).toBe(false);
    expect(pathAllowed(profile, "https://x.ae/privacy-policy").allowed).toBe(false);
    expect(pathAllowed(profile, "https://x.ae/about/board").allowed).toBe(false); // not an allowed pattern
  });
  it("has bounded depth + caps", () => {
    expect(profile.maxDepth).toBeLessThanOrEqual(3);
    expect(profile.maxPagesPerRun).toBeGreaterThan(0);
  });
});

describe("linked document crawl + attachment graph (Move 5)", () => {
  it("mines PDF/XLSX/ZIP links with anchor text + file type", () => {
    const html = `<a href="/docs/award-tc0663.pdf">Award Notice TC0663</a>
      <a href="/docs/procurement-plan-2026.xlsx">Procurement Plan 2026</a>
      <a href="/about">About</a>`;
    const links = mineDocumentLinks(html, "https://x.ae/tenders");
    expect(links.map((l) => l.fileType).sort()).toEqual(["pdf", "xlsx"]);
    expect(links.find((l) => l.fileType === "pdf")!.anchorText).toContain("Award");
  });
  it("classifies attachments into the right predicate/kind", () => {
    expect(classifyAttachment({ url: "u", anchorText: "Award Notice", fileType: "pdf", fromPage: "p" }).predicate).toBe("NAMES");
    expect(classifyAttachment({ url: "u", anchorText: "Bidder list", fileType: "pdf", fromPage: "p" }).predicate).toBe("LISTS");
    expect(classifyAttachment({ url: "u", anchorText: "Corrigendum 2", fileType: "pdf", fromPage: "p" }).kind).toBe("amendment");
  });
  it("hash-dedups documents and supersedes older amendments", () => {
    const r = dedupDocuments([
      { id: "d1", contentHash: "a", kind: "award_notice" },
      { id: "d2", contentHash: "a", kind: "award_notice" },
      { id: "am1", contentHash: "b", kind: "amendment", date: "2026-06-01" },
      { id: "am2", contentHash: "c", kind: "amendment", date: "2026-07-01" },
    ]);
    expect(r.duplicates).toEqual([{ id: "d2", duplicateOf: "d1" }]);
    expect(r.superseded).toEqual([{ id: "am1", supersededBy: "am2" }]);
  });
  it("routes password-protected/oversized archives to review", () => {
    expect(archiveSafety({ encrypted: true, sizeBytes: 100, maxBytes: 1000 }).safe).toBe(false);
    expect(archiveSafety({ sizeBytes: 5000, maxBytes: 1000 }).safe).toBe(false);
    expect(archiveSafety({ sizeBytes: 500, maxBytes: 1000 }).safe).toBe(true);
  });
});

describe("procurement table extraction v3 (Move 6)", () => {
  it("winner table → winner records; bidder table → bidder records (never confused)", () => {
    const winner = extractProcurementRecords({
      documentId: "d1", tableId: "t1",
      headers: ["Winner", "Award Value"], rows: [["Alpha Mechanical LLC", "AED 12,000,000"]],
      contextText: "Award result",
    });
    expect(winner[0]!.recordType).toBe("winner");
    expect(winner[0]!.amount).toBe(12000000);
    const bidders = extractProcurementRecords({
      documentId: "d2", tableId: "t2",
      headers: ["Bidder", "Bid Price"], rows: [["Beta LLC", "AED 10,000,000"], ["Gamma LLC", "AED 11,000,000"]],
    });
    expect(bidders.every((r) => r.recordType === "bidder")).toBe(true);
  });
  it("a status cell upgrades a row to winner ONLY when explicit; never over-claims", () => {
    const r = extractProcurementRecords({
      documentId: "d", tableId: "t",
      headers: ["Company", "Bid Price", "Status"],
      rows: [["Alpha LLC", "AED 10,000,000", "Winner"], ["Beta LLC", "AED 11,000,000", "Unsuccessful"]],
    });
    expect(r.find((x) => x.companyRaw.includes("Alpha"))!.recordType).toBe("winner");
    expect(r.find((x) => x.companyRaw.includes("Beta"))!.recordType).toBe("bidder");
  });
  it("continuation rows inherit the company; amount only from the amount column", () => {
    const r = extractProcurementRecords({
      documentId: "d", tableId: "t",
      headers: ["Bidder", "Lot", "Bid Price"],
      rows: [["Alpha LLC", "Lot 1", "AED 5,000,000"], ["", "Lot 2", "AED 3,000,000"]],
    });
    expect(r[1]!.companyRaw).toBe("Alpha LLC"); // inherited
    expect(r[1]!.amount).toBe(3000000);
  });
  it("retains Arabic company names separately and resolves via strong keys", () => {
    const r = extractProcurementRecords({
      documentId: "d", tableId: "t",
      headers: ["الشركة", "القيمة"], rows: [["شركة الخليج ذ.م.م", "SAR 8,000,000"]],
      contextText: "الفائز بالمناقصة",
      resolveCompany: (raw) => (raw.includes("الخليج") ? "company.gulf" : undefined),
    });
    expect(r[0]!.companyArabic).toContain("شركة");
    expect(r[0]!.companyResolvedId).toBe("company.gulf");
    expect(r[0]!.recordType).toBe("winner");
  });
});
