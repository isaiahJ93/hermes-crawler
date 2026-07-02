import { describe, it, expect } from "vitest";
import { CORPUS_V1_1_CANDIDATES, BUCKETS_V1_1, candidateStats } from "../../bench/h2h/corpus-v1_1";
import { GOLD_V1_1, goldById } from "../../bench/h2h/gold";

describe("corpus v1.1.0 invariants (Phase 4A)", () => {
  it("has ≥200 URLs across 25 buckets", () => {
    expect(CORPUS_V1_1_CANDIDATES.length).toBeGreaterThanOrEqual(200);
    for (const b of BUCKETS_V1_1) {
      expect(CORPUS_V1_1_CANDIDATES.filter(e => e.bucket === b).length, `bucket ${b}`).toBeGreaterThanOrEqual(1);
    }
    expect(Object.keys(candidateStats().byBucket).length).toBe(25);
  });

  it("is ≥70% random web (not overfit to Gulf/procurement)", () => {
    const random = CORPUS_V1_1_CANDIDATES.filter(e => e.category === "random").length;
    expect(random / CORPUS_V1_1_CANDIDATES.length).toBeGreaterThanOrEqual(0.7);
  });

  it("has unique ids and unique urls", () => {
    expect(new Set(CORPUS_V1_1_CANDIDATES.map(e => e.id)).size).toBe(CORPUS_V1_1_CANDIDATES.length);
    expect(new Set(CORPUS_V1_1_CANDIDATES.map(e => e.url)).size).toBe(CORPUS_V1_1_CANDIDATES.length);
  });

  it("preserves v1.0.0 (separate module, unchanged)", async () => {
    const v1 = await import("../../bench/h2h/corpus");
    expect(v1.CORPUS_VERSION).toBe("1.0.0");
    expect(v1.CORPUS.length).toBeGreaterThanOrEqual(100); // v1.0.0 intact
  });

  it("gold v1.1.0 references resolve and are consistent with the corpus", () => {
    for (const g of GOLD_V1_1) {
      const e = CORPUS_V1_1_CANDIDATES.find(c => c.id === g.corpusId);
      expect(e, `gold ${g.id} corpusId ${g.corpusId}`).toBeTruthy();
      expect(e!.goldId).toBe(g.id);
      expect(goldById(g.id)?.id).toBe(g.id);
    }
    for (const c of CORPUS_V1_1_CANDIDATES.filter(x => x.goldId)) {
      expect(GOLD_V1_1.some(g => g.id === c.goldId), `corpus ${c.id} → gold ${c.goldId}`).toBe(true);
    }
  });
});
