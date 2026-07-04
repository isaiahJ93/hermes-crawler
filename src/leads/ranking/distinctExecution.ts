// Phase-8.1 Move 5 (frozen document universe) + Move 6 (distinct document
// execution path) + Move 8 support (pilot-handler distinctness).
//
// Fixes the Phase-8 non-distinct-pilot problem by ENFORCING distinctness in code:
// each pilot has its own mission type + execution ID + artifact schema; a
// document pilot that runs no document work, or produces an artifact identical to
// another pilot, FAILS.

import { discoverDocument, type ProcurementDocumentCandidate } from "./documentRanking";

// ── Move 5 — frozen procurement-document universe ───────────────────────────

export interface DocumentUniverse {
  frozenAt: string;
  candidates: ProcurementDocumentCandidate[];
  count: number;
  bySourceAuthority: Record<string, number>;
  sourceLimited: boolean; // fewer than the target of 100
  note: string;
}

export const DOCUMENT_TARGET = 100;

/** Freeze a procurement-document candidate set BEFORE ranking. Dedups mirrors by
 *  URL; reports source-limited honestly if under target. */
export function freezeDocumentUniverse(rawLinks: Array<{ sourceId: string; url: string; anchorText?: string; referringPage?: string; publishedAt?: string; sourceAuthority: string }>, frozenAt: string): DocumentUniverse {
  const seen = new Set<string>();
  const candidates: ProcurementDocumentCandidate[] = [];
  for (const l of rawLinks) {
    if (seen.has(l.url)) continue;
    seen.add(l.url);
    candidates.push(discoverDocument({ candidateId: `doc.${candidates.length}`, sourceId: l.sourceId, url: l.url, anchorText: l.anchorText, referringPage: l.referringPage, publishedAt: l.publishedAt, sourceAuthority: l.sourceAuthority }));
  }
  const bySourceAuthority: Record<string, number> = {};
  for (const c of candidates) bySourceAuthority[c.sourceAuthority] = (bySourceAuthority[c.sourceAuthority] ?? 0) + 1;
  const sourceLimited = candidates.length < DOCUMENT_TARGET;
  return {
    frozenAt, candidates, count: candidates.length, bySourceAuthority, sourceLimited,
    note: sourceLimited ? `source-limited: ${candidates.length} valid public documents (< target ${DOCUMENT_TARGET})` : `${candidates.length} candidates`,
  };
}

// ── Move 6/8 — distinct execution path enforcement ──────────────────────────

export type PilotMode = "news_index_recovery" | "document_yield" | "powered_commercial_proof";

export interface PilotExecutionRecord {
  pilotMode: PilotMode;
  executionId: string;
  artifactSchema: string; // a schema fingerprint (the artifact's top-level key set)
  documentCandidateCount: number;
  documentFetchJobs: number;
  documentExtractionJobs: number;
  articleEnrichmentJobs: number;
  ledgerId: string;
}

// Deterministic execution id from mode + a run salt (passed in; no Date.now).
export function executionId(mode: PilotMode, runSalt: string): string {
  return `exec.${mode}.${runSalt}`;
}

export interface DistinctnessCheck { ok: boolean; failures: string[] }

/** Assert a document pilot actually executed the document path (Move 6). */
export function assertDocumentPilotDistinct(rec: PilotExecutionRecord): DistinctnessCheck {
  const failures: string[] = [];
  if (rec.pilotMode !== "document_yield") failures.push(`pilotMode is ${rec.pilotMode}, expected document_yield`);
  if (rec.documentCandidateCount <= 0) failures.push("document candidate count is 0");
  if (rec.documentFetchJobs <= 0) failures.push("no document-fetch jobs executed");
  if (rec.documentExtractionJobs <= 0) failures.push("no document-extraction jobs executed");
  if (rec.articleEnrichmentJobs > 0) failures.push("article-enrichment jobs were substituted into the document pilot");
  return { ok: failures.length === 0, failures };
}

/** Assert two pilot artifacts are NOT identical (Move 8): different execution
 *  ids, different schemas or different content hashes. */
export function assertPilotsDistinct(a: { executionId: string; artifactHash: string; schema: string }, b: { executionId: string; artifactHash: string; schema: string }): DistinctnessCheck {
  const failures: string[] = [];
  if (a.executionId === b.executionId) failures.push(`shared execution id ${a.executionId}`);
  if (a.artifactHash === b.artifactHash) failures.push("byte-identical artifacts");
  return { ok: failures.length === 0, failures };
}

/** Assert the powered pilot executed ALL required arms (Move 8/9). */
export function assertPoweredArmsPresent(executedArms: string[], requiredArms: string[]): DistinctnessCheck {
  const missing = requiredArms.filter((a) => !executedArms.includes(a));
  return { ok: missing.length === 0, failures: missing.map((a) => `missing arm ${a}`) };
}
