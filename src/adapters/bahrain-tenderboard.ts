/**
 * BahrainTenderBoardAdapter — the FIRST Hermes source adapter.
 *
 * Proves the adapter pattern on top of the source-agnostic crawler:
 *  - PublicTenders: RENDER path (Vue/jPages list; rows populate via an AJAX web
 *    service that is 403 to cold clients → render is the cheapest RELIABLE path).
 *    Structured rows come from `div.rows > div.column[data-label]`. Pagination is
 *    click-driven (jPages) — we drive it with the render "actions" primitive and
 *    prove a few pages only (never a broad crawl by default).
 *  - AwardedTenders: FETCH path (server-rendered <table> of award PDFs). The list
 *    gives subject + PDF link + size; the award fields (supplier/value/date) live
 *    inside the PDF, which we parse with the crawler's PDF primitive.
 *
 * All Bahrain-specific knowledge lives here; the crawler core stays generic.
 */
import * as cheerio from "cheerio";
import { rawFetch, decodeHtml } from "../scrape/engines/fetch";
import { renderFetch, type RenderAction } from "../scrape/engines/render";
import { extractPdf } from "../scrape/engines/pdf";
import { looksLikeBotChallenge } from "../scrape/challenge";
import {
  computeConfidence,
  tallyModes,
  tallyTypes,
  type AdapterRunOptions,
  type AdapterRunResult,
  type OpportunityRecord,
  type PaginationState,
  type SourceAccessProfile,
  type SourceAdapter,
} from "./types";

const ADAPTER = "bahrain_tenderboard";
const VERSION = "0.1.0";
const COUNTRY = "BH";
const BASE = "https://www.tenderboard.gov.bh";
const PUBLIC_URL = `${BASE}/Tenders/PublicTenders/`;
const AWARDED_URL = `${BASE}/Tenders/AwardedTenders/`;
const CAP = 12 * 1024 * 1024;

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/** "01, Jul,2026" / "29 Jul,2026" → "2026-07-01" (ISO); raw string if unparseable. */
export function normalizeBahrainDate(s?: string): string | undefined {
  if (!s) return undefined;
  const m = s.match(/(\d{1,2})\s*,?\s*([A-Za-z]{3,})\s*,?\s*(\d{4})/);
  if (!m) return s.trim() || undefined;
  const mo = MONTHS[m[2]!.slice(0, 3).toLowerCase()];
  if (!mo) return s.trim() || undefined;
  return `${m[3]}-${String(mo).padStart(2, "0")}-${String(Number(m[1])).padStart(2, "0")}`;
}

function absUrl(href?: string): string | undefined {
  if (!href) return undefined;
  try {
    return new URL(href, BASE).href;
  } catch {
    return href;
  }
}

function parseSize(s?: string): number | undefined {
  if (!s) return undefined;
  const m = s.match(/([\d.]+)\s*(GB|MB|KB|B)/i);
  if (!m) return undefined;
  const n = parseFloat(m[1]!);
  const u = m[2]!.toUpperCase();
  const mult = u === "GB" ? 1e9 : u === "MB" ? 1e6 : u === "KB" ? 1e3 : 1;
  return Math.round(n * mult);
}

const TENDER_REQUIRED: (keyof OpportunityRecord)[] = ["referenceNumber", "title", "buyer", "closingDate", "detailUrl"];

/** Parse PublicTenders rendered rows (div.rows > div.column[data-label]). Exported for tests. */
export function parsePublicTenderRows(html: string, sourceUrl: string, now: string, httpStatus?: number): OpportunityRecord[] {
  const $ = cheerio.load(html);
  const out: OpportunityRecord[] = [];
  $("div.rows").each((_, el) => {
    const $r = $(el);
    const cols: Record<string, string> = {};
    $r.find("div.column").each((_i, c) => {
      const l = $(c).attr("data-label");
      if (l) cols[l] = $(c).text().replace(/\s+/g, " ").trim();
    });
    const a = $r.find("a").first();
    const ref = a.find("span").text().replace(/\s+/g, " ").trim();
    const title = a.text().replace(ref, "").replace(/\s+/g, " ").trim();
    if (!ref && !title) return; // skip header/empty
    const detail = absUrl(a.attr("href"));
    const rec: OpportunityRecord = {
      source: ADAPTER,
      country: COUNTRY,
      opportunityId: ref || detail || title,
      recordType: "tender",
      referenceNumber: ref || undefined,
      title: title || undefined,
      buyer: cols["Purchasing Authority"] || undefined,
      category: cols["Tender Type"] || $r.attr("data-type") || undefined,
      status: $r.attr("data-status") || undefined,
      publishedDate: normalizeBahrainDate(cols["Publish Date"]),
      closingDate: normalizeBahrainDate(cols["Purchase Before"]),
      openingDate: normalizeBahrainDate(cols["Closing Date"]),
      detailUrl: detail,
      documents: [],
      sourceUrl,
      extractionMode: "render",
      confidence: 0,
      provenance: { adapter: ADAPTER, adapterVersion: VERSION, fetchedAt: now, httpStatus, rendered: true, proxyMode: "none" },
      raw: { ...cols, dataType: $r.attr("data-type"), dataStatus: $r.attr("data-status") },
    };
    rec.confidence = computeConfidence(rec, TENDER_REQUIRED);
    out.push(rec);
  });
  return out;
}

