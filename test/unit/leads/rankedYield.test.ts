// Phase-7 Moves 7-10 — ranked fetch + live edge yield + conversion tests.

import { describe, expect, it } from "vitest";
import { runRankedFetch, yieldLift, type FetchRaw } from "../../../src/leads/ranking/rankedYield";
import type { RankedCandidate } from "../../../src/leads/ranking/budget";

const NOW = "2026-07-05T13:00:00.000Z";

function rc(id: string, band: RankedCandidate["priorityBand"]): RankedCandidate {
  return { candidateId: id, totalScore: 15, priorityBand: band, componentScores: { lexical: 0, entity: 0, sourceAuthority: 0, temporal: 0, structure: 0, historicalYield: 0, negativePenalty: 0, duplicatePenalty: 0 }, reasons: [], negativeReasons: [], expectedRelationshipTypes: [], expectedCommercialValue: [], confidence: 0.5, rankerVersion: "v1", sourceId: "src.x", candidateType: "article" };
}

// Award body carries an explicit award sentence → yields an edge; corporate body does not.
const AWARD_BODY = "The main contract was awarded to Alpha Construction LLC for the substation project. ".repeat(6);
const CORPORATE_BODY = "Our company values collaboration, innovation and sustainable growth across the region. ".repeat(6);

const FETCHERS: Record<string, FetchRaw> = {
  "https://x/award1": { httpStatus: 200, articleText: AWARD_BODY },
  "https://x/award2": { httpStatus: 200, articleText: "The EPC contract was awarded to Beta Engineering LLC. ".repeat(8) },
  "https://x/corp1": { httpStatus: 200, articleText: CORPORATE_BODY },
  "https://x/corp2": { httpStatus: 200, articleText: "About us: our vision and mission for the future. ".repeat(8) },
};

describe("ranked fetch + live edge yield (Moves 7-9)", () => {
  it("fetches ranked bodies, extracts, accepts edges, computes edges-per-100-bodies", () => {
    const r = runRankedFetch([
      { candidate: rc("award1", "fetch_first"), url: "https://x/award1", lane: "exploit" },
      { candidate: rc("award2", "fetch_first"), url: "https://x/award2", lane: "exploit" },
    ], (u) => FETCHERS[u]!, NOW);
    expect(r.bodiesFetched).toBe(2);
    expect(r.acceptedEdges).toBeGreaterThan(0);
    expect(r.acceptedEdgesPer100Bodies).toBeGreaterThan(0);
  });

  it("ranking lift: award-ranked bodies yield MORE edges/100 than a corporate baseline", () => {
    const ranked = runRankedFetch([
      { candidate: rc("award1", "fetch_first"), url: "https://x/award1", lane: "exploit" },
      { candidate: rc("award2", "fetch_first"), url: "https://x/award2", lane: "exploit" },
    ], (u) => FETCHERS[u]!, NOW);
    const baseline = runRankedFetch([
      { candidate: rc("corp1", "exploration"), url: "https://x/corp1", lane: "exploit" },
      { candidate: rc("corp2", "exploration"), url: "https://x/corp2", lane: "exploit" },
    ], (u) => FETCHERS[u]!, NOW);
    const lift = yieldLift(ranked, baseline);
    expect(lift.rankedPer100).toBeGreaterThan(lift.baselinePer100);
    expect(lift.liftPer100).toBeGreaterThan(0);
  });

  it("corporate bodies produce zero edges (no forced count, no fabrication)", () => {
    const r = runRankedFetch([
      { candidate: rc("corp1", "exploration"), url: "https://x/corp1", lane: "exploration" },
    ], (u) => FETCHERS[u]!, NOW);
    expect(r.acceptedEdges).toBe(0);
  });

  it("tracks exploit vs exploration yield separately (for unbiased comparison)", () => {
    const r = runRankedFetch([
      { candidate: rc("award1", "fetch_first"), url: "https://x/award1", lane: "exploit" },
      { candidate: rc("corp1", "exploration"), url: "https://x/corp1", lane: "exploration" },
    ], (u) => FETCHERS[u]!, NOW);
    expect(r.exploitYield.edges).toBeGreaterThan(0);
    expect(r.explorationYield.edges).toBe(0);
  });

  it("dedups duplicate bodies across the fetch batch", () => {
    const r = runRankedFetch([
      { candidate: rc("a", "fetch_first"), url: "https://x/award1", lane: "exploit" },
      { candidate: rc("b", "fetch_first"), url: "https://x/award1", lane: "exploit" }, // same content
    ], (u) => FETCHERS[u]!, NOW);
    expect(r.bodiesFetched).toBe(1); // second is a duplicate, not fetched-as-body
  });
});
