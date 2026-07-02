/**
 * Shared normalization rules — applied IDENTICALLY to both providers so neither
 * arm can win by definition. Success, challenge detection, table counting and
 * token estimation all live HERE, not inside a provider.
 */
import { looksLikeBotChallenge } from "../../src/scrape/challenge";
import { stripMarkdown, MIN_USABLE_TEXT } from "../metrics";
import type { NormalizedResult, TableSignal } from "./types";

export { stripMarkdown, MIN_USABLE_TEXT };

/** Markdown table signal (same counting for both arms). */
export function tableSignal(md: string): TableSignal {
  const lines = (md || "").split("\n");
  let seps = 0;
  let rows = 0;
  for (const line of lines) {
    const isRow = /^\s*\|.*\|\s*$/.test(line);
    const isSep = /^\s*\|?[\s:|-]*[-:]{3,}[\s:|-]*\|?\s*$/.test(line) && line.includes("|");
    if (isRow && !isSep) rows++;
    if (isSep) seps++;
  }
  return { count: seps, rows: Math.max(0, rows - seps) };
}

/** Challenge check over everything a provider returned (markdown + html + text). */
export function challengeIn(...bodies: Array<string | undefined>): boolean {
  return bodies.some(b => looksLikeBotChallenge(b));
}

/**
 * THE success rule (identical for both arms):
 *  - the request itself completed,
 *  - HTTP < 400 (when a status is known),
 *  - NOT a bot-challenge shell (a 200 challenge is NEVER success),
 *  - enough meaningful text to be usable downstream (documents included).
 */
export function computeSuccess(r: Pick<NormalizedResult, "statusCode" | "botChallenge" | "cleanText" | "errorClass">): boolean {
  if (r.errorClass) return false;
  if (r.statusCode !== undefined && r.statusCode >= 400) return false;
  if (r.botChallenge) return false;
  return r.cleanText.length >= MIN_USABLE_TEXT;
}

/** ~4 chars/token — downstream-LLM cost proxy, same for both arms. */
export function tokenEstimateOf(markdown: string): number {
  return Math.ceil(stripMarkdown(markdown).length / 4);
}

/**
 * Entry-aware success, applied by the runner once the CorpusEntry + gold are
 * known (providers are context-free and use the generic floor). This corrects
 * two things the generic rule can't see:
 *  1. Legitimately tiny pages (example.com) — honor the entry's own minText.
 *  2. Gold completeness — if every mustNotOmit token is present, the page is
 *     complete for its purpose even if short.
 * The honesty guards are NEVER relaxed: a bot-challenge shell, a 4xx, or an
 * error is still not success no matter what.
 */
export function effectiveSuccess(
  r: { statusCode?: number; botChallenge: boolean; cleanText: string; markdown: string; errorClass?: string },
  minText: number | undefined,
  mustNotOmit: string[] | undefined,
): boolean {
  if (r.errorClass) return false;
  if (r.statusCode !== undefined && r.statusCode >= 400) return false;
  if (r.botChallenge) return false; // a 200 challenge shell is NEVER success
  const text = r.cleanText || stripMarkdown(r.markdown);
  const floor = Math.max(20, minText ?? MIN_USABLE_TEXT);
  if (text.length >= floor) return true;
  // Below the floor but gold-complete → success (tiny-but-correct pages).
  if (mustNotOmit && mustNotOmit.length > 0) {
    const hay = text.toLowerCase();
    return mustNotOmit.every(n => hay.includes(n.toLowerCase()));
  }
  return false;
}
