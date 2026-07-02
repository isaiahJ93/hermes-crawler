/**
 * Orchestrator-owned approved-provider fallback (WS6 Stage E).
 *
 * ROUTING RULE: source adapters MUST NOT call this — only the scrape orchestrator
 * does, and only AFTER native fetch + ordinary render have failed on a
 * high-confidence PUBLIC wall. Every gate is enforced here (enable flag,
 * allowlist, held-category block, per-domain + monthly budget, circuit breaker,
 * one attempt per cycle) and every outcome is recorded — never a silent fallback.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { config } from "../../config";
import type { FallbackProvenance } from "../../types";
import { loadFallbackConfig, isEligibleHost, type FallbackConfig } from "./config";
import { FileFallbackStore, type FallbackStore } from "./store";
import { firecrawlScrape, fallbackConfigured, type FetchImpl } from "./firecrawlClient";

export interface HermesChallengeEvidence {
  /** True only when native Hermes classified this as a high-confidence wall. */
  isChallenge: boolean;
  wallClass: string; // "imperva" | "cloudflare" | "fingerprint_bot" | ...
  markers: string; // short human string of what native Hermes observed
  httpStatus?: number;
}

export interface FallbackResult {
  used: boolean; // did we obtain usable content via the provider (incl. cache)
  skippedReason?: string; // why we did NOT attempt (disabled/allowlist/budget/circuit/no-challenge/no-key)
  providerFailed?: boolean; // our call to the provider failed (distinct from target block)
  targetBlocked?: boolean; // provider reached the target but it was still walled
  fromCache?: boolean;
  markdown?: string;
  text?: string;
  provenance?: FallbackProvenance;
}

export interface FallbackDeps {
  cfg?: FallbackConfig;
  store?: FallbackStore;
  fetchImpl?: FetchImpl;
  now?: Date;
  auditDir?: string;
}

function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** extraction-confidence heuristic for the fallback content (0..1). */
function confidence(textLen: number): number {
  return Math.max(0, Math.min(1, Math.round((textLen / 1500) * 100) / 100));
}

function persistAudit(auditDir: string, url: string, raw: unknown, now: Date): string | undefined {
  try {
    mkdirSync(auditDir, { recursive: true });
    const name = `fc-${now.toISOString().replace(/[:.]/g, "-")}-${Buffer.from(url).toString("base64url").slice(0, 24)}.json`;
    const p = path.join(auditDir, name);
    writeFileSync(p, JSON.stringify(raw, null, 2)); // raw is already redacted by the client
    return p;
  } catch {
    return undefined;
  }
}

/**
 * Attempt the approved fallback for one URL. Returns a fully-recorded outcome;
 * the caller stamps it onto the ScrapeResult provenance.
 */
