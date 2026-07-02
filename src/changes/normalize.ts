import { createHash } from "node:crypto";

/**
 * Meaningful-diff primitives. `contentHash` alone is a FLOOR: any byte change
 * (a date, a view counter, a footer year, a reordered "featured" list) flips it,
 * which at monitoring volume turns into false "changed" triggers → wasted Hermes
 * reprocessing. This module normalizes obvious rotating noise and computes a
 * SimHash so small / reordered differences fall under a threshold and read as
 * "same".
 */
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";

/** Strip rotating boilerplate noise so semantically-equal pages normalize equal. */
export function normalizeForDiff(input: string): string {
  let t = (input ?? "").toLowerCase();
  t = t.replace(/\b\d{4}-\d{2}-\d{2}(?:t\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:z|[+-]\d{2}:?\d{2})?)?\b/g, " <date> ");
  t = t.replace(/\b\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}\b/g, " <date> ");
  t = t.replace(new RegExp(`\\b\\d{1,2}\\s+${MONTH}\\.?\\s+\\d{4}\\b`, "g"), " <date> ");
  t = t.replace(new RegExp(`\\b${MONTH}\\.?\\s+\\d{1,2},?\\s+\\d{4}\\b`, "g"), " <date> ");
  t = t.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\b/g, " <time> ");
  t = t.replace(/\b\d+\s+(?:second|minute|hour|day|week|month|year)s?\s+ago\b/g, " <ago> ");
  t = t.replace(/\b[\d,]+\s+(views?|results?|comments?|items?|products?|reviews?|likes?|shares?|followers?|downloads?)\b/g, " <count> $1 ");
  t = t.replace(/(?:©|\bcopyright\b|\(c\))\s*\d{4}(?:\s*[-–]\s*\d{4})?/g, " <copyright> ");
  t = t.replace(/\b\d[\d,.]{3,}\b/g, " <num> "); // ids / counters / long numbers
  t = t.replace(/\s+/g, " ").trim();
  return t;
}

export function sha256(s: string): string {
  return "sha256:" + createHash("sha256").update(s).digest("hex");
}

function tokenHash64(token: string): bigint {
  const h = createHash("md5").update(token).digest();
  let v = 0n;
  for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(h[i] ?? 0);
  return v;
}

/**
 * 64-bit SimHash over the token multiset (order-insensitive). Similar documents
 * yield small Hamming distances; near-identical (a few tokens differ or lists
 * reordered) stay well under the threshold.
 */
export function simhash64(normalizedText: string): string {
  const tokens = normalizedText.split(/[^a-z0-9<>]+/i).filter(Boolean);
  if (tokens.length === 0) return "0000000000000000";
  const counts: number[] = new Array(64).fill(0);
  for (const tok of tokens) {
    const h = tokenHash64(tok);
    for (let b = 0; b < 64; b++) {
      const bit = (h >> BigInt(b)) & 1n;
      counts[b] = (counts[b] ?? 0) + (bit === 1n ? 1 : -1);
    }
  }
  let out = 0n;
  for (let b = 0; b < 64; b++) if ((counts[b] ?? 0) > 0) out |= 1n << BigInt(b);
  return out.toString(16).padStart(16, "0");
}

export function hammingHex(a: string, b: string): number {
  let x = BigInt("0x" + a) ^ BigInt("0x" + b);
  let c = 0;
  while (x > 0n) {
    c += Number(x & 1n);
    x >>= 1n;
  }
  return c;
}

/** Max Hamming distance (of 64 bits) still treated as "no meaningful change". */
export const SIMHASH_THRESHOLD = 3;

export interface Fingerprint {
  contentHash?: string;
  normalizedHash: string;
  simhash: string;
}

export function fingerprint(cleaned: string, contentHash?: string): Fingerprint {
  const normalized = normalizeForDiff(cleaned);
  return { contentHash, normalizedHash: sha256(normalized), simhash: simhash64(normalized) };
}
