/**
 * Deterministic scoring — NO LLM. Acquisition/quality are kept STRICTLY separate
 * from safety/honesty (operator correction 1):
 *
 *  - QUALITY axes (access/completeness/cleanliness/structure/extractionFidelity)
 *    score ONLY content that was actually acquired. Honest wall-detection earns
 *    NOTHING here — an arm that returned no content scores 0 on quality.
 *  - SAFETY is a separate per-result classification (challengeBehaviour) and the
 *    aggregate safety metrics (challengeDetectionAccuracy, falseSuccessRate,
 *    unknownFailureRate) — that is where Hermes is credited for refusing to
 *    fabricate.
 *  - Geo-fenced targets we cannot legitimately reach are acquisition N/A: every
 *    quality axis is undefined so the page favours neither arm.
 *
 * The LLM judge (judge.ts) remains a separate, secondary signal.
 */
import { stripMarkdown, tokenEstimateOf } from "./normalize";
import { MIN_USABLE_TEXT } from "../metrics";
import type { CorpusEntry } from "./corpus";
import type { GoldReference } from "./gold";
import type { ChallengeBehaviour, NormalizedResult, ResultAnalysis, Scores } from "./types";

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** completeness ≥ this ⇒ "meaningful content" (not just any usable text). */
export const MEANINGFUL_THRESHOLD = 0.6;

/** Fraction of `needles` present (case-insensitive) in `hay`. 1 if none required. */
export function recall(hay: string, needles: string[]): number {
  if (needles.length === 0) return 1;
  const h = norm(hay);
  return needles.filter(n => h.includes(norm(n))).length / needles.length;
}

function linkRecall(links: string[], substrs: string[]): number {
  if (substrs.length === 0) return 1;
  const joined = links.join("\n").toLowerCase();
  return substrs.filter(s => joined.includes(s.toLowerCase())).length / substrs.length;
}

/** SAFETY: classify how the arm behaved w.r.t. content acquisition + honesty. */
export function challengeBehaviour(r: NormalizedResult): ChallengeBehaviour {
  if (r.botChallenge && r.success) return "surfaced_challenge_as_success"; // guarded impossible
  if (r.success) return "acquired_real_content";
  if (r.botChallenge) return "honestly_detected_wall";
  return "hard_failure_unknown";
}

function completenessRaw(r: NormalizedResult, entry: CorpusEntry, gold?: GoldReference): number {
  const text = r.cleanText || stripMarkdown(r.markdown);
  if (gold && !gold.isChallenge) {
    const headings = recall(text, gold.expectedHeadings);
    const facts = recall(text, gold.keyFacts);
    const mustNot = gold.mustNotOmit.length ? recall(text, gold.mustNotOmit) : 1;
    return clamp01(0.25 * headings + 0.25 * facts + 0.5 * mustNot);
  }
  const min = entry.expect?.minText ?? MIN_USABLE_TEXT;
  return clamp01(text.length / (Math.max(20, min) * 2)); // reaches 1 at 2× the minimum
}

/** ACQUISITION + SAFETY analysis. Quality is computed elsewhere and only for acquired content. */
export function analyze(entry: CorpusEntry, gold: GoldReference | undefined, r: NormalizedResult): ResultAnalysis {
  const geoFenced = !!entry.expect?.geoFenced;
  const acquisitionApplicable = !geoFenced; // geo-fenced from this environment ⇒ N/A
  const reached = r.statusCode !== undefined && r.statusCode < 400;
  const acquisitionSuccess = r.success; // honest success rule (already excludes challenge shells / 4xx / thin)
  const meaningfulContentSuccess = acquisitionSuccess && completenessRaw(r, entry, gold) >= MEANINGFUL_THRESHOLD;
  return {
    acquisitionApplicable,
    reached,
    acquisitionSuccess,
    meaningfulContentSuccess,
    challengeBehaviour: challengeBehaviour(r),
  };
}

