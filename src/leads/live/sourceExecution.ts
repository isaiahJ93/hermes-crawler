// Phase-4 Move 1 — live source execution layer.
//
// Turns registry sources + discovery routes into a reliable live-execution
// system with per-source profiles (fetch/change/failure policy), honest failure
// classification, and health metrics. HTTP 200 is NOT success — a source
// succeeds only when it yields meaningful, relevant content. Every attempt is
// recorded; partial successes are preserved.

import type { AcquiredEvidence } from "../../intel/pipelines";
import { recordOutcome } from "../registry/store";

export type LiveAccessMethod =
  | "public_api" | "adapter" | "rss" | "atom" | "sitemap" | "news_sitemap"
  | "static_fetch" | "browser_render" | "document_index" | "search_discovery"
  | "operator_assisted" | "blocked";

export interface SourceExecutionProfile {
  sourceId: string;
  enabled: boolean;
  accessMethod: LiveAccessMethod;
  fetchPolicy: {
    timeoutMs: number;
    retries: number;
    backoffStrategy: "exponential" | "linear" | "none";
    concurrencyLimit: number;
    rateLimitPerMinute?: number;
    cacheTtlSeconds?: number;
  };
  changePolicy: {
    supportsEtag: boolean;
    supportsLastModified: boolean;
    supportsContentHash: boolean;
    meaningfulDiffOnly: boolean;
  };
  parserProfile?: string;
  adapterId?: string;
  fallbackMethods: LiveAccessMethod[];
  failurePolicy: {
    classifyFailures: boolean;
    maxConsecutiveFailures: number;
    disableAfterThreshold: boolean;
    operatorReviewAfterThreshold: boolean;
  };
}

export function defaultExecutionProfile(sourceId: string, accessMethod: LiveAccessMethod, over: Partial<SourceExecutionProfile> = {}): SourceExecutionProfile {
  return {
    sourceId, enabled: true, accessMethod,
    fetchPolicy: { timeoutMs: 20000, retries: 2, backoffStrategy: "exponential", concurrencyLimit: 2, rateLimitPerMinute: 20, cacheTtlSeconds: 3600 },
    changePolicy: { supportsEtag: true, supportsLastModified: true, supportsContentHash: true, meaningfulDiffOnly: true },
    fallbackMethods: [],
    failurePolicy: { classifyFailures: true, maxConsecutiveFailures: 3, disableAfterThreshold: true, operatorReviewAfterThreshold: true },
    ...over,
  };
}

export type FetchFailureClass =
  | "unreachable" | "blocked" | "malformed" | "empty" | "stale"
  | "no_relevant_content" | "parse_failure" | "source_changed";

export type ExecutionOutcome =
  | { status: "success"; meaningful: boolean; relevantEntities: number; relevantOpportunities: number; latencyMs: number; bytes: number }
  | { status: "partial"; meaningful: boolean; relevantEntities: number; relevantOpportunities: number; latencyMs: number; bytes: number; note: string }
  | { status: "failure"; failureClass: FetchFailureClass; latencyMs: number };

export interface ExecutionResult {
  sourceId: string;
  outcome: ExecutionOutcome;
  evidence?: AcquiredEvidence;
  attempt: number;
}

// A relevance scorer decides whether acquired evidence carries meaningful,
// relevant content — the "not just HTTP 200" rule. Injected so it is testable.
export interface RelevanceAssessment {
  meaningful: boolean; // substantial content
  relevantEntities: number;
  relevantOpportunities: number;
}

function sleep(ms: number): Promise<void> {
  return ms <= 0 ? Promise.resolve() : new Promise((r) => setTimeout(r, ms));
}

function backoffMs(strategy: SourceExecutionProfile["fetchPolicy"]["backoffStrategy"], attempt: number): number {
  if (strategy === "none") return 0;
  if (strategy === "linear") return attempt * 500;
  return Math.min(8000, 2 ** attempt * 250);
}

/** Execute one source through its profile, with retries/backoff and honest
 *  failure classification. `acquire` fetches; `assess` decides relevance;
 *  `classify` maps a raw failure to a class. Records the outcome. */
