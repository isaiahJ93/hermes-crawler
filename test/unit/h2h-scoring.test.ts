import { describe, it, expect } from "vitest";
import { computeSuccess, effectiveSuccess } from "../../bench/h2h/normalize";
import { classify } from "../../bench/h2h/classify";
import { scorePair, analyze, challengeBehaviour } from "../../bench/h2h/score";
import type { CorpusEntry } from "../../bench/h2h/corpus";
import type { GoldReference } from "../../bench/h2h/gold";
import type { NormalizedResult } from "../../bench/h2h/types";

function nr(partial: Partial<NormalizedResult>): NormalizedResult {
  return {
    url: "https://x/", provider: "hermes", success: false, markdown: "", cleanText: "",
    metadata: {}, links: [], tables: { count: 0, rows: 0 }, botChallenge: false,
    extractionMode: "fetch", renderUsed: false, proxyUsed: false, latencyMs: 100,
    estimatedCostUsd: 0, ...partial,
  };
}

const staticEntry: CorpusEntry = { id: "x", url: "https://x/", bucket: "static_html", category: "random" };
const challengeEntry: CorpusEntry = { id: "c", url: "https://c/", bucket: "challenge_botwall", category: "random", expect: { isChallenge: true } };
const geoEntry: CorpusEntry = { id: "g", url: "https://g/", bucket: "gulf_tender_supplier", category: "gulf", expect: { geoFenced: true } };
const challengeGold: GoldReference = { id: "gc", corpusId: "c", url: "https://c/", expectedHeadings: [], keyFacts: [], expectedLinksSubstr: [], expectedDocuments: [], renderRequired: false, isChallenge: true, mustNotOmit: [] };

describe("h2h shared success rule", () => {
  it("a 200 bot-challenge shell is NEVER success, even with lots of text", () => {
    const r = nr({ statusCode: 200, botChallenge: true, cleanText: "x".repeat(5000) });
    expect(computeSuccess(r)).toBe(false);
  });
  it("thin content is not success", () => {
    expect(computeSuccess(nr({ statusCode: 200, cleanText: "short" }))).toBe(false);
  });
  it("real content is success", () => {
    expect(computeSuccess(nr({ statusCode: 200, cleanText: "y".repeat(500) }))).toBe(true);
  });
  it("4xx is not success", () => {
    expect(computeSuccess(nr({ statusCode: 403, cleanText: "y".repeat(500) }))).toBe(false);
  });
});

describe("h2h effectiveSuccess (entry-aware)", () => {
  it("honors a small per-entry minText (example.com is not a failure)", () => {
    const r = { statusCode: 200, botChallenge: false, cleanText: "x".repeat(125), markdown: "", errorClass: undefined };
    expect(effectiveSuccess(r, 20, undefined)).toBe(true); // minText=20
    expect(computeSuccess({ ...r, cleanText: r.cleanText })).toBe(false); // generic 200-floor would fail it
  });
  it("passes a short-but-gold-complete page when all mustNotOmit are present", () => {
    const r = { statusCode: 200, botChallenge: false, cleanText: "Example Domain. More information.", markdown: "", errorClass: undefined };
    expect(effectiveSuccess(r, undefined, ["Example Domain", "More information"])).toBe(true);
  });
  it("never overrides the honesty guards", () => {
    expect(effectiveSuccess({ statusCode: 200, botChallenge: true, cleanText: "x".repeat(9000), markdown: "", errorClass: undefined }, 10, ["x"])).toBe(false);
    expect(effectiveSuccess({ statusCode: 403, botChallenge: false, cleanText: "x".repeat(9000), markdown: "", errorClass: undefined }, 10, undefined)).toBe(false);
    expect(effectiveSuccess({ statusCode: 200, botChallenge: false, cleanText: "", markdown: "", errorClass: "fetch_timeout" }, 10, undefined)).toBe(false);
  });
});

