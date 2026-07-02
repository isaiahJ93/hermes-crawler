import { describe, it, expect } from "vitest";
import { parsePublicTenderRows, parseAwardedRows, normalizeBahrainDate, parseMaxPage, bahrainTenderBoardAdapter } from "../../src/adapters/bahrain-tenderboard";
import { accessReport } from "../../src/adapters/types";

const NOW = "2026-07-02T00:00:00.000Z";

const PUBLIC_FIXTURE = `
<div class="rows" data-type="Internal" data-status="1">
  <div class="column" data-label="index">1</div>
  <div class="column" data-label="No./Tender Subject"><a href="/TenderDetails/?id=2%2f2026%2fLF+(TC0663)"><span>TC0663</span>Tamkeen Success Stories Marketing Campaign</a></div>
  <div class="column" data-label="Tender Type">Internal</div>
  <div class="column" data-label="Purchasing Authority">Tamkeen</div>
  <div class="column" data-label="Publish Date">01, Jul,2026</div>
  <div class="column" data-label="Purchase Before">20, Jul,2026</div>
  <div class="column" data-label="Closing Date">29 Jul,2026</div>
</div>
<div class="rows" data-type="External" data-status="1">
  <div class="column" data-label="No./Tender Subject"><a href="/TenderDetails/?id=15%2f2026%2fTWR"><span>RFQ BU2630000469</span>Supply of Control Valves</a></div>
  <div class="column" data-label="Purchase Before">10, Aug,2026</div>
</div>`;

const AWARDED_FIXTURE = `
<table>
  <tr><th>No</th><th>Subject</th><th>PDF</th><th>File size</th></tr>
  <tr><td>1</td><td>Award of Road Works Contract 2026</td><td><a href="/docs/award1.pdf">Download</a></td><td>250 KB</td></tr>
  <tr><td>2</td><td>Supply of IT Equipment</td><td><a href="/docs/award2.pdf">Download</a></td><td>1.5 MB</td></tr>
</table>`;

describe("normalizeBahrainDate", () => {
  it("parses both '01, Jul,2026' and '29 Jul,2026' to ISO", () => {
    expect(normalizeBahrainDate("01, Jul,2026")).toBe("2026-07-01");
    expect(normalizeBahrainDate("29 Jul,2026")).toBe("2026-07-29");
    expect(normalizeBahrainDate(undefined)).toBeUndefined();
    expect(normalizeBahrainDate("n/a")).toBe("n/a");
  });
});

describe("parsePublicTenderRows", () => {
  const recs = parsePublicTenderRows(PUBLIC_FIXTURE, "https://www.tenderboard.gov.bh/Tenders/PublicTenders/", NOW, 200);

  it("extracts every core field from data-label columns", () => {
    expect(recs).toHaveLength(2);
    const r = recs[0]!;
    expect(r.referenceNumber).toBe("TC0663");
    expect(r.title).toBe("Tamkeen Success Stories Marketing Campaign");
    expect(r.buyer).toBe("Tamkeen");
    expect(r.category).toBe("Internal");
    expect(r.status).toBe("1");
    expect(r.publishedDate).toBe("2026-07-01");
    expect(r.closingDate).toBe("2026-07-20");
    expect(r.openingDate).toBe("2026-07-29");
    expect(r.detailUrl).toBe("https://www.tenderboard.gov.bh/TenderDetails/?id=2%2f2026%2fLF+(TC0663)");
    expect(r.recordType).toBe("tender");
    expect(r.extractionMode).toBe("render");
    expect(r.provenance.rendered).toBe(true);
    expect(r.confidence).toBe(1); // all 5 required present
  });

  it("marks a partial row with lower confidence (missing buyer)", () => {
    const r = recs[1]!;
    expect(r.referenceNumber).toBe("RFQ BU2630000469");
    expect(r.buyer).toBeUndefined(); // no Purchasing Authority column
    expect(r.closingDate).toBe("2026-08-10");
    expect(r.confidence).toBe(0.8); // 4/5 required present (buyer missing)
  });
});

describe("SourceAdapter contract — profile / pagination discovery / access report", () => {
  it("parseMaxPage reads the jPages total-page count", () => {
    const pager = '<ul class="pager"><li><a class="jp-current">1</a></li><li><a href="#">2</a></li><li><a href="#" class="jp-hidden">46</a></li><li><a href="#" class="jp-hidden">47</a></li></ul>';
    expect(parseMaxPage(pager)).toBe(47);
    expect(parseMaxPage("<div>no pager</div>")).toBeUndefined();
  });

  it("declares an OPEN wall with a render/fetch reliable path and no usable official channel", () => {
    const p = bahrainTenderBoardAdapter.profile();
    expect(p.wallClass).toBe("open");
    expect(p.paths.tender).toBe("render");
    expect(p.paths.award).toBe("fetch");
    expect(p.proxyNeeded).toBe(false);
    expect(p.botChallenge).toBe(false);
    expect(p.firecrawlDependent).toBe(false);
    expect(p.officialChannel.available).toBe(false); // ASMX API is 403 cold — not usable
  });

  it("accessReport aggregates the walled-class percentages", () => {
    const rep = accessReport([bahrainTenderBoardAdapter.profile()]);
    expect(rep.totalProbed).toBe(1);
    expect(rep.openSelfHostablePct).toBe(100);
    expect(rep.renderRequiredPct).toBe(100); // tenders need render
    expect(rep.apiFirstPct).toBe(0);
    expect(rep.proxyNeededPct).toBe(0);
    expect(rep.geoFencedPct).toBe(0);
    expect(rep.loginOnlyPct).toBe(0);
    expect(rep.botChallengePct).toBe(0);
    expect(rep.firecrawlDependentPct).toBe(0);
    expect(rep.portalAgentDependentPct).toBe(0);
  });
});

describe("parseAwardedRows", () => {
  const recs = parseAwardedRows(AWARDED_FIXTURE, "https://www.tenderboard.gov.bh/Tenders/AwardedTenders/", NOW, 200);
  it("extracts subject + absolute PDF link + parsed file size", () => {
    expect(recs).toHaveLength(2);
    expect(recs[0]!.recordType).toBe("award");
    expect(recs[0]!.title).toBe("Award of Road Works Contract 2026");
    expect(recs[0]!.documents[0]!.url).toBe("https://www.tenderboard.gov.bh/docs/award1.pdf");
    expect(recs[0]!.documents[0]!.fileType).toBe("pdf");
    expect(recs[0]!.documents[0]!.sizeBytes).toBe(250000);
    expect(recs[1]!.documents[0]!.sizeBytes).toBe(1500000);
    expect(recs[0]!.extractionMode).toBe("fetch");
  });
});
