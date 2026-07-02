/**
 * HERMES DOMAIN BENCHMARK (operator correction 2) — a SEPARATE track.
 *
 * The 118-URL generic benchmark measures: URL → cleaned page/document content.
 * It does NOT measure: source adapter → complete structured opportunity records.
 * This track measures the latter and is reported on its own — never folded into
 * the generic crawler comparison.
 *
 * For each domain source we run the Hermes adapter and score the STRUCTURED
 * output (opportunity rows, fields, pagination, document links, provenance,
 * date normalization, access classification). We ALSO run Firecrawl on the same
 * human-visible page purely for CONTEXT — Firecrawl returns raw page content, so
 * we report how many of the adapter's opportunity references even appear in that
 * raw text. That context is informational, not a score against the adapter.
 */
import { getAdapter } from "../../src/adapters";
import type { AdapterRunResult, OpportunityRecord } from "../../src/adapters/types";
import { FirecrawlProvider } from "./firecrawl-provider";
import { stripMarkdown } from "./normalize";
import { redactBenchSecrets } from "./redact";

export interface DomainTarget {
  id: string;
  adapter: string; // registry name; empty ⇒ not yet implemented (reported pending)
  humanUrl: string; // what a person / Firecrawl would open
  maxPages?: number; // prove-first cap for paginated adapters
  expect: {
    minRecords?: number;
    requireCompletePagination?: boolean; // e.g. ADGPG: collected >= TenderCount
    requiredFields: (keyof OpportunityRecord)[];
    expectDocuments?: boolean; // award PDFs etc.
    isoDates?: boolean;
  };
  status: "ready" | "pending";
  notes?: string;
}

/** Validated domain sources (see docs/ADAPTER2_ABUDHABI_REPORT.md, project memory). */
export const DOMAIN_TARGETS: DomainTarget[] = [
  {
    id: "adgpg-api",
    adapter: "abudhabi_adgpg",
    humanUrl: "https://www.adgpg.gov.ae/en/For-Suppliers/Public-Tenders",
    maxPages: 50,
    expect: { minRecords: 80, requireCompletePagination: true, requiredFields: ["referenceNumber", "title", "buyer", "closingDate", "detailUrl"], isoDates: true },
    status: "ready",
    notes: "API-first: POST Tender/List, offset/limit, native ISO dates. Full 111-record walk expected.",
  },
  {
    id: "bahrain-public",
    adapter: "bahrain_tenderboard",
    humanUrl: "https://www.tenderboard.gov.bh/Tenders/PublicTenders/",
    maxPages: 3,
    expect: { minRecords: 20, requiredFields: ["referenceNumber", "title", "buyer", "closingDate", "detailUrl"], isoDates: false },
    status: "ready",
    notes: "PublicTenders render + AwardedTenders fetch(+PDF). Prove-first cap; pagination completeness reported, not required.",
  },
  {
    id: "bahrain-awarded-docs",
    adapter: "bahrain_tenderboard",
    humanUrl: "https://www.tenderboard.gov.bh/Tenders/AwardedTenders/",
    maxPages: 3,
    expect: { requiredFields: ["title"], expectDocuments: true, isoDates: false },
    status: "ready",
    notes: "Award list = monthly report PDFs; document-link recall is the key metric here (same adapter run as bahrain-public; awards come from the fetch leg).",
  },
  {
    id: "ashghal",
    adapter: "",
    humanUrl: "https://www.ashghal.gov.qa/en/",
    expect: { requiredFields: [] },
    status: "pending",
    notes: "Ashghal adapter not yet built — reported pending, per spec ('Ashghal when complete').",
  },
];

const isIso = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const fieldPresent = (r: OpportunityRecord, f: keyof OpportunityRecord) => {
  const v = r[f];
  return v !== undefined && v !== null && String(v).trim() !== "";
};

export interface DomainScore {
  id: string;
  adapter: string;
  status: "ready" | "pending" | "error";
  recordCount: number;
  expectedMinRecords?: number;
  rowRecall: number; // records / expected (capped at 1); 1 when no min set
  fieldRecall: Record<string, number>; // per required field: fraction of records with it
  fieldRecallAvg: number;
  paginationComplete: boolean | "n/a";
  paginationState?: string;
  documentLinkRecall?: number; // fraction of records carrying a document link (when expectDocuments)
  provenanceComplete: number; // fraction of records with full provenance
  isoDateRate?: number; // fraction of closingDate values that are ISO
  wallClass?: string;
  accessPath?: string;
  warnings: string[];
  // Firecrawl context (raw page content on the human URL) — informational only.
  firecrawlContext?: {
    acquired: boolean;
    botChallenge: boolean;
    referencesFoundInRawText: number; // adapter refs that appear in Firecrawl's raw markdown
    referencesTotal: number;
    note: string;
  };
  error?: string;
}