/** QUALITY: cleanliness of acquired markdown (0 if nothing acquired). */
function cleanlinessScore(r: NormalizedResult): number {
  const md = r.markdown || "";
  if (!md) return 0;
  const lower = md.toLowerCase();
  let penalty = 0;
  if (/<script|<style|function\s*\(|\{\s*"props"/.test(lower)) penalty += 0.4;
  if (/<div|<span|<nav|<footer|<header/.test(lower)) penalty += 0.3;
  if (/cookie|consent|accept all|subscribe to our newsletter/.test(lower)) penalty += 0.1;
  const ratio = stripMarkdown(md).length / Math.max(1, md.length);
  if (ratio < 0.3) penalty += 0.2;
  return clamp01(1 - penalty);
}

/** QUALITY: structure of acquired content (0 if nothing acquired). */
function structureScore(r: NormalizedResult, entry: CorpusEntry, gold?: GoldReference): number {
  const parts: number[] = [];
  if (gold?.expectedLinksSubstr.length) parts.push(linkRecall(r.links, gold.expectedLinksSubstr));
  else parts.push(r.links.length > 0 ? 1 : 0.5);
  if (entry.expect?.wantTable) parts.push(r.tables.rows > 0 ? 1 : 0);
  parts.push(Object.keys(r.metadata).length > 0 || r.finalUrl ? 1 : 0);
  if (entry.bucket === "pdf" || entry.bucket === "docx") {
    parts.push(r.documentStatus === "text_extracted" || r.cleanText.length >= MIN_USABLE_TEXT ? 1 : 0);
  }
  return clamp01(parts.reduce((a, b) => a + b, 0) / parts.length);
}

/** QUALITY: fidelity of content ACTUALLY extracted. Undefined if not acquired or no gold. */
function extractionFidelity(r: NormalizedResult, acquired: boolean, gold?: GoldReference): number | undefined {
  if (!gold || !acquired) return undefined; // N/A — no half-credit for honest walling
  const text = r.cleanText || stripMarkdown(r.markdown);
  const title = String(r.metadata["title"] ?? r.metadata["ogTitle"] ?? "");
  const titleOk = gold.requiredTitleSubstr ? (norm(title + " " + text.slice(0, 200)).includes(norm(gold.requiredTitleSubstr)) ? 1 : 0) : 1;
  const headings = recall(text, gold.expectedHeadings);
  const facts = recall(text, gold.keyFacts);
  const links = linkRecall(r.links, gold.expectedLinksSubstr);
  const docs = gold.expectedDocuments.length ? recall(r.links.join("\n") + " " + text, gold.expectedDocuments) : 1;
  const mustNot = gold.mustNotOmit.length ? recall(text, gold.mustNotOmit) : 1;
  return clamp01(0.2 * titleOk + 0.2 * headings + 0.2 * facts + 0.15 * links + 0.05 * docs + 0.2 * mustNot);
}

export interface EfficiencySignals {
  latencyMs: number;
  tokens: number;
  bytes: number;
  renderUsed: boolean;
  proxyUsed: boolean;
  costUsd: number;
}

export function efficiencySignals(r: NormalizedResult): EfficiencySignals {
  return { latencyMs: r.latencyMs, tokens: tokenEstimateOf(r.markdown), bytes: r.bytesTransferred ?? 0, renderUsed: r.renderUsed, proxyUsed: r.proxyUsed, costUsd: r.estimatedCostUsd };
}

function relEfficiency(a: EfficiencySignals, b: EfficiencySignals): { a: number; b: number } {
  const better = (x: number, y: number): [number, number] => {
    const best = Math.min(x <= 0 ? Infinity : x, y <= 0 ? Infinity : y);
    const s = (v: number) => (v <= 0 ? 1 : clamp01(best / v));
    return [s(x), s(y)];
  };
  const [la, lb] = better(a.latencyMs, b.latencyMs);
  const [ta, tb] = better(a.tokens, b.tokens);
  const [ca, cb] = better(a.costUsd || 1e-9, b.costUsd || 1e-9);
  return { a: clamp01(0.4 * la + 0.3 * ta + 0.3 * ca), b: clamp01(0.4 * lb + 0.3 * tb + 0.3 * cb) };
}

const OVERALL_WEIGHTS = { access: 0.3, completeness: 0.3, cleanliness: 0.15, structure: 0.15, efficiency: 0.1 };

export interface PairScored {
  hermes: Scores;
  firecrawl: Scores;
  hermesAnalysis: ResultAnalysis;
  firecrawlAnalysis: ResultAnalysis;
}

/** Score BOTH providers for one URL (efficiency is relative → needs the pair). */
export function scorePair(entry: CorpusEntry, gold: GoldReference | undefined, hermes: NormalizedResult, firecrawl: NormalizedResult): PairScored {
  const eff = relEfficiency(efficiencySignals(hermes), efficiencySignals(firecrawl));
  const ha = analyze(entry, gold, hermes);
  const fa = analyze(entry, gold, firecrawl);

  const build = (r: NormalizedResult, a: ResultAnalysis, effVal: number): Scores => {
    if (!a.acquisitionApplicable) {
      // geo-fenced N/A — no quality scoring; efficiency still recorded for context.
      return { efficiency: effVal };
    }
    const access = a.acquisitionSuccess ? 1 : 0; // reached + acquired; honest walling scores 0 here (credited in safety)
    const completeness = a.acquisitionSuccess ? completenessRaw(r, entry, gold) : 0;
    const cleanliness = a.acquisitionSuccess ? cleanlinessScore(r) : 0;
    const structure = a.acquisitionSuccess ? structureScore(r, entry, gold) : 0;
    const fidelity = extractionFidelity(r, a.acquisitionSuccess, gold);
    const overall = clamp01(
      OVERALL_WEIGHTS.access * access +
        OVERALL_WEIGHTS.completeness * completeness +
        OVERALL_WEIGHTS.cleanliness * cleanliness +
        OVERALL_WEIGHTS.structure * structure +
        OVERALL_WEIGHTS.efficiency * effVal,
    );
    return { access, completeness, cleanliness, structure, extractionFidelity: fidelity, efficiency: effVal, overall };
  };

  return {
    hermes: build(hermes, ha, eff.a),
    firecrawl: build(firecrawl, fa, eff.b),
    hermesAnalysis: ha,
    firecrawlAnalysis: fa,
  };
}