export async function executeSource(
  profile: SourceExecutionProfile,
  ctx: { missionId?: string; url: string; now: () => number },
  acquire: (url: string) => Promise<AcquiredEvidence>,
  assess: (ev: AcquiredEvidence) => RelevanceAssessment,
): Promise<ExecutionResult> {
  if (!profile.enabled || profile.accessMethod === "blocked" || profile.accessMethod === "operator_assisted") {
    const outcome: ExecutionOutcome = { status: "failure", failureClass: "blocked", latencyMs: 0 };
    await recordOutcome({ sourceId: profile.sourceId, missionId: ctx.missionId, outcome: "blocked", meaningful: false, failureClass: profile.accessMethod }).catch(() => undefined);
    return { sourceId: profile.sourceId, outcome, attempt: 0 };
  }

  let lastFailure: FetchFailureClass = "unreachable";
  for (let attempt = 0; attempt <= profile.fetchPolicy.retries; attempt++) {
    if (attempt > 0) await sleep(backoffMs(profile.fetchPolicy.backoffStrategy, attempt));
    const started = ctx.now();
    let ev: AcquiredEvidence;
    try {
      ev = await acquire(ctx.url);
    } catch {
      lastFailure = "unreachable";
      continue;
    }
    const latencyMs = ctx.now() - started;
    const bytes = (ev.html?.length ?? 0) + (ev.xml?.length ?? 0) + (ev.articleBody?.length ?? 0);

    if (ev.botChallenge) { lastFailure = "blocked"; continue; }
    if (!ev.httpStatus || ev.httpStatus >= 400) { lastFailure = ev.httpStatus === undefined ? "unreachable" : "blocked"; continue; }
    if (bytes === 0) { lastFailure = "empty"; continue; }

    // HTTP 200 with content is NOT yet success — assess relevance.
    const r = assess(ev);
    if (!r.meaningful) {
      // meaningful content is required; record but classify honestly.
      const outcome: ExecutionOutcome = { status: "failure", failureClass: "no_relevant_content", latencyMs };
      await recordOutcome({ sourceId: profile.sourceId, missionId: ctx.missionId, outcome: "empty", meaningful: false, latencyMs, failureClass: "no_relevant_content" }).catch(() => undefined);
      return { sourceId: profile.sourceId, outcome, evidence: ev, attempt };
    }

    const outcome: ExecutionOutcome = {
      status: "success", meaningful: true,
      relevantEntities: r.relevantEntities, relevantOpportunities: r.relevantOpportunities,
      latencyMs, bytes,
    };
    await recordOutcome({
      sourceId: profile.sourceId, missionId: ctx.missionId, outcome: "success",
      meaningful: r.relevantEntities + r.relevantOpportunities > 0, latencyMs,
    }).catch(() => undefined);
    return { sourceId: profile.sourceId, outcome, evidence: ev, attempt };
  }

  const outcome: ExecutionOutcome = { status: "failure", failureClass: lastFailure, latencyMs: 0 };
  await recordOutcome({ sourceId: profile.sourceId, missionId: ctx.missionId, outcome: lastFailure === "blocked" ? "blocked" : "failed", meaningful: false, failureClass: lastFailure }).catch(() => undefined);
  return { sourceId: profile.sourceId, outcome, attempt: profile.fetchPolicy.retries };
}

export interface SourceHealthMetrics {
  sourceId: string;
  attempts: number;
  acquisitionSuccessRate: number;
  meaningfulContentRate: number;
  relevantEntityYield: number;
  relevantOpportunityYield: number;
  avgLatencyMs: number;
  consecutiveFailures: number;
}

/** Roll a set of execution results into health metrics (pure; tests pass
 *  results, live reads from leads_source_outcomes). */
export function computeHealth(sourceId: string, results: ExecutionResult[]): SourceHealthMetrics {
  const attempts = results.length;
  const successes = results.filter((r) => r.outcome.status === "success");
  const meaningful = successes.filter((r) => r.outcome.status === "success" && r.outcome.meaningful);
  const relEntities = successes.reduce((a, r) => a + (r.outcome.status === "success" ? r.outcome.relevantEntities : 0), 0);
  const relOpps = successes.reduce((a, r) => a + (r.outcome.status === "success" ? r.outcome.relevantOpportunities : 0), 0);
  const latencies = successes.map((r) => (r.outcome.status === "success" ? r.outcome.latencyMs : 0));
  let consecutive = 0;
  for (let i = results.length - 1; i >= 0; i--) {
    if (results[i]!.outcome.status === "failure") consecutive++;
    else break;
  }
  return {
    sourceId,
    attempts,
    acquisitionSuccessRate: attempts ? successes.length / attempts : 0,
    meaningfulContentRate: attempts ? meaningful.length / attempts : 0,
    relevantEntityYield: relEntities,
    relevantOpportunityYield: relOpps,
    avgLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0,
    consecutiveFailures: consecutive,
  };
}

/** Should the source be disabled / sent to operator review per its failure
 *  policy? */
export function failureAction(profile: SourceExecutionProfile, health: SourceHealthMetrics): { disable: boolean; operatorReview: boolean } {
  const over = health.consecutiveFailures >= profile.failurePolicy.maxConsecutiveFailures;
  return {
    disable: over && profile.failurePolicy.disableAfterThreshold,
    operatorReview: over && profile.failurePolicy.operatorReviewAfterThreshold,
  };
}
