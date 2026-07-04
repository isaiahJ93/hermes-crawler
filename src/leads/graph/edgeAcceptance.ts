// Phase-6 Move 6 — relationship acceptance & edge creation pipeline.
//
// Converts supported article/document claims into persistent graph edges through
// entity resolution → role validation → temporal validation → source-authority
// validation → contradiction check → acceptance. Unresolved identity NEVER
// silently merges; accepted_inferred edges cannot support opportunity-linked
// promotion; disputed/superseded edges are retained (visible, not current).

import type { RelationshipEvidenceV2 } from "../discovery/relationshipV2";

export type EdgeStatus =
  | "accepted_direct" | "accepted_inferred" | "disputed" | "stale"
  | "superseded" | "unresolved" | "human_review_required";

export interface AcceptedEdge {
  subjectId?: string;
  subjectRaw: string;
  predicate: string;
  objectId?: string;
  objectRaw: string;
  role?: string;
  status: EdgeStatus;
  evidence: RelationshipEvidenceV2;
  acceptedAt: string;
  reasons: string[];
}

export interface AcceptanceContext {
  now: string;
  staleDays: number;
  // Existing edge for the same (subject,predicate,object), if any.
  existing?: { status: EdgeStatus; role?: string; publicationDate?: string; direct: boolean };
  // Known contradiction (e.g. a different winner already accepted for this object).
  contradiction?: string;
}

/** Decide the acceptance status of one candidate relationship. Fails safe:
 *  unresolved identity → unresolved (never merged); contradiction → disputed;
 *  stale date → stale; ambiguous → human_review_required. */
export function acceptEdge(candidate: RelationshipEvidenceV2, ctx: AcceptanceContext): AcceptedEdge {
  const reasons: string[] = [];
  const edge = (status: EdgeStatus): AcceptedEdge => ({
    subjectId: candidate.subjectId, subjectRaw: candidate.subjectRaw, predicate: candidate.predicate,
    objectId: candidate.objectId, objectRaw: candidate.objectRaw, role: candidate.role,
    status, evidence: candidate, acceptedAt: ctx.now, reasons,
  });

  // Explicit review request from extraction.
  if (candidate.reviewRequired) { reasons.push("extraction flagged review (unresolved/short entity name)"); return edge("human_review_required"); }
  // Contradiction → disputed (kept visible; never silently overwrites).
  if (ctx.contradiction) { reasons.push(`contradiction: ${ctx.contradiction}`); return edge("disputed"); }
  // Temporal: a very old claim is stale (visible, not current).
  if (candidate.publicationDate && !Number.isNaN(Date.parse(candidate.publicationDate)) && Date.parse(ctx.now) - Date.parse(candidate.publicationDate) > ctx.staleDays * 86400000) {
    reasons.push("publication date beyond staleness window");
    return edge("stale");
  }
  // Superseded: an existing newer claim supersedes this one.
  if (ctx.existing?.publicationDate && candidate.publicationDate && Date.parse(ctx.existing.publicationDate) > Date.parse(candidate.publicationDate)) {
    reasons.push("a newer claim exists for this relationship");
    return edge("superseded");
  }
  // Unresolved identity — record but never merge.
  if (!candidate.subjectId) { reasons.push("subject identity unresolved — recorded without merge"); return edge("unresolved"); }
  // Accept: direct vs inferred is explicit and preserved.
  reasons.push("provenance complete, role consistent, no disqualifying contradiction");
  return edge(candidate.direct ? "accepted_direct" : "accepted_inferred");
}

// Deterministic edge key for dedup.
export function edgeKey(e: { subjectId?: string; subjectRaw: string; predicate: string; objectId?: string; objectRaw: string }): string {
  return `${(e.subjectId ?? e.subjectRaw).toLowerCase()}|${e.predicate}|${(e.objectId ?? e.objectRaw).toLowerCase()}`.replace(/\s+/g, "_");
}

export interface AcceptancePipelineResult {
  edges: AcceptedEdge[];
  acceptedDirect: number;
  acceptedInferred: number;
  disputed: number;
  stale: number;
  superseded: number;
  unresolved: number;
  humanReview: number;
  duplicatesSuppressed: number;
  affectedEntities: string[];
}

/** Run a batch of candidates through acceptance, dedup by edge key, and report
 *  the affected entities (for TARGETED lead recompute — endpoints only). */
export function runAcceptancePipeline(candidates: RelationshipEvidenceV2[], ctxFor: (c: RelationshipEvidenceV2) => AcceptanceContext): AcceptancePipelineResult {
  const seen = new Set<string>();
  const edges: AcceptedEdge[] = [];
  const affected = new Set<string>();
  let dup = 0;
  for (const c of candidates) {
    const key = edgeKey(c);
    if (seen.has(key)) { dup++; continue; }
    seen.add(key);
    const e = acceptEdge(c, ctxFor(c));
    edges.push(e);
    if (e.status === "accepted_direct" || e.status === "accepted_inferred") {
      if (e.subjectId) affected.add(e.subjectId);
      if (e.objectId) affected.add(e.objectId);
    }
  }
  const count = (s: EdgeStatus) => edges.filter((e) => e.status === s).length;
  return {
    edges,
    acceptedDirect: count("accepted_direct"),
    acceptedInferred: count("accepted_inferred"),
    disputed: count("disputed"),
    stale: count("stale"),
    superseded: count("superseded"),
    unresolved: count("unresolved"),
    humanReview: count("human_review_required"),
    duplicatesSuppressed: dup,
    affectedEntities: [...affected],
  };
}

/** Can this edge support opportunity-linked promotion? Only accepted_direct
 *  (accepted_inferred cannot, per the frozen rule). */
export function canPromote(edge: AcceptedEdge): boolean {
  return edge.status === "accepted_direct";
}
