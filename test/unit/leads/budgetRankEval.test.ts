// Phase-7 Moves 5+6 — fetch-budget allocation + pre-fetch ranking eval tests.

import { describe, expect, it } from "vitest";
import { allocateBudget, defaultBudgetPolicy, type RankedCandidate } from "../../../src/leads/ranking/budget";
import { evaluateStrategies, rankerBeatsBaselines, type LabelledCandidate } from "../../../src/leads/ranking/rankEval";
import { computeFeatures } from "../../../src/leads/ranking/features";

const NOW = "2026-07-05T12:00:00.000Z";

function ranked(id: string, band: RankedCandidate["priorityBand"], score: number, sourceId = "s1"): RankedCandidate {
  return { candidateId: id, totalScore: score, priorityBand: band, componentScores: { lexical: 0, entity: 0, sourceAuthority: 0, temporal: 0, structure: 0, historicalYield: 0, negativePenalty: 0, duplicatePenalty: 0 }, reasons: [], negativeReasons: [], expectedRelationshipTypes: [], expectedCommercialValue: [], confidence: 0.5, rankerVersion: "v1", sourceId, candidateType: "article" };
}

describe("fetch-budget allocation (Move 5)", () => {
  it("70/20/10 exploit/medium/exploration split; reject+defer never fetched", () => {
    const cands = [
      ...Array.from({ length: 10 }, (_, i) => ranked(`ff${i}`, "fetch_first", 20 - i, `s${i % 4}`)),
      ...Array.from({ length: 10 }, (_, i) => ranked(`md${i}`, "medium", 5, `s${i % 4}`)),
      ...Array.from({ length: 10 }, (_, i) => ranked(`ex${i}`, "exploration", 1, `s${i % 4}`)),
      ranked("rej", "reject", -10), ranked("def", "defer", -3),
    ];
    const alloc = allocateBudget(cands, defaultBudgetPolicy(10, { maxPerSource: 10 }));
    expect(alloc.fetch.length).toBe(10);
    expect(alloc.skippedByBand.map((c) => c.candidateId).sort()).toEqual(["def", "rej"]);
    expect(alloc.laneCounts.exploration).toBeGreaterThanOrEqual(1); // exploration preserved
  });

  it("source-diversity floor: no single source consumes the whole budget", () => {
    const cands = Array.from({ length: 20 }, (_, i) => ranked(`c${i}`, "fetch_first", 20 - i, "sameSource"));
    const alloc = allocateBudget(cands, defaultBudgetPolicy(10, { maxPerSource: 3 }));
    expect(alloc.bySource["sameSource"]).toBeLessThanOrEqual(3);
    expect(alloc.unusedBudget).toBeGreaterThan(0); // couldn't fill due to cap
  });

  it("reports skipped-by-budget candidates", () => {
    const cands = Array.from({ length: 20 }, (_, i) => ranked(`c${i}`, "high", 10, `s${i}`));
    const alloc = allocateBudget(cands, defaultBudgetPolicy(5, { maxPerSource: 5 }));
    expect(alloc.fetch.length).toBe(5);
    expect(alloc.skippedByBudget.length).toBe(15);
  });
});

describe("pre-fetch ranking evaluation (Move 6)", () => {
  function lc(id: string, title: string, url: string, relevant: boolean, order: number, date?: string): LabelledCandidate {
    return { features: computeFeatures({ candidateId: id, candidateType: "article", sourceId: "s", sourceAuthority: "document_sourced", sourceType: "project_database", url, title, publishedAt: date, now: NOW }), relevant, phase6Order: order };
  }
  const universe = [
    lc("a1", "Contract awarded to Alpha LLC", "https://x/news/award1", true, 5, "2026-06-20"),
    lc("a2", "EPC contract awarded", "https://x/news/award2", true, 6, "2026-06-18"),
    lc("a3", "Design consultant appointed", "https://x/news/consultant", true, 7, "2026-06-15"),
    lc("n1", "Our values", "https://x/about/values", false, 0),
    lc("n2", "Strategic partnership announced", "https://x/news/partnership", false, 1),
    lc("n3", "Careers", "https://x/careers", false, 2),
    lc("n4", "CEO interview", "https://x/news/interview", false, 3),
  ];

  it("the ranker beats Phase-6 order + random on relevant recall (the whole point)", () => {
    const results = evaluateStrategies(universe, [3, 5]);
    expect(rankerBeatsBaselines(results, 3)).toBe(true);
    const ranker = results.find((r) => r.strategy === "phase7_ranker")!;
    const phase6 = results.find((r) => r.strategy === "phase6_order")!;
    expect(ranker.recallAt[3]!).toBeGreaterThanOrEqual(phase6.recallAt[3]!);
  });

  it("ranker top-K has 0 corporate/about false positives", () => {
    const results = evaluateStrategies(universe, [3]);
    expect(results.find((r) => r.strategy === "phase7_ranker")!.genericFalsePositiveRate).toBe(0);
  });

  it("evaluates all five strategies", () => {
    const results = evaluateStrategies(universe);
    expect(results.map((r) => r.strategy).sort()).toEqual(["phase6_order", "random", "ranker_plus_profile", "url_title_heuristic", "phase7_ranker"].sort());
  });
});
