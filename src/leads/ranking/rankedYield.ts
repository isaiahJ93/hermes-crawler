// Phase-7 Moves 7-10 — ranked article/document fetch, live edge yield,
// opportunity conversion (orchestration + comparative measurement).
//
// Ties ranking → budget → fetch → body acquisition → relationship extraction →
// edge acceptance → linkage. The fetcher is injected so this is deterministic
// and testable; the live pilot supplies a real fetcher. Ranking changes fetch
// ORDER only — extraction/acceptance/promotion rules are the frozen Phase-6
// ones. The success metric is COMPARATIVE (edges per 100 bodies vs Phase-6).

import { acquireArticleBody, bodyRelevance } from "../discovery/articleBody";
import { extractRelationshipsV2 } from "../discovery/relationshipV2";
import { runAcceptancePipeline } from "../graph/edgeAcceptance";
import type { RankedCandidate } from "./budget";

export interface FetchedBodyOutcome {
  candidateId: string;
  url: string;
  priorityBand: string;
  lane: "exploit" | "medium" | "exploration";
  bodyOk: boolean;
  relevanceGrade?: string;
  relationCandidates: number;
  acceptedDirect: number;
  acceptedInferred: number;
}

export interface RankedFetchResult {
  outcomes: FetchedBodyOutcome[];
  bodiesFetched: number;
  relevantBodies: number;
  relationshipCandidates: number;
  acceptedEdges: number;
  acceptedEdgesPer100Bodies: number;
  exploitYield: { bodies: number; edges: number };
  explorationYield: { bodies: number; edges: number };
}

export interface FetchRaw { httpStatus?: number; html?: string; articleText?: string; botChallenge?: boolean }

// Default entity resolver: a well-formed company name (LLC/WLL/PJSC/…) resolves
// to a stable id. Ambiguously short names stay unresolved (never merged). The
// live pipeline can inject a graph-backed resolver instead.
function defaultResolveEntity(raw: string): string | undefined {
  const name = raw.trim();
  if (name.length < 8) return undefined; // too short → unresolved (goes to review)
  if (!/\b(?:LLC|L\.L\.C|WLL|PJSC|Co\.?|Company|Contracting|Construction|Engineering|Industries|Group|Consultants?)\b/.test(name)) return undefined;
  return `company.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_+$/g, "")}`;
}

/** Run ranked article fetch over an allocation. `fetch` is injected. The lane of
 *  each candidate is supplied so exploit-vs-exploration yield can be compared. */
export function runRankedFetch(
  allocation: Array<{ candidate: RankedCandidate; url: string; lane: "exploit" | "medium" | "exploration" }>,
  fetch: (url: string) => FetchRaw,
  now: string,
): RankedFetchResult {
  const outcomes: FetchedBodyOutcome[] = [];
  const seenContent = new Set<string>();
  for (const { candidate, url, lane } of allocation) {
    const raw = fetch(url);
    const acq = acquireArticleBody({ url, source: candidate.sourceId, sourceAuthority: "document_sourced", discoveryPath: "ranked", now, raw: { httpStatus: raw.httpStatus, html: raw.html, articleText: raw.articleText, botChallenge: raw.botChallenge }, seenContentHashes: seenContent });
    if (!acq.ok) { outcomes.push({ candidateId: candidate.candidateId, url, priorityBand: candidate.priorityBand, lane, bodyOk: false, relationCandidates: 0, acceptedDirect: 0, acceptedInferred: 0 }); continue; }
    seenContent.add(acq.body.contentHash);
    const grade = bodyRelevance(acq.body.body).grade;
    const rel = extractRelationshipsV2({ body: acq.body.body, projectEntityId: `project.${candidate.sourceId}`, projectName: candidate.sourceId, sourceUrl: url, sourceAuthority: "document_sourced", now, resolveEntity: defaultResolveEntity });
    const accepted = runAcceptancePipeline(rel.relations, () => ({ now, staleDays: 365 }));
    outcomes.push({ candidateId: candidate.candidateId, url, priorityBand: candidate.priorityBand, lane, bodyOk: true, relevanceGrade: grade, relationCandidates: rel.relations.length, acceptedDirect: accepted.acceptedDirect, acceptedInferred: accepted.acceptedInferred });
  }

  const bodies = outcomes.filter((o) => o.bodyOk);
  const edges = (os: FetchedBodyOutcome[]) => os.reduce((a, o) => a + o.acceptedDirect + o.acceptedInferred, 0);
  const exploitBodies = bodies.filter((o) => o.lane === "exploit" || o.lane === "medium");
  const exploreBodies = bodies.filter((o) => o.lane === "exploration");
  const totalEdges = edges(bodies);
  return {
    outcomes,
    bodiesFetched: bodies.length,
    relevantBodies: bodies.filter((o) => o.relevanceGrade && o.relevanceGrade !== "irrelevant").length,
    relationshipCandidates: bodies.reduce((a, o) => a + o.relationCandidates, 0),
    acceptedEdges: totalEdges,
    acceptedEdgesPer100Bodies: bodies.length ? Number(((totalEdges / bodies.length) * 100).toFixed(1)) : 0,
    exploitYield: { bodies: exploitBodies.length, edges: edges(exploitBodies) },
    explorationYield: { bodies: exploreBodies.length, edges: edges(exploreBodies) },
  };
}

/** Compare ranked yield vs a Phase-6-style unranked baseline (same bodies,
 *  original order). Returns the lift in edges-per-100-bodies. */
export function yieldLift(ranked: RankedFetchResult, baseline: RankedFetchResult): { rankedPer100: number; baselinePer100: number; liftPer100: number; rankedRelevantRate: number; baselineRelevantRate: number } {
  const rr = ranked.bodiesFetched ? ranked.relevantBodies / ranked.bodiesFetched : 0;
  const br = baseline.bodiesFetched ? baseline.relevantBodies / baseline.bodiesFetched : 0;
  return {
    rankedPer100: ranked.acceptedEdgesPer100Bodies,
    baselinePer100: baseline.acceptedEdgesPer100Bodies,
    liftPer100: Number((ranked.acceptedEdgesPer100Bodies - baseline.acceptedEdgesPer100Bodies).toFixed(1)),
    rankedRelevantRate: Number(rr.toFixed(3)),
    baselineRelevantRate: Number(br.toFixed(3)),
  };
}