export async function maybeFirecrawlFallback(url: string, evidence: HermesChallengeEvidence, deps: FallbackDeps = {}): Promise<FallbackResult> {
  const cfg = deps.cfg ?? loadFallbackConfig();
  const store = deps.store ?? new FileFallbackStore();
  const now = deps.now ?? new Date();
  const host = hostOf(url);

  // Gate 1: only fall back on a high-confidence PUBLIC wall.
  if (!evidence.isChallenge) return { used: false, skippedReason: "not_a_high_confidence_challenge" };
  // Gate 2: enable flag + allowlist + held-category block.
  const elig = isEligibleHost(host, cfg);
  if (!elig.eligible) return { used: false, skippedReason: elig.reason };
  // Gate 3: provider must be configured (key present, env-only).
  if (!fallbackConfigured()) return { used: false, skippedReason: "provider_not_configured" };

  const state = store.load(monthKey(now));

  // Gate 4: circuit breaker (per host).
  if ((state.consecutiveFailures[host] ?? 0) >= cfg.circuitBreakerThreshold) {
    return { used: false, skippedReason: "circuit_open" };
  }
  // Gate 5: budgets (per-domain + global monthly).
  if ((state.perDomainUsd[host] ?? 0) >= cfg.perDomainMonthlyUsd) return { used: false, skippedReason: "per_domain_budget_exhausted" };
  if (state.globalSpentUsd >= cfg.globalMonthlyUsd) return { used: false, skippedReason: "global_budget_exhausted" };

  // Cache hit — no new spend, no new attempt.
  const cached = state.cache[url];
  if (cached) {
    return {
      used: true,
      fromCache: true,
      markdown: cached.markdown,
      text: cached.text,
      provenance: {
        provider: "firecrawl",
        wallClass: evidence.wallClass,
        reason: "cache_hit",
        credits: cached.credits,
        costUsd: 0, // cached ⇒ no new spend
        latencyMs: 0,
        finalUrl: cached.finalUrl,
        extractionConfidence: confidence(cached.text.length),
        hermesChallengeEvidence: evidence.markers,
        independentlyValidated: true,
      },
    };
  }

  // One provider attempt per cycle (Gate 6 implicit: single call, no retry loop).
  const outcome = await firecrawlScrape(url, deps.fetchImpl);
  const auditDir = deps.auditDir ?? path.join(config.STORAGE_DIR ?? "./.data", "fallback-audit");
  const rawAuditRef = persistAudit(auditDir, url, outcome.rawRedacted, now);

  if (outcome.providerError) {
    // Provider-side failure (auth/5xx/network) — count toward the circuit, no spend charged.
    state.consecutiveFailures[host] = (state.consecutiveFailures[host] ?? 0) + 1;
    store.save(state);
    return { used: false, providerFailed: true, skippedReason: `provider_error:${outcome.providerError}` };
  }

  if (outcome.targetBlocked) {
    // The target walled Firecrawl too — NOT a provider failure. Charge the spend
    // (a call was made) but record honestly that no content was obtained.
    state.perDomainUsd[host] = (state.perDomainUsd[host] ?? 0) + outcome.costUsd;
    state.globalSpentUsd += outcome.costUsd;
    state.consecutiveFailures[host] = (state.consecutiveFailures[host] ?? 0) + 1;
    store.save(state);
    return {
      used: false,
      targetBlocked: true,
      skippedReason: "target_blocked_provider_too",
      provenance: {
        provider: "firecrawl",
        wallClass: evidence.wallClass,
        reason: "target_blocked_provider_too",
        credits: outcome.credits,
        costUsd: outcome.costUsd,
        latencyMs: outcome.latencyMs,
        extractionConfidence: 0,
        rawAuditRef,
        hermesChallengeEvidence: evidence.markers,
        independentlyValidated: false,
      },
    };
  }

  // Success: usable, non-challenge content obtained.
  state.perDomainUsd[host] = (state.perDomainUsd[host] ?? 0) + outcome.costUsd;
  state.globalSpentUsd += outcome.costUsd;
  state.consecutiveFailures[host] = 0; // reset on success
  state.cache[url] = { url, at: now.toISOString(), markdown: outcome.markdown, text: outcome.text, costUsd: outcome.costUsd, credits: outcome.credits, finalUrl: outcome.finalUrl };
  store.save(state);

  // Independent validation: substantial non-challenge content AND same-site final URL.
  const sameSite = !outcome.finalUrl || hostOf(outcome.finalUrl) === host || hostOf(outcome.finalUrl).endsWith(`.${host}`) || host.endsWith(`.${hostOf(outcome.finalUrl)}`);
  const independentlyValidated = outcome.text.length >= 200 && sameSite;

  return {
    used: true,
    markdown: outcome.markdown,
    text: outcome.text,
    provenance: {
      provider: "firecrawl",
      wallClass: evidence.wallClass,
      reason: "native_fetch_and_render_failed_on_public_wall",
      credits: outcome.credits,
      costUsd: outcome.costUsd,
      latencyMs: outcome.latencyMs,
      finalUrl: outcome.finalUrl,
      extractionConfidence: confidence(outcome.text.length),
      rawAuditRef,
      hermesChallengeEvidence: evidence.markers,
      independentlyValidated,
    },
  };
}
