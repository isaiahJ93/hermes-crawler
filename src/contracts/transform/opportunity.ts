// M2 transformer — AdapterRunResult → OpportunityPackage[] + CoverageReport (+ bundles).
//
// PURE MAPPING. Every value is copied or mechanically derived from the adapter
// record; nothing is enriched, guessed, or backfilled. Missing values stay
// missing (optional fields) — a blank beats a hallucination.

import type { AdapterRunResult, OpportunityRecord } from "../../adapters/types";
import type { Jurisdiction, OpportunityKind, RetrievalTier } from "../enums";
import type {
  CoverageReport,
  OpportunityPackage,
  SourceDocumentBundle,
  SourceRef,
} from "../types";

// ISO2 → contracts jurisdiction. Unlisted countries are GLOBAL (never guessed).
const JURISDICTION_BY_ISO2: Record<string, Jurisdiction> = {
  AE: "UAE",
  SA: "KSA",
  QA: "QA",
  BH: "BH",
  OM: "OM",
  KW: "KW",
  AU: "AU", // D1: Australia is first-class, never GLOBAL
};

// How the adapter actually reached the source → retrieval tier (design note).
const RETRIEVAL_BY_MODE: Record<OpportunityRecord["extractionMode"], RetrievalTier> = {
  fetch: "headless_fetch",
  api: "headless_fetch",
  pdf: "headless_fetch",
  render: "browser_retrieval",
};

// Adapter source id → region label, ONLY where the region is part of the source's
// own identity (ADGPG is the Abu Dhabi Government Procurement Gateway).
const REGION_BY_SOURCE: Record<string, string> = {
  abudhabi_adgpg: "Abu Dhabi",
};

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "unknown"
  );
}

function sourceRefOf(record: OpportunityRecord): SourceRef {
  return {
    sourceUrl: record.sourceUrl,
    retrievalTier: RETRIEVAL_BY_MODE[record.extractionMode],
    // The adapter reads the buyer's own portal — portal_sourced by construction.
    sourceTier: "portal_sourced",
    fetchedAt: record.provenance.fetchedAt,
  };
}

export interface OpportunityTransformResult {
  packages: OpportunityPackage[];
  bundles: SourceDocumentBundle[];
  coverage: CoverageReport;
}

export function transformAdapterRun(
  run: AdapterRunResult,
  jobId: string,
): OpportunityTransformResult {
  const packages: OpportunityPackage[] = [];
  const bundles: SourceDocumentBundle[] = [];

  for (const record of run.records) {
    const source = sourceRefOf(record);
    const opportunityId = `${record.source}:${record.opportunityId}`;
    const buyerName = record.buyer ?? "UNKNOWN";
    const buyerId =
      record.buyer !== undefined
        ? `buyer.${slugify(record.source)}.${slugify(record.buyer)}`
        : `buyer.${slugify(record.source)}.unknown`;

    const bundle: SourceDocumentBundle = {
      bundleId: `bundle:${opportunityId}`,
      opportunityId,
      documents: record.documents.map((doc, i) => ({
        documentId: `doc:${opportunityId}:${i}`,
        url: doc.url,
        title: doc.title,
        fileType: doc.fileType,
        sizeBytes: doc.sizeBytes,
        // The adapter listed the document; per-document fetch status is not
        // recorded in the run output, so it is honestly "not_fetched" here.
        documentStatus: "not_fetched",
        source,
      })),
    };
    if (bundle.documents.length > 0) bundles.push(bundle);

    packages.push({
      opportunityId,
      buyerId,
      buyer: {
        name: buyerName,
        jurisdiction: JURISDICTION_BY_ISO2[record.country] ?? "GLOBAL",
        source,
      },
      kind: record.recordType as OpportunityKind,
      ...(record.closingDate
        ? {
            deadline: {
              closingDate: record.closingDate,
              openingDate: record.openingDate,
              ...(record.closingDateTimezone ? { timezone: record.closingDateTimezone } : {}),
              source,
            },
          }
        : {}),
      geography: {
        country: record.country,
        emirateOrRegion: REGION_BY_SOURCE[record.source],
      },
      category: record.category,
      title: record.title,
      referenceNumber: record.referenceNumber,
      status: record.status,
      detailUrl: record.detailUrl,
      sourceDocuments: bundle.documents.map((d) => d.documentId),
      confidence: record.confidence,
      humanReviewRequired: false,
      firstSeenAt: record.provenance.fetchedAt,
      lastConfirmedAt: record.provenance.fetchedAt,
      changeHistory: [],
      provenance: [source],
    });
  }

  const listRetrieval: RetrievalTier = run.records.some((r) => r.extractionMode === "render")
    ? "browser_retrieval"
    : "headless_fetch";

  const coverage: CoverageReport = {
    jobId,
    targetsPlanned: 1,
    targetsCovered: run.records.length > 0 ? 1 : 0,
    sourcesAttempted: [
      {
        url: run.records[0]?.sourceUrl ?? run.source,
        outcome: run.records.length > 0 ? "collected" : "none_found",
        retrievalTier: listRetrieval,
        reason: `adapter ${run.source}: ${run.records.length} records, stop=${run.pagination.stopReason ?? "n/a"}`,
      },
    ],
    // A prove-first cap is a DISCLOSED cap: it must be explained here, never silent.
    silentCaps: run.pagination.truncatedByCap
      ? [
          `pagination truncated by cap: ${run.pagination.pagesFetched} pages fetched, more available (${run.pagination.stopReason ?? "cap"})`,
        ]
      : [],
    paginationStates: [run.pagination],
  };

  return { packages, bundles, coverage };
}