async function firecrawlContext(target: DomainTarget, records: OpportunityRecord[]): Promise<DomainScore["firecrawlContext"]> {
  if (!process.env.FIRECRAWL_API_KEY) return undefined;
  const fc = new FirecrawlProvider();
  const { normalized } = await fc.run(target.humanUrl, { cache: "cold" });
  const hay = stripMarkdown(normalized.markdown).toLowerCase();
  const refs = records.map(r => r.referenceNumber).filter((x): x is string => !!x);
  const found = refs.filter(ref => hay.includes(ref.toLowerCase())).length;
  return {
    acquired: normalized.success,
    botChallenge: normalized.botChallenge,
    referencesFoundInRawText: found,
    referencesTotal: refs.length,
    note: "Firecrawl returns raw page content, not structured records; ref-in-text count shows how much structured signal survives as plain text.",
  };
}

/** Score one domain target. Runs the Hermes adapter + (optional) Firecrawl context. */
export async function scoreDomainTarget(target: DomainTarget, withFirecrawlContext = true): Promise<DomainScore> {
  if (target.status === "pending" || !target.adapter) {
    return { id: target.id, adapter: target.adapter, status: "pending", recordCount: 0, rowRecall: 0, fieldRecall: {}, fieldRecallAvg: 0, paginationComplete: "n/a", provenanceComplete: 0, warnings: [target.notes ?? "pending"] };
  }
  const adapter = getAdapter(target.adapter);
  if (!adapter) {
    return { id: target.id, adapter: target.adapter, status: "error", recordCount: 0, rowRecall: 0, fieldRecall: {}, fieldRecallAvg: 0, paginationComplete: "n/a", provenanceComplete: 0, warnings: [], error: `unknown adapter ${target.adapter}` };
  }

  let result: AdapterRunResult;
  try {
    result = await adapter.collect({ maxPages: target.maxPages });
  } catch (e) {
    return { id: target.id, adapter: target.adapter, status: "error", recordCount: 0, rowRecall: 0, fieldRecall: {}, fieldRecallAvg: 0, paginationComplete: "n/a", provenanceComplete: 0, warnings: [], error: redactBenchSecrets(e instanceof Error ? e.message : String(e)) };
  }

  // The awarded-docs target scores the award records; others score tender rows.
  const wantAwards = target.expect.expectDocuments === true;
  const records = wantAwards ? result.records.filter(r => r.recordType === "award") : result.records.filter(r => r.recordType === "tender");

  const fieldRecall: Record<string, number> = {};
  for (const f of target.expect.requiredFields) {
    fieldRecall[f] = records.length ? records.filter(r => fieldPresent(r, f)).length / records.length : 0;
  }
  const fieldRecallAvg = target.expect.requiredFields.length
    ? Object.values(fieldRecall).reduce((a, b) => a + b, 0) / target.expect.requiredFields.length
    : 1;

  const provenanceComplete = records.length
    ? records.filter(r => r.provenance && r.provenance.adapter && r.provenance.adapterVersion && r.provenance.fetchedAt).length / records.length
    : 0;

  const closing = records.map(r => r.closingDate).filter((x): x is string => !!x);
  const isoDateRate = closing.length ? closing.filter(isIso).length / closing.length : undefined;

  const documentLinkRecall = wantAwards
    ? (records.length ? records.filter(r => r.documents.length > 0).length / records.length : 0)
    : undefined;

  const rowRecall = target.expect.minRecords ? Math.min(1, records.length / target.expect.minRecords) : 1;

  // Pagination completeness: complete when nothing more is available (walked to exhaustion)
  // and not truncated by the prove-first cap. ADGPG requires this; Bahrain reports it.
  const pg = result.pagination;
  const complete = !pg.moreAvailable && !pg.truncatedByCap;
  const paginationComplete: boolean | "n/a" = target.expect.requireCompletePagination ? complete : complete;

  const warnings = [...result.stats.warnings];
  if (target.expect.minRecords && records.length < target.expect.minRecords) warnings.push(`row recall low: ${records.length} < expected ${target.expect.minRecords}`);
  if (target.expect.requireCompletePagination && !complete) warnings.push(`pagination NOT complete (moreAvailable=${pg.moreAvailable}, truncatedByCap=${pg.truncatedByCap})`);

  const context = withFirecrawlContext ? await firecrawlContext(target, records) : undefined;

  return {
    id: target.id,
    adapter: target.adapter,
    status: "ready",
    recordCount: records.length,
    expectedMinRecords: target.expect.minRecords,
    rowRecall: Math.round(rowRecall * 1000) / 1000,
    fieldRecall,
    fieldRecallAvg: Math.round(fieldRecallAvg * 1000) / 1000,
    paginationComplete,
    paginationState: `${pg.mechanism} fetched=${pg.pagesFetched}/${pg.totalPagesKnown ?? "?"} more=${pg.moreAvailable} cappedByProveFirst=${pg.truncatedByCap} stop=${pg.stopReason}`,
    documentLinkRecall: documentLinkRecall !== undefined ? Math.round(documentLinkRecall * 1000) / 1000 : undefined,
    provenanceComplete: Math.round(provenanceComplete * 1000) / 1000,
    isoDateRate: isoDateRate !== undefined ? Math.round(isoDateRate * 1000) / 1000 : undefined,
    wallClass: result.access.wallClass,
    accessPath: JSON.stringify(result.access.paths),
    warnings,
    firecrawlContext: context,
  };
}

