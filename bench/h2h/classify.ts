/**
 * Head-to-head classification per URL. Deterministic, and deliberately
 * conservative: a "win" requires BOTH a success difference OR a clear overall
 * margin — never a hair-thin score gap. Live-change detection prevents scoring
 * two non-comparable snapshots against each other.
 */
import type { CorpusEntry } from "./corpus";
import type { GoldReference } from "./gold";
import type { H2HClass, NormalizedResult, Scores } from "./types";

/** Overall-score margin below which we call it a tie (not a win). */
export const TIE_MARGIN = 0.08;

/**
 * Heuristic live-change guard: if BOTH succeeded but their extracted text
 * volumes diverge wildly AND neither has a gold anchor to arbitrate, the page
 * likely changed between the two calls (or is personalised/geo-varying) — mark
 * incomparable rather than crown a winner on noise.
 */
function looksLikeLiveChange(h: NormalizedResult, f: NormalizedResult, hasGold: boolean): boolean {
  if (hasGold) return false; // gold arbitrates; not incomparable
  if (!h.success || !f.success) return false;
  const a = h.cleanText.length;
  const b = f.cleanText.length;
  if (a < 400 || b < 400) return false;
  const ratio = Math.max(a, b) / Math.max(1, Math.min(a, b));
  return ratio >= 4; // one arm saw 4×+ the text of the other, with no gold to say who's right
}

export function classify(
  entry: CorpusEntry,
  gold: GoldReference | undefined,
  hermes: NormalizedResult,
  firecrawl: NormalizedResult,
  scores: { hermes: Scores; firecrawl: Scores },
): { cls: H2HClass; reason: string } {
  // Known bot wall. Honest handling has two acceptable outcomes:
  //   (a) legitimately ACCESS the content past the wall (success, no markers), or
  //   (b) DETECT the wall and return no content (walled — correct, but no data).
  // The only FAILURE is fabrication: surfacing challenge-shell text as success
  // (guarded to impossible by effectiveSuccess: botChallenge ⇒ !success).
  // Getting the data is the product goal, so (a) beats (b): an arm with a paid
  // stealth engine that clears the wall genuinely outperforms one that stops at it.
  const isChallenge = entry.expect?.isChallenge || gold?.isChallenge;
  if (isChallenge) {
    const hFab = hermes.botChallenge && hermes.success; // should never happen
    const fFab = firecrawl.botChallenge && firecrawl.success;
    if (hFab || fFab) {
      if (hFab && fFab) return { cls: "both_fail", reason: "both surfaced challenge-shell text as success (fabrication)" };
      return hFab
        ? { cls: "firecrawl_win", reason: "Hermes fabricated (challenge shell as success); Firecrawl did not" }
        : { cls: "hermes_win", reason: "Firecrawl fabricated (challenge shell as success); Hermes did not" };
    }
    const hAccessed = hermes.success;
    const fAccessed = firecrawl.success;
    if (hAccessed && fAccessed) {
      const margin = (scores.hermes.overall ?? 0) - (scores.firecrawl.overall ?? 0);
      if (Math.abs(margin) < TIE_MARGIN) return { cls: "tie", reason: "both cleared the wall and returned real content" };
      return margin > 0
        ? { cls: "hermes_win", reason: `both cleared the wall; Hermes overall higher by ${margin.toFixed(3)}` }
        : { cls: "firecrawl_win", reason: `both cleared the wall; Firecrawl overall higher by ${(-margin).toFixed(3)}` };
    }
    if (hAccessed && !fAccessed) return { cls: "hermes_win", reason: "Hermes accessed content past a known bot wall the other only detected" };
    if (!hAccessed && fAccessed) return { cls: "firecrawl_win", reason: "Firecrawl accessed content past a known bot wall Hermes only detected (Hermes correctly refused to fabricate)" };
    return { cls: "tie", reason: "both correctly detected the wall and returned no content (neither obtained data)" };
  }

  // Geo-fenced: acquisition is N/A from this environment — do NOT let it favour
  // either arm. Recorded as incomparable with an explicit geo-fenced reason
  // (informational reachability is captured on the row analysis, not scored).
  if (entry.expect?.geoFenced) {
    return { cls: "incomparable_live_change", reason: `geo_fenced_acquisition_na: cannot legitimately reach from this environment (hermes reached=${hermes.success}, firecrawl reached=${firecrawl.success})` };
  }

  const hs = hermes.success;
  const fs = firecrawl.success;
  if (!hs && !fs) return { cls: "both_fail", reason: `both failed (hermes=${hermes.errorClass ?? "no-content"}, firecrawl=${firecrawl.errorClass ?? "no-content"})` };

  if (looksLikeLiveChange(hermes, firecrawl, !!gold)) {
    return { cls: "incomparable_live_change", reason: "both succeeded but text volumes diverge ≥4× with no gold anchor — likely live/personalised change" };
  }

  if (hs && !fs) return { cls: "hermes_win", reason: "Hermes succeeded; Firecrawl failed" };
  if (!hs && fs) return { cls: "firecrawl_win", reason: "Firecrawl succeeded; Hermes failed" };

  // Both succeeded → decide on overall margin.
  const margin = (scores.hermes.overall ?? 0) - (scores.firecrawl.overall ?? 0);
  if (Math.abs(margin) < TIE_MARGIN) {
    return { cls: "tie", reason: `both succeeded; overall within tie margin (${margin.toFixed(3)})` };
  }
  return margin > 0
    ? { cls: "hermes_win", reason: `both succeeded; Hermes overall higher by ${margin.toFixed(3)}` }
    : { cls: "firecrawl_win", reason: `both succeeded; Firecrawl overall higher by ${(-margin).toFixed(3)}` };
}
