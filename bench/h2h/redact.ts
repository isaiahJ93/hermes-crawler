/**
 * Benchmark-layer secret hygiene. The one secret in play is FIRECRAWL_API_KEY.
 * Defense in depth:
 *   1. redactBenchSecrets() scrubs the live key AND anything key-shaped
 *      (fc-… tokens, Bearer values, authorization fields) from arbitrary text.
 *   2. sanitizeForAudit() deep-walks any value about to be persisted and
 *      drops/redacts auth-bearing fields, then scrubs strings.
 * Applied on EVERY path that leaves memory: normalized results, raw audit
 * snapshots, reports, logs, thrown errors.
 */
import { redactSecrets } from "../../src/proxy/redact";

const KEY_SHAPES: [RegExp, string][] = [
  [/fc-[A-Za-z0-9_-]{8,}/g, "***"], // Firecrawl key shape, even if not the configured one
  // Collapse the ENTIRE "Bearer <token>" to a placeholder (token may already be
  // partly redacted to *** by the pass above — match those chars too).
  [/Bearer\s+[A-Za-z0-9._~+/=*-]{2,}/gi, "Bearer ***"],
];

const AUTH_FIELD = /^(authorization|proxy-authorization|x-api-key|api[-_]?key|apikey)$/i;

export function redactBenchSecrets(text: string): string {
  let out = redactSecrets(text ?? "", [process.env.FIRECRAWL_API_KEY]);
  for (const [re, repl] of KEY_SHAPES) out = out.replace(re, repl);
  return out;
}

/**
 * Deep-copy `value` with auth fields removed and every string scrubbed.
 * Safe for JSON-ish provider responses (cycles broken by depth cap).
 */
export function sanitizeForAudit(value: unknown, depth = 0): unknown {
  if (depth > 12) return "[depth-capped]";
  if (typeof value === "string") return redactBenchSecrets(value);
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(v => sanitizeForAudit(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (AUTH_FIELD.test(k)) {
      out[k] = "***"; // never persist full authorization material
      continue;
    }
    out[k] = sanitizeForAudit(v, depth + 1);
  }
  return out;
}
