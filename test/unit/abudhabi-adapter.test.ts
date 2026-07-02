import { describe, it, expect } from "vitest";
import { parseAbuDhabiTender, isoDate, abuDhabiAdgpgAdapter } from "../../src/adapters/abudhabi-adgpg";

const NOW = "2026-07-02T00:00:00.000Z";
const SRC = "https://www.adgpg.gov.ae/en/For-Suppliers/Public-Tenders";

describe("isoDate", () => {
  it("trims ISO timestamps to a date and passes through the rest", () => {
    expect(isoDate("2026-07-13T00:00:00Z")).toBe("2026-07-13");
    expect(isoDate("2026-06-20T09:30:00Z")).toBe("2026-06-20");
    expect(isoDate(undefined)).toBeUndefined();
    expect(isoDate("")).toBeUndefined();
  });
});

describe("parseAbuDhabiTender", () => {
  const rec = parseAbuDhabiTender(
    {
      TenderID: 1335723,
      TenderName: "RFQ-Supply and Installation of Air Conditioning Units and Air Curtains",
      TenderNumber: "633105000165",
      EntityName: "ADPIC - Al Dhafra Region Municipality (DRM)",
      entityId: "ADPICAlDhafraRegionMunicipalityDRM",
      InternalStatus: "OPEN",
      DueDate: "2026-07-13T00:00:00Z",
      BiddingOpenDate: "2026-06-20T00:00:00Z",
      CategoryName: "Construction",
    },
    SRC,
    NOW,
  );

  it("maps the API object to a fully-normalized record (native ISO dates, api mode)", () => {
    expect(rec.recordType).toBe("tender");
    expect(rec.referenceNumber).toBe("633105000165");
    expect(rec.title).toBe("RFQ-Supply and Installation of Air Conditioning Units and Air Curtains");
    expect(rec.buyer).toBe("ADPIC - Al Dhafra Region Municipality (DRM)");
    expect(rec.status).toBe("OPEN");
    expect(rec.category).toBe("Construction");
    expect(rec.closingDate).toBe("2026-07-13");
    expect(rec.openingDate).toBe("2026-06-20");
    expect(rec.detailUrl).toBe("https://www.adgpg.gov.ae/SCAPI/ADGEs/AlMaqtaa/Tender/Details/1335723");
    expect(rec.extractionMode).toBe("api");
    expect(rec.provenance.rendered).toBe(false);
    expect(rec.confidence).toBe(1);
  });

  it("declares an open, API-first profile", () => {
    const p = abuDhabiAdgpgAdapter.profile();
    expect(p.wallClass).toBe("open");
    expect(p.paths.tender).toBe("api");
    expect(p.officialChannel.available).toBe(true);
    expect(p.proxyNeeded).toBe(false);
    expect(p.botChallenge).toBe(false);
  });
});
