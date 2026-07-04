// Phase-7 Moves 15+16 — gold corpus v5 + production ranking eval tests.

import { describe, expect, it } from "vitest";
import { GOLD_V5_CASES, GOLD_V5_VERSION, goldV5Categories } from "../../../bench/leads/goldV5";
import { runRankStage } from "../../../src/leads/ranking/rankScaleEval";

describe("gold corpus v5 (Move 15)", () => {
  it("versioned + ratified + rationale + evidence on every case", () => {
    expect(GOLD_V5_VERSION).toBe("leads-gold-v5.0");
    for (const g of GOLD_V5_CASES) { expect(g.ratified).toBe(true); expect(g.rationale.length).toBeGreaterThan(8); expect(g.evidence.length).toBeGreaterThan(0); }
  });
  it("covers ranking + monitoring-normalisation + yield categories", () => {
    const cats = goldV5Categories();
    for (const need of ["award_article_high", "generic_partnership_low", "corporate_about_low", "stale_award_decay", "entity_boost", "high_volume_budget_cap", "exploration_recovery", "dynamic_banner_suppression", "true_deadline_change", "ranked_body_to_edge", "incomplete_path_structural", "snippet_only_rejection"]) {
      expect(cats).toContain(need);
    }
  });
});

describe("production ranking & yield eval (Move 16)", () => {
  it("1k / 5k stages: deterministic ranking, hard bars held, corporate does not dominate top band", () => {
    for (const n of [1000, 5000]) {
      const r = runRankStage(`stage-${n}`, n, { restartAt: Math.floor(n / 2) });
      expect(r.rankingDeterministic).toBe(true);
      expect(r.duplicateGraphEdges).toBe(0);
      expect(r.duplicateBodies).toBe(0);
      expect(r.unsupportedAcceptedEdges).toBe(0);
      expect(r.winnerBidderConfusion).toBe(0);
      expect(r.lostCompletedWork).toBe(0);
      expect(r.topBandCorporateDominance).toBeLessThanOrEqual(0.5);
      expect(r.ok).toBe(true);
    }
  });
});
