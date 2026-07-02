import { describe, it, expect } from "vitest";
import { CORPUS, BUCKETS, PHASE1_IDS, phase1Corpus } from "../../bench/h2h/corpus";
import { GOLD, assertGoldConsistency } from "../../bench/h2h/gold";

describe("h2h corpus invariants", () => {
  it("has at least 100 URLs", () => {
    expect(CORPUS.length).toBeGreaterThanOrEqual(100);
  });

  it("covers all 16 buckets with ≥1 entry each", () => {
    for (const b of BUCKETS) {
      expect(CORPUS.filter(e => e.bucket === b).length, `bucket ${b}`).toBeGreaterThanOrEqual(1);
    }
  });

  it("is ≥50% random-web (not overfit to Gulf)", () => {
    const random = CORPUS.filter(e => e.category === "random").length;
    expect(random / CORPUS.length).toBeGreaterThanOrEqual(0.5);
  });

  it("has unique ids and unique urls", () => {
    expect(new Set(CORPUS.map(e => e.id)).size).toBe(CORPUS.length);
    expect(new Set(CORPUS.map(e => e.url)).size).toBe(CORPUS.length);
  });

  it("includes the validated Gulf sources, correctly classified", () => {
    const byId = (id: string) => CORPUS.find(e => e.id === id);
    expect(byId("gulf-bahrain-public")?.expect?.rendered).toBe(true);
    expect(byId("gulf-bahrain-awarded")).toBeTruthy();
    expect(byId("gulf-adgpg-human")?.category).toBe("gulf");
    expect(byId("gulf-ashghal")).toBeTruthy();
    expect(byId("gulf-monaqasat")?.expect?.geoFenced).toBe(true); // classification only
    expect(byId("chal-etimad")?.expect?.isChallenge).toBe(true);
  });

  it("Phase-1 subset resolves to exactly 10 real corpus entries", () => {
    expect(PHASE1_IDS.length).toBe(10);
    const p1 = phase1Corpus();
    expect(p1.length).toBe(10);
    for (const e of p1) expect(CORPUS).toContain(e);
  });

  it("gold set has 20–30 human-reviewed entries and is consistent with the corpus", () => {
    expect(GOLD.length).toBeGreaterThanOrEqual(20);
    expect(GOLD.length).toBeLessThanOrEqual(30);
    expect(assertGoldConsistency()).toEqual([]);
  });
});