/** Parse AwardedTenders fetched table (No, Subject, PDF, File size). Exported for tests. */
export function parseAwardedRows(html: string, sourceUrl: string, now: string, httpStatus?: number): OpportunityRecord[] {
  const $ = cheerio.load(html);
  const out: OpportunityRecord[] = [];
  const seen = new Set<string>();
  $("table tr").each((_, tr) => {
    const $tr = $(tr);
    const pdfA = $tr.find('a[href*=".pdf"]').first();
    if (!pdfA.length) return;
    const url = absUrl(pdfA.attr("href"));
    if (!url || seen.has(url)) return;
    seen.add(url);
    const cells = $tr.find("td").map((_i, td) => $(td).text().replace(/\s+/g, " ").trim()).get();
    const subject = (cells[1] || pdfA.text().replace(/\s+/g, " ").trim() || cells[0] || "").trim();
    const size = parseSize(cells[3] || cells[2]);
    const rec: OpportunityRecord = {
      source: ADAPTER,
      country: COUNTRY,
      opportunityId: url,
      recordType: "award",
      title: subject || undefined,
      documents: [{ url, title: subject || undefined, fileType: "pdf", sizeBytes: size }],
      sourceUrl,
      extractionMode: "fetch",
      confidence: 0,
      provenance: { adapter: ADAPTER, adapterVersion: VERSION, fetchedAt: now, httpStatus, rendered: false, proxyMode: "none" },
      raw: { cells },
    };
    // award list is partial by design (supplier/value live in the PDF)
    rec.confidence = computeConfidence(rec, ["title"]);
    out.push(rec);
  });
  return out;
}

/** Highest page number advertised by the jPages pager (total pages). Exported for tests. */
export function parseMaxPage(html: string): number | undefined {
  const $ = cheerio.load(html);
  let max = 0;
  $(".pager li a, .pagination a").each((_i, a) => {
    const n = parseInt($(a).text().trim(), 10);
    if (Number.isFinite(n) && n > max) max = n;
  });
  return max > 0 ? max : undefined;
}

export class BahrainTenderBoardAdapter implements SourceAdapter {
  readonly name = ADAPTER;
  readonly version = VERSION;
  readonly country = COUNTRY;
  readonly domains = ["tenderboard.gov.bh", "www.tenderboard.gov.bh"];

  /** Declared from recon: OPEN wall (datacenter works, no bot challenge, no proxy). */
  profile(): SourceAccessProfile {
    return {
      source: ADAPTER,
      country: COUNTRY,
      wallClass: "open",
      paths: { tender: "render", award: "fetch" }, // tender rows render-gated (API 403 cold); award list via fetch, detail via pdf
      officialChannel: {
        available: false,
        kind: "api",
        url: `${BASE}/Templates/TenderBoardWebService.aspx/GetCurrentPublicTenderByPage`,
        note: "ASMX AJAX API exists but is 403 to cold clients (browser-session gated) — not usable as an official channel; render is the reliable path",
      },
      proxyNeeded: false,
      botChallenge: false,
      firecrawlDependent: false,
      notes: ["PublicTenders: render + jPages click-paginate. AwardedTenders: fetch table of monthly report PDFs; per-award fields live inside the PDF (pdf path)."],
    };
  }

