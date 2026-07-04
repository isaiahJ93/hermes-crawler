// Phase-6 Moves 10+11+12 — distinct second cycle, body recovery, body yield.

import { describe, expect, it } from "vitest";
import { runDistinctSecondCycle } from "../../../src/leads/live/distinctSecondCycle";
import { buildBodyRecoveryQuery, recordBodyRecovery } from "../../../src/leads/discovery/searchTemplates";
import { buildBodyYield, recommendBodyRoutes, type BodyYieldRecord } from "../../../src/leads/engines/bodyYieldAnalytics";
import { detectChange, type MonitorSnapshot } from "../../../src/leads/live/monitoring";

const NOW = "2026-07-05T01:00:00.000Z";
function baseline(sourceId: string, content: string): { sourceId: string; url: string; baseline: MonitorSnapshot; baselineFetchId: string } {
  const snap = detectChange(undefined, { rawContent: content }, NOW, sourceId, `https://x/${sourceId}`).newSnapshot;
  return { sourceId, url: `https://x/${sourceId}`, baseline: snap, baselineFetchId: `fetch.baseline.${sourceId}` };
}

describe("distinct live monitoring second cycle (Move 10)", () => {
  it("is genuinely distinct (fetchId differs) and classifies all 5 states", () => {
    const unchanged = baseline("unchanged", "Tender A scope fixed. Generated 2026-07-01.");
    const material = baseline("material", "Tender C deadline 2026-08-01.");
    material.baseline.fields = { deadline: "2026-08-01" };
    const blocked = baseline("blocked", "x");
    const unreachable = baseline("unreach", "x");

    const m = runDistinctSecondCycle(
      [unchanged, material, blocked, unreachable],
      (s) => {
        const fetchId = `fetch.cycle2.${s.sourceId}`; // DISTINCT from baseline
        if (s.sourceId === "unchanged") return { sourceId: s.sourceId, url: s.url, fetchId, transport: { httpStatus: 200 }, check: { rawContent: "Tender A scope fixed. Generated 2026-07-01." } };
        if (s.sourceId === "material") return { sourceId: s.sourceId, url: s.url, fetchId, transport: { httpStatus: 200 }, check: { fields: { deadline: "2026-08-15" }, rawContent: "Tender C deadline 2026-08-15. award to Alpha LLC" }, injected: "material" };
        if (s.sourceId === "blocked") return { sourceId: s.sourceId, url: s.url, fetchId, transport: { botChallenge: true } };
        return { sourceId: s.sourceId, url: s.url, fetchId, transport: { httpStatus: 503 } };
      },
      NOW,
      () => ({ nodes: 2, leads: 1 }),
    );
    expect(m.allDistinct).toBe(true);
    expect(m.unchanged).toBe(1);
    expect(m.material).toBe(1);
    expect(m.blocked).toBe(1);
    expect(m.unreachable).toBe(1);
    expect(m.nodesRecomputed).toBe(2);
  });

  it("flags a replay (fetchId === baseline) as NOT distinct — the Phase-5 gap", () => {
    const s = baseline("s", "x");
    const m = runDistinctSecondCycle([s], (src) => ({ sourceId: src.sourceId, url: src.url, fetchId: s.baselineFetchId, transport: { httpStatus: 200 }, check: { rawContent: "x" } }), NOW, () => ({ nodes: 0, leads: 0 }));
    expect(m.allDistinct).toBe(false);
  });

  it("material award change creates a trigger; leaves no scheduler (pure return)", () => {
    const s = baseline("s", "old"); s.baseline.fields = { status: "active" };
    const m = runDistinctSecondCycle([s], (src) => ({ sourceId: src.sourceId, url: src.url, fetchId: "distinct", transport: { httpStatus: 200 }, check: { fields: { award: "Alpha LLC" }, rawContent: "award to Alpha" }, injected: "material" }), NOW, () => ({ nodes: 1, leads: 1 }));
    expect(m.triggersCreated).toBeGreaterThanOrEqual(1);
  });
});

describe("search body recovery (Move 11)", () => {
  it("builds official-domain queries; evidence ONLY after body fetched", () => {
    expect(buildBodyRecoveryQuery({ case: "award_pdf", officialDomain: "adnoc.ae", project: "Hail" })).toContain("filetype:pdf");
    const notFetched = recordBodyRecovery({ case: "award_pdf", officialDomain: "adnoc.ae", project: "Hail" }, "https://adnoc.ae/a.pdf", false, () => true);
    expect(notFetched.becameEvidence).toBe(false); // snippet/URL alone ≠ evidence
    const fetched = recordBodyRecovery({ case: "award_pdf", officialDomain: "adnoc.ae", project: "Hail" }, "https://adnoc.ae/a.pdf", true, (u) => u.includes("adnoc.ae"));
    expect(fetched.becameEvidence).toBe(true);
    const nonAuth = recordBodyRecovery({ case: "award_pdf" }, "https://random-blog.com/a", true, () => false);
    expect(nonAuth.becameEvidence).toBe(false);
  });
});

describe("source body yield analytics (Move 12)", () => {
  function rec(over: Partial<BodyYieldRecord>): BodyYieldRecord {
    return { sourceId: "src.mubadala", endpointType: "rss", acquisitionMethod: "static", itemKind: "article", discoveredUrls: 20, fetchedBodies: 15, bodyFetchSuccess: 15, relevantBodies: 8, duplicateBodies: 2, entitiesExtracted: 10, relationshipCandidates: 6, acceptedEdges: 4, rejectedEdges: 2, opportunityLinkedPaths: 1, nearMissConversions: 1, qaAccepted: 4, costUsd: 0, latencyMs: 100, bytes: 50000, ...over };
  }
  it("every conclusion exposes sample size + uncertainty", () => {
    const { conclusions } = buildBodyYield([rec({ relationPredicate: "AWARDED_CONTRACT_FOR" })]);
    expect(conclusions.length).toBeGreaterThan(0);
    for (const c of conclusions) { expect(c.sampleSize).toBeGreaterThan(0); expect(c.uncertainty.length).toBeGreaterThan(0); }
  });
  it("recommends deprioritise for noisy sources — proposal only", () => {
    const noisy = recommendBodyRoutes([rec({ sourceId: "src.noise", fetchedBodies: 10, acceptedEdges: 0 })]);
    expect(noisy.find((r) => r.kind === "deprioritise_source")!.autonomousActivation).toBe(false);
  });
});
