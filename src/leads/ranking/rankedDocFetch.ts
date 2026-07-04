// Phase-8 Move 8 — ranked document fetch and extraction (orchestration).
//
// Rank → budget → safe fetch → MIME validation → extraction (reusing table v3) →
// procurement records. Deterministic + injectable for tests; the live pilot
// supplies a real fetcher. Winner/bidder/prequalification distinctions are the
// frozen table-v3 rules; ranking never creates an edge.

import { fetchDocumentSafely } from "../discovery/documentBody";
import { extractProcurementRecords, type ProcurementTableRecord } from "../discovery/procurementTableV3";
import type { ProcurementDocumentCandidate, DocumentRankResult } from "./documentRanking";

export interface DocFetchRaw {
  httpStatus?: number;
  contentType?: string;
  byteLength?: number;
  encryptedArchive?: boolean;
  botChallenge?: boolean;
  contentHash?: string;
  // Parsed table (from native extraction) if the document is tabular.
  table?: { headers: string[]; rows: string[][]; contextText?: string };
}

export interface DocFetchOutcome {
  candidateId: string;
  url: string;
  priorityBand: string;
  fetchOk: boolean;
  failureReason?: string;
  records: ProcurementTableRecord[];
  winnerRecords: number;
  bidderRecords: number;
  prequalRecords: number;
}

export interface RankedDocResult {
  outcomes: DocFetchOutcome[];
  documentsFetched: number;
  totalRecords: number;
  winnerRecords: number;
  bidderRecords: number;
  prequalRecords: number;
  recordsPer100Docs: number;
}

/** Fetch + extract a ranked document plan. Winner/bidder integrity is the table-
 *  v3 engine's; ranking only decided order. */
export function runRankedDocFetch(
  plan: Array<{ doc: ProcurementDocumentCandidate; rank: DocumentRankResult }>,
  fetch: (url: string) => DocFetchRaw,
  opts: { maxBytes: number; resolveCompany?: (raw: string) => string | undefined },
): RankedDocResult {
  const outcomes: DocFetchOutcome[] = [];
  const seenHashes = new Set<string>();
  for (const { doc, rank } of plan) {
    const raw = fetch(doc.url);
    const safe = fetchDocumentSafely({ url: doc.url, declaredType: doc.mimeHint?.includes("pdf") ? "pdf" : doc.mimeHint?.includes("spreadsheet") ? "xlsx" : undefined, now: "", raw: { httpStatus: raw.httpStatus, contentType: raw.contentType, byteLength: raw.byteLength, encryptedArchive: raw.encryptedArchive, botChallenge: raw.botChallenge }, maxBytes: opts.maxBytes, seenHashes, contentHash: raw.contentHash });
    if (!safe.ok) { outcomes.push({ candidateId: doc.candidateId, url: doc.url, priorityBand: rank.priorityBand, fetchOk: false, failureReason: safe.reason, records: [], winnerRecords: 0, bidderRecords: 0, prequalRecords: 0 }); continue; }
    if (raw.contentHash) seenHashes.add(raw.contentHash);
    const records = raw.table ? extractProcurementRecords({ documentId: safe.docId, tableId: `${safe.docId}.t0`, headers: raw.table.headers, rows: raw.table.rows, contextText: raw.table.contextText, resolveCompany: opts.resolveCompany }) : [];
    outcomes.push({
      candidateId: doc.candidateId, url: doc.url, priorityBand: rank.priorityBand, fetchOk: true, records,
      winnerRecords: records.filter((r) => r.recordType === "winner").length,
      bidderRecords: records.filter((r) => r.recordType === "bidder").length,
      prequalRecords: records.filter((r) => r.recordType === "prequalified").length,
    });
  }
  const fetched = outcomes.filter((o) => o.fetchOk);
  const totalRecords = fetched.reduce((a, o) => a + o.records.length, 0);
  return {
    outcomes,
    documentsFetched: fetched.length,
    totalRecords,
    winnerRecords: fetched.reduce((a, o) => a + o.winnerRecords, 0),
    bidderRecords: fetched.reduce((a, o) => a + o.bidderRecords, 0),
    prequalRecords: fetched.reduce((a, o) => a + o.prequalRecords, 0),
    recordsPer100Docs: fetched.length ? Number(((totalRecords / fetched.length) * 100).toFixed(1)) : 0,
  };
}