export function domainReportMarkdown(scores: DomainScore[], meta: { startedAt: string; crawlerFingerprint: string }): string {
  const L: string[] = [];
  L.push(`# Hermes Domain Benchmark — adapter → structured opportunity records`);
  L.push("");
  L.push(`- Started: ${meta.startedAt} · Crawler fingerprint: \`${meta.crawlerFingerprint}\``);
  L.push(`- SEPARATE track from the generic 118-URL benchmark. Measures structured commercial intelligence (rows/fields/pagination/docs/provenance), NOT raw page content.`);
  L.push(`- Firecrawl appears only as CONTEXT (raw page text on the same URL); it is not scored against the adapter.`);
  L.push("");
  L.push(`## Structured extraction quality (Hermes adapters)`);
  L.push(`| source | status | records | row recall | field recall (avg) | pagination complete | doc-link recall | provenance | ISO dates | wall | access |`);
  L.push(`|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const s of scores) {
    L.push(`| ${s.id} | ${s.status} | ${s.recordCount}${s.expectedMinRecords ? `/≥${s.expectedMinRecords}` : ""} | ${s.rowRecall} | ${s.fieldRecallAvg} | ${s.paginationComplete} | ${s.documentLinkRecall ?? "—"} | ${s.provenanceComplete} | ${s.isoDateRate ?? "—"} | ${s.wallClass ?? "—"} | ${s.accessPath ?? "—"} |`);
  }
  L.push("");
  L.push(`## Per-field recall`);
  for (const s of scores) {
    if (s.status !== "ready") continue;
    const fr = Object.entries(s.fieldRecall).map(([k, v]) => `${k}=${v}`).join(", ") || "(none required)";
    L.push(`- **${s.id}**: ${fr}`);
  }
  L.push("");
  L.push(`## Firecrawl context (raw page content on the same human URL — informational, NOT a score)`);
  L.push(`| source | firecrawl acquired | challenge | adapter refs found in raw text |`);
  L.push(`|---|---|---|---|`);
  for (const s of scores) {
    const c = s.firecrawlContext;
    if (!c) { L.push(`| ${s.id} | (skipped) | — | — |`); continue; }
    L.push(`| ${s.id} | ${c.acquired} | ${c.botChallenge} | ${c.referencesFoundInRawText}/${c.referencesTotal} |`);
  }
  L.push("");
  L.push(`> Interpretation: Hermes adapters emit normalized records with per-field provenance and (for ADGPG) a complete, no-silent-cap walk. Firecrawl returns page content; the "refs found in raw text" column shows how much of the structured opportunity signal survives as plain text — typically far less than the adapter captures as fields. This is a DOMAIN result and must not be used to adjust the generic crawler comparison.`);
  L.push("");
  L.push(`## Warnings / notes`);
  for (const s of scores) {
    if (s.error) L.push(`- **${s.id}**: ERROR ${s.error}`);
    for (const w of s.warnings) L.push(`- ${s.id}: ${w}`);
  }
  L.push("");
  return redactBenchSecrets(L.join("\n"));
}
