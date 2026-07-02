/**
 * AbuDhabiAdgpgAdapter — Hermes source adapter #2. API-FIRST.
 *
 * Abu Dhabi Government Procurement Gate (adgpg.gov.ae) is network-open and exposes a
 * PUBLIC JSON API (no auth): POST /SCAPI/ADGEs/AlMaqtaa/Tender/List with
 * {status, offset, limit, Category, Entity, Sorting, DueDate, Name} → {TenderCount,
 * TenderList[]}. Pagination is offset/limit; dates are native ISO. This is the clean
 * structural contrast to Bahrain (render + jPages + DOM + formatted dates) — it proves
 * the SourceAdapter contract is genuinely source-agnostic. No render, no proxy.
 *
 * All Abu Dhabi knowledge lives here; the crawler core stays generic (the only shared
 * capability used is rawFetch's POST init).
 */
import { rawFetch, decodeHtml } from "../scrape/engines/fetch";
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

const ADAPTER = "abudhabi_adgpg";
const VERSION = "0.1.0";
const COUNTRY = "AE";
const BASE = "https://www.adgpg.gov.ae";
const LIST_API = `${BASE}/SCAPI/ADGEs/AlMaqtaa/Tender/List`;
const DETAIL_API = `${BASE}/SCAPI/ADGEs/AlMaqtaa/Tender/Details`;
const HUMAN_PAGE = `${BASE}/en/For-Suppliers/Public-Tenders`;
const CAP = 8 * 1024 * 1024;
const PAGE_LIMIT = 20;
const SAFETY_PAGES = 50; // backstop against an unbounded walk (1000 records)

export interface RawAbuDhabiTender {
  TenderID: number;
  TenderName?: string;
  TenderNumber?: string;
  EntityName?: string;
  entityId?: string;
  InternalStatus?: string;
  DueDate?: string;
  BiddingOpenDate?: string;
  TenderDetails?: string;
  DueDays?: number;
  Category?: string;
  CategoryName?: string;
}

/** "2026-07-13T00:00:00Z" → "2026-07-13"; pass through anything else. */
export function isoDate(s?: string): string | undefined {
  if (!s) return undefined;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s.trim() || undefined;
}

const TENDER_REQUIRED: (keyof OpportunityRecord)[] = ["referenceNumber", "title", "buyer", "closingDate", "detailUrl"];

/** Map one API tender object to a normalized Hermes record. Exported for tests. */
export function parseAbuDhabiTender(t: RawAbuDhabiTender, sourceUrl: string, now: string): OpportunityRecord {
  const id = String(t.TenderID);
  const rec: OpportunityRecord = {
    source: ADAPTER,
    country: COUNTRY,
    opportunityId: id,
    recordType: "tender",
    title: t.TenderName?.trim() || undefined,
    referenceNumber: t.TenderNumber?.trim() || undefined,
    buyer: t.EntityName?.trim() || undefined,
    category: t.CategoryName?.trim() || t.Category?.trim() || undefined,
    status: t.InternalStatus?.trim() || undefined,
    closingDate: isoDate(t.DueDate),
    openingDate: isoDate(t.BiddingOpenDate),
    detailUrl: `${DETAIL_API}/${id}`,
    documents: [],
    sourceUrl,
    extractionMode: "api",
    confidence: 0,
    provenance: { adapter: ADAPTER, adapterVersion: VERSION, fetchedAt: now, httpStatus: 200, rendered: false, proxyMode: "none" },
    raw: { ...t },
  };
  rec.confidence = computeConfidence(rec, TENDER_REQUIRED);
  return rec;
}

async function fetchListPage(offset: number, limit: number): Promise<{ count: number; list: RawAbuDhabiTender[]; status: number }> {
  const payload = { status: "", offset, limit, Category: "", Entity: "", Sorting: "", DueDate: "", Name: "" };
  const raw = await rawFetch(
    LIST_API,
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
        Referer: HUMAN_PAGE,
        "User-Agent": "Mozilla/5.0 (compatible; HermesCrawler/0.1)",
      },
    },
    CAP,
    undefined,
    { method: "POST", body: JSON.stringify(payload) },
  );
  const body = decodeHtml(raw);
  if (looksLikeBotChallenge(body)) throw new Error("bot_challenge");
  if (raw.statusCode >= 400) throw new Error(`http_${raw.statusCode}`);
  const json = JSON.parse(body) as { TenderCount?: number; TenderList?: RawAbuDhabiTender[] };
  return { count: json.TenderCount ?? 0, list: json.TenderList ?? [], status: raw.statusCode };
}