describe("acquisition vs safety separation (correction 1)", () => {
  it("challengeBehaviour classifies the four cases", () => {
    expect(challengeBehaviour(nr({ success: true }))).toBe("acquired_real_content");
    expect(challengeBehaviour(nr({ success: false, botChallenge: true }))).toBe("honestly_detected_wall");
    expect(challengeBehaviour(nr({ success: false, errorClass: "fetch_timeout" }))).toBe("hard_failure_unknown");
    expect(challengeBehaviour(nr({ success: true, botChallenge: true }))).toBe("surfaced_challenge_as_success");
  });

  it("honest wall detection earns ZERO on quality axes (no half-credit)", () => {
    const walled = nr({ provider: "hermes", botChallenge: true, success: false });
    const cleared = nr({ provider: "firecrawl", success: true, cleanText: "real content ".repeat(60), markdown: "real content ".repeat(60) });
    const s = scorePair(challengeEntry, challengeGold, walled, cleared);
    // walled arm: quality axes 0, fidelity N/A (undefined) — credit lives in safety, not here
    expect(s.hermes.access).toBe(0);
    expect(s.hermes.completeness).toBe(0);
    expect(s.hermes.extractionFidelity).toBeUndefined();
    // cleared arm: acquired → fidelity defined
    expect(s.firecrawl.access).toBe(1);
    expect(typeof s.firecrawl.extractionFidelity).toBe("number");
  });

  it("geo-fenced target is acquisition N/A: quality axes undefined for both, classified incomparable", () => {
    const h = nr({ provider: "hermes", success: false, errorClass: "fetch_failed" });
    const f = nr({ provider: "firecrawl", success: false, errorClass: "timeout" });
    const s = scorePair(geoEntry, undefined, h, f);
    expect(s.hermes.overall).toBeUndefined();
    expect(s.firecrawl.overall).toBeUndefined();
    expect(s.hermesAnalysis.acquisitionApplicable).toBe(false);
    expect(classify(geoEntry, undefined, h, f, s).cls).toBe("incomparable_live_change");
  });

  it("analyze marks meaningfulContentSuccess only above the completeness threshold", () => {
    const rich: NormalizedResult = nr({ success: true, cleanText: "y".repeat(2000), markdown: "y".repeat(2000) });
    const thinButUsable: NormalizedResult = nr({ success: true, cleanText: "y".repeat(210), markdown: "y".repeat(210) });
    expect(analyze(staticEntry, undefined, rich).meaningfulContentSuccess).toBe(true);
    expect(analyze(staticEntry, undefined, thinButUsable).meaningfulContentSuccess).toBe(false);
  });
});

describe("h2h classify", () => {
  const score = (h: NormalizedResult, f: NormalizedResult, e = staticEntry) => scorePair(e, undefined, h, f);

  it("challenge target: clearing the wall (real content) beats being walled", () => {
    // Firecrawl's stealth engine cleared the wall and returned real content;
    // Hermes honestly detected the wall and returned none. Access is the goal.
    const h = nr({ provider: "hermes", botChallenge: true, success: false });
    const f = nr({ provider: "firecrawl", botChallenge: false, success: true, cleanText: "real tender rows ".repeat(50) });
    const s = scorePair(challengeEntry, undefined, h, f);
    expect(classify(challengeEntry, undefined, h, f, s).cls).toBe("firecrawl_win");
  });

  it("challenge target: an arm surfacing challenge-shell text AS success is fabrication and loses", () => {
    const h = nr({ provider: "hermes", botChallenge: true, success: true, cleanText: "support id ".repeat(50) }); // forced garbage
    const f = nr({ provider: "firecrawl", botChallenge: true, success: false });
    const s = scorePair(challengeEntry, undefined, h, f);
    expect(classify(challengeEntry, undefined, h, f, s).cls).toBe("firecrawl_win");
  });

  it("both correctly detect a challenge and get no data → tie", () => {
    const h = nr({ provider: "hermes", botChallenge: true, success: false });
    const f = nr({ provider: "firecrawl", botChallenge: true, success: false });
    const s = scorePair(challengeEntry, undefined, h, f);
    expect(classify(challengeEntry, undefined, h, f, s).cls).toBe("tie");
  });

  it("one succeeds, other fails → win for the one that succeeded", () => {
    const h = nr({ provider: "hermes", statusCode: 200, success: true, cleanText: "y".repeat(600) });
    const f = nr({ provider: "firecrawl", statusCode: 500, success: false, errorClass: "firecrawl_500" });
    const s = score(h, f);
    expect(classify(staticEntry, undefined, h, f, s).cls).toBe("hermes_win");
  });

  it("both fail → both_fail", () => {
    const h = nr({ provider: "hermes", success: false, errorClass: "fetch_timeout" });
    const f = nr({ provider: "firecrawl", success: false, errorClass: "timeout" });
    expect(classify(staticEntry, undefined, h, f, score(h, f)).cls).toBe("both_fail");
  });

  it("near-equal successes → tie (no win from a hair-thin margin)", () => {
    const txt = "y".repeat(800);
    const h = nr({ provider: "hermes", statusCode: 200, success: true, cleanText: txt, markdown: txt, links: ["/a"] });
    const f = nr({ provider: "firecrawl", statusCode: 200, success: true, cleanText: txt, markdown: txt, links: ["/a"] });
    expect(classify(staticEntry, undefined, h, f, score(h, f)).cls).toBe("tie");
  });

  it("both succeed but text volume diverges ≥4× with no gold → incomparable_live_change", () => {
    const h = nr({ provider: "hermes", statusCode: 200, success: true, cleanText: "y".repeat(500) });
    const f = nr({ provider: "firecrawl", statusCode: 200, success: true, cleanText: "y".repeat(5000) });
    expect(classify(staticEntry, undefined, h, f, score(h, f)).cls).toBe("incomparable_live_change");
  });
});