  async collect(opts: AdapterRunOptions = {}): Promise<AdapterRunResult> {
    const startedAt = opts.now ?? new Date().toISOString();
    const maxPages = Math.max(1, Math.min(opts.maxPages ?? 3, 5)); // prove-first, never broad
    const warnings: string[] = [];
    const records: OpportunityRecord[] = [];
    let pagesFetched = 0;
    let totalPagesKnown: number | undefined;
    let runtimeBotChallenge = false;
    let stopReason: string | undefined;

    // ---- PublicTenders (render + click-paginate) ----
    const seen = new Set<string>();
    for (let p = 1; p <= maxPages; p++) {
      const actions: RenderAction[] = p === 1 ? [] : [{ click: `.pager li a:text-is("${p}")`, waitMs: 3500 }];
      let html: string;
      let status: number | undefined;
      try {
        const rr = await renderFetch(PUBLIC_URL, { waitFor: 4000 }, undefined, actions);
        html = rr.html;
        status = rr.statusCode;
      } catch (e) {
        warnings.push(`public page ${p}: render failed: ${e instanceof Error ? e.message : String(e)}`);
        stopReason = `render_failed_page_${p}`;
        break;
      }
      pagesFetched++;
      if (p === 1) totalPagesKnown = parseMaxPage(html);
      if (looksLikeBotChallenge(html)) {
        warnings.push(`public page ${p}: bot_challenge`);
        runtimeBotChallenge = true;
        stopReason = "bot_challenge";
        break;
      }
      const pageRecs = parsePublicTenderRows(html, PUBLIC_URL, startedAt, status);
      const fresh = pageRecs.filter(r => !seen.has(r.opportunityId));
      fresh.forEach(r => seen.add(r.opportunityId));
      if (p > 1 && fresh.length === 0) warnings.push(`public page ${p}: no new rows (pagination click may not have advanced)`);
      records.push(...fresh);
    }
    if (!stopReason) stopReason = totalPagesKnown && pagesFetched < totalPagesKnown ? "prove_first_cap" : "exhausted";

    // ---- AwardedTenders (fetch) + one sample PDF (parse feasibility) ----
    try {
      const aw = await rawFetch(AWARDED_URL, {}, CAP);
      const awHtml = decodeHtml(aw);
      if (looksLikeBotChallenge(awHtml)) {
        warnings.push("awarded: bot_challenge");
      } else {
        const awRecs = parseAwardedRows(awHtml, AWARDED_URL, startedAt, aw.statusCode);
        const first = awRecs[0]?.documents[0];
        if (first) {
          try {
            const pdfRaw = await rawFetch(first.url, {}, CAP);
            const pdf = await extractPdf(pdfRaw.bytes);
            if (pdf.status === "text_extracted" && pdf.text) {
              awRecs[0]!.extractionMode = "pdf";
              awRecs[0]!.provenance.notes = [`sample PDF parsed: ${pdf.numPages ?? "?"} pages, ${pdf.text.length} chars`];
              awRecs[0]!.raw = { ...awRecs[0]!.raw, pdfStatus: pdf.status, pdfChars: pdf.text.length, pdfSample: pdf.text.slice(0, 300) };
            } else {
              warnings.push(`awarded sample PDF: ${pdf.status}${pdf.note ? ` (${pdf.note})` : ""}`);
            }
          } catch (e) {
            warnings.push(`awarded sample PDF: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
        records.push(...awRecs);
      }
    } catch (e) {
      warnings.push(`awarded fetch failed: ${e instanceof Error ? e.message : String(e)}`);
    }

    const finishedAt = opts.now ?? new Date().toISOString();

    const pagination: PaginationState = {
      mechanism: "jpages_click",
      pagesFetched,
      totalPagesKnown,
      moreAvailable: totalPagesKnown != null ? pagesFetched < totalPagesKnown : false,
      truncatedByCap: stopReason === "prove_first_cap",
      stopReason,
    };

    // Echo the declared profile, refined by anything observed at runtime.
    const base = this.profile();
    const access: SourceAccessProfile = runtimeBotChallenge
      ? { ...base, wallClass: "fingerprint_bot", botChallenge: true, firecrawlDependent: true }
      : base;

    return {
      source: ADAPTER,
      records,
      access,
      pagination,
      stats: {
        pagesFetched,
        recordCount: records.length,
        byType: tallyTypes(records),
        extractionModes: tallyModes(records),
        warnings,
        startedAt,
        finishedAt,
      },
    };
  }
}

export const bahrainTenderBoardAdapter = new BahrainTenderBoardAdapter();