export class AbuDhabiAdgpgAdapter implements SourceAdapter {
  readonly name = ADAPTER;
  readonly version = VERSION;
  readonly country = COUNTRY;
  readonly domains = ["adgpg.gov.ae", "www.adgpg.gov.ae"];

  profile(): SourceAccessProfile {
    return {
      source: ADAPTER,
      country: COUNTRY,
      wallClass: "open",
      paths: { tender: "api" },
      officialChannel: { available: true, kind: "api", url: LIST_API, note: "public JSON API, no auth (POST offset/limit)" },
      proxyNeeded: false,
      botChallenge: false,
      firecrawlDependent: false,
      notes: ["POST /SCAPI/ADGEs/AlMaqtaa/Tender/List → {TenderCount, TenderList[]}; offset/limit pagination; native ISO dates."],
    };
  }

  async collect(opts: AdapterRunOptions = {}): Promise<AdapterRunResult> {
    const startedAt = opts.now ?? new Date().toISOString();
    const limit = PAGE_LIMIT;
    const pageCap = Math.max(1, Math.min(opts.maxPages ?? SAFETY_PAGES, SAFETY_PAGES)); // walk ALL by default
    const warnings: string[] = [];
    const records: OpportunityRecord[] = [];
    const seen = new Set<string>();
    let pagesFetched = 0;
    let totalCount: number | undefined;
    let countStable = true;
    let stopReason: string | undefined;
    let offset = 0;

    for (let p = 0; p < pageCap; p++) {
      let page: { count: number; list: RawAbuDhabiTender[]; status: number };
      try {
        page = await fetchListPage(offset, limit);
      } catch (e) {
        warnings.push(`list@offset${offset}: ${e instanceof Error ? e.message : String(e)}`);
        stopReason = "fetch_error";
        break;
      }
      pagesFetched++;
      if (totalCount === undefined) {
        totalCount = page.count;
      } else if (page.count !== totalCount) {
        countStable = false;
        warnings.push(`TenderCount drift: ${totalCount} → ${page.count} at offset ${offset}`);
      }
      if (page.list.length === 0) {
        stopReason = "exhausted";
        break;
      }
      for (const t of page.list) {
        const rec = parseAbuDhabiTender(t, HUMAN_PAGE, startedAt);
        if (seen.has(rec.opportunityId)) continue; // offset/limit overlap guard
        seen.add(rec.opportunityId);
        records.push(rec);
      }
      offset += limit;
      if (totalCount !== undefined && offset >= totalCount) {
        stopReason = "exhausted";
        break;
      }
    }
    if (!stopReason) stopReason = "page_cap";

    // no-silent-cap guard: we must have collected every advertised record
    const complete = totalCount !== undefined && records.length >= totalCount;
    if (totalCount !== undefined && records.length < totalCount && stopReason !== "fetch_error") {
      warnings.push(`⚠ SILENT CAP: collected ${records.length} < TenderCount ${totalCount} (stop=${stopReason})`);
    }
    warnings.push(`TenderCount=${totalCount ?? "?"} collected=${records.length} countStable=${countStable} complete=${complete}`);

    const pagination: PaginationState = {
      mechanism: "api_offset_limit",
      pagesFetched,
      totalPagesKnown: totalCount !== undefined ? Math.ceil(totalCount / limit) : undefined,
      moreAvailable: totalCount !== undefined ? records.length < totalCount : false,
      truncatedByCap: stopReason === "page_cap",
      stopReason,
    };

    return {
      source: ADAPTER,
      records,
      access: this.profile(),
      pagination,
      stats: {
        pagesFetched,
        recordCount: records.length,
        byType: tallyTypes(records),
        extractionModes: tallyModes(records),
        warnings,
        startedAt,
        finishedAt: opts.now ?? new Date().toISOString(),
      },
    };
  }
}

export const abuDhabiAdgpgAdapter = new AbuDhabiAdgpgAdapter();
