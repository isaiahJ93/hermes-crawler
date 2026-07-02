/**
 * Approved-provider fallback configuration (WS6 Stage E).
 *
 * DISABLED BY DEFAULT. The fallback only ever runs when it is explicitly enabled
 * AND the target domain is on the allowlist AND budgets/circuit are healthy. All
 * knobs are env-driven; nothing here reads a secret (the key lives only in the
 * Firecrawl client, from the environment).
 *
 * Compliance guardrails baked in:
 *  - allowlist is REQUIRED (empty allowlist ⇒ no domain is eligible),
 *  - a held/prohibited category list blocks known authenticated/gov-portal hosts
 *    even if someone allowlists them by mistake,
 *  - per-domain + monthly USD caps,
 *  - one provider attempt per crawl cycle,
 *  - a circuit breaker per domain.
 */
export interface FallbackConfig {
  enabled: boolean;
  allowlist: string[]; // hostnames (exact or suffix match) eligible for fallback
  heldHosts: string[]; // NEVER eligible (authenticated/gov-portal/prohibited)
  perDomainMonthlyUsd: number;
  globalMonthlyUsd: number;
  maxAttemptsPerCycle: number;
  circuitBreakerThreshold: number; // consecutive per-domain failures → open circuit
}

const list = (v: string | undefined): string[] =>
  (v ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

/**
 * Categories we will NOT fall back on regardless of allowlist — authenticated
 * portals and identity systems (Rider-2 / Portal-Agent scope). Belt-and-braces:
 * a domain must be BOTH allowlisted AND not held.
 */
const DEFAULT_HELD = [
  "esupply.dubai.gov.ae", // JAGGAER login portal
  "procurement.gov.ae", // UAE Federal login (UAE PASS)
  "etendering.tenderboard.gov.bh", // Bahrain login portal
  "monaqasat.mof.gov.qa", // geo-fenced, separate decision
];

export function loadFallbackConfig(): FallbackConfig {
  const num = (k: string, d: number) => (process.env[k] !== undefined ? Number(process.env[k]) : d);
  return {
    enabled: /^(1|true|yes|on)$/i.test(process.env.FIRECRAWL_FALLBACK_ENABLED ?? ""),
    allowlist: list(process.env.FIRECRAWL_FALLBACK_ALLOWLIST),
    heldHosts: [...DEFAULT_HELD, ...list(process.env.FIRECRAWL_FALLBACK_HELD)],
    perDomainMonthlyUsd: num("FIRECRAWL_FALLBACK_PER_DOMAIN_USD", 5),
    globalMonthlyUsd: num("FIRECRAWL_FALLBACK_MONTHLY_USD", 50),
    maxAttemptsPerCycle: num("FIRECRAWL_FALLBACK_MAX_ATTEMPTS", 1),
    circuitBreakerThreshold: num("FIRECRAWL_FALLBACK_CIRCUIT_THRESHOLD", 3),
  };
}

/** Hostname matches an allow/held entry by exact or dot-suffix match. */
export function hostMatches(host: string, entries: string[]): boolean {
  const h = host.toLowerCase();
  return entries.some(e => h === e || h.endsWith(`.${e}`));
}

export function isEligibleHost(host: string, cfg: FallbackConfig): { eligible: boolean; reason: string } {
  if (!cfg.enabled) return { eligible: false, reason: "fallback_disabled" };
  if (hostMatches(host, cfg.heldHosts)) return { eligible: false, reason: "host_held_prohibited_category" };
  if (!hostMatches(host, cfg.allowlist)) return { eligible: false, reason: "host_not_allowlisted" };
  return { eligible: true, reason: "eligible" };
}
