/**
 * Change history (Phase 5 WS15). For every field/entity: first seen, last seen,
 * last confirmed, previous values and value transitions — and crucially, WHY it
 * changed: a genuine real-world change vs the source page changing vs the extractor
 * improving vs entity-resolution changing. Also produces meaningful article-update
 * summaries (WS7), ignoring page-shell noise.
 */
import type { ChangeRecord, ChangeCause, EvidenceStatus, NewsArticle } from "./types";

export interface FieldObservation {
  fieldPath: string;
  entityId: string;
  value: unknown;
  sourceUrl?: string;
  contentChanged?: boolean; // did the underlying source page change since last seen?
  extractorVersion?: string;
  resolutionVersion?: string;
  observedAt: string;
}

const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Fold a new observation into a prior change record. The cause is inferred:
 *  - source page changed  → data_genuinely_changed OR source_page_changed
 *  - same page, new value  → extractor_improved (extractor version bumped) or resolution
 */
export function recordChange(prior: ChangeRecord | undefined, obs: FieldObservation, priorExtractorVersion?: string, priorResolutionVersion?: string): ChangeRecord {
  if (!prior) {
    return { fieldPath: obs.fieldPath, entityId: obs.entityId, firstSeenAt: obs.observedAt, lastSeenAt: obs.observedAt, lastConfirmedAt: obs.observedAt, newValue: obs.value, cause: "data_genuinely_changed", status: "current", causedBySourceUrl: obs.sourceUrl };
  }
  const changed = norm(prior.newValue) !== norm(obs.value);
  if (!changed) {
    return { ...prior, lastSeenAt: obs.observedAt, lastConfirmedAt: obs.observedAt, status: "current" };
  }
  let cause: ChangeCause;
  if (obs.extractorVersion && priorExtractorVersion && obs.extractorVersion !== priorExtractorVersion) cause = "extractor_improved";
  else if (obs.resolutionVersion && priorResolutionVersion && obs.resolutionVersion !== priorResolutionVersion) cause = "entity_resolution_changed";
  else if (obs.contentChanged) cause = "data_genuinely_changed";
  else cause = "source_page_changed";
  const status: EvidenceStatus = "changed";
  return {
    fieldPath: obs.fieldPath, entityId: obs.entityId,
    firstSeenAt: prior.firstSeenAt, lastSeenAt: obs.observedAt, lastConfirmedAt: obs.observedAt,
    previousValue: prior.newValue, newValue: obs.value,
    transition: `${prior.newValue ?? "∅"} → ${obs.value ?? "∅"}`,
    causedBySourceUrl: obs.sourceUrl, cause, status,
  };
}

export interface ArticleUpdate {
  changed: boolean;
  headlineChanged: boolean;
  publishedAtChanged: boolean;
  updatedAtChanged: boolean;
  meaningfulTextChanged: boolean;
  correctionNoticed: boolean;
  addedEntities: string[];
  removedEntities: string[];
  summary: string;
}

const CORRECTION_RE = /\b(correction|corrected|clarification|updates?:|editor'?s note|an earlier version)\b/i;

/** Diff two versions of the same article, ignoring shell noise (WS7). */
export function diffArticle(prev: NewsArticle, next: NewsArticle): ArticleUpdate {
  const headlineChanged = norm(prev.headline) !== norm(next.headline);
  const publishedAtChanged = (prev.publishedAt ?? "") !== (next.publishedAt ?? "");
  const updatedAtChanged = (prev.updatedAt ?? "") !== (next.updatedAt ?? "");
  // Meaningful-text hash ignores dates/times baked into the shell; compare those.
  const meaningfulTextChanged = !!prev.meaningfulHash && !!next.meaningfulHash && prev.meaningfulHash !== next.meaningfulHash;
  const prevEnt = new Set([...prev.organisations, ...prev.people, ...prev.projects].map(norm));
  const nextEnt = new Set([...next.organisations, ...next.people, ...next.projects].map(norm));
  const addedEntities = [...nextEnt].filter(e => !prevEnt.has(e));
  const removedEntities = [...prevEnt].filter(e => !nextEnt.has(e));
  const correctionNoticed = CORRECTION_RE.test(next.articleBody ?? "") && !CORRECTION_RE.test(prev.articleBody ?? "");

  const parts: string[] = [];
  if (headlineChanged) parts.push("headline revised");
  if (correctionNoticed) parts.push("correction notice added");
  if (meaningfulTextChanged) parts.push("article body materially changed");
  if (addedEntities.length) parts.push(`${addedEntities.length} new entities mentioned`);
  if (removedEntities.length) parts.push(`${removedEntities.length} entities removed`);
  if (updatedAtChanged) parts.push("publisher updated timestamp");
  const changed = headlineChanged || meaningfulTextChanged || correctionNoticed || addedEntities.length > 0 || removedEntities.length > 0;

  return {
    changed, headlineChanged, publishedAtChanged, updatedAtChanged, meaningfulTextChanged, correctionNoticed,
    addedEntities, removedEntities,
    summary: changed ? parts.join("; ") : "no meaningful change (shell/ads/nav ignored)",
  };
}
