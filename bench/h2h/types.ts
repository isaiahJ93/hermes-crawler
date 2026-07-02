/**
 * Head-to-head benchmark — Hermes Crawler vs cloud Firecrawl API.
 *
 * Both providers are driven through ONE interface and normalized to ONE result
 * shape; every comparison happens on the normalized structure. Raw provider
 * responses are kept separately for audit (REDACTED — no auth material ever
 * persists). Nothing in here mutates the crawler: the harness only observes.
 */

export type ProviderName = "hermes" | "firecrawl";

/** Markdown table signal, computed identically for both providers. */
export interface TableSignal {
  count: number;
  rows: number;
}

/**
 * The single comparison currency. Field set is the ratified spec — additions go
 * in RowRecord (run bookkeeping), never here, so the comparison stays symmetric.
 */
export interface NormalizedResult {
  url: string;
  provider: ProviderName;
  success: boolean; // real content reached — a 200 challenge shell is NOT success
  statusCode?: number;
  finalUrl?: string;
  markdown: string;
  cleanText: string;
  metadata: Record<string, unknown>;
  links: string[];
  tables: TableSignal;
  documentStatus?: string; // PDF/DOCX taxonomy when the target was a document
  botChallenge: boolean;
  extractionMode: string; // fetch | render | pdf | docx | api | unknown
  renderUsed: boolean;
  proxyUsed: boolean;
  latencyMs: number;
  bytesTransferred?: number; // Hermes: measured; Firecrawl: estimated from payload (documented)
  estimatedCostUsd: number;
  errorClass?: string; // stable machine class (fetch_timeout, bot_challenge, http_403, …)
  errorMessageRedacted?: string; // human detail — ALWAYS passed through redaction
  // WS6: native vs approved-fallback separation (Hermes arm only). Never conflated.
  providerUsed?: "hermes" | "firecrawl"; // who produced the content
  fallbackAssisted?: boolean; // content came from the approved fallback, not native Hermes
  fallbackCostUsd?: number; // provider spend for the fallback (separate from native cost)
}

/** What each provider call must expose for audit, alongside the normalized row. */
export interface ProviderOutcome {
  normalized: NormalizedResult;
  /** Raw provider response for audit — MUST already be redacted by the provider. */
  rawAudit: unknown;
}

export interface ProviderRunOptions {
  /** Cold = bypass/deny caches wherever the provider supports it. */
  cache: "cold" | "warm";
  /** Politeness/settle knob passed to render paths where applicable. */
  waitForMs?: number;
  timeoutMs?: number;
}

export interface BenchmarkProvider {
  readonly name: ProviderName;
  /** Throw loudly (before any network) if required config is missing. */
  assertConfigured(): void;
  run(url: string, opts: ProviderRunOptions): Promise<ProviderOutcome>;
}

/** Head-to-head verdict classes (per URL). */
export type H2HClass =
  | "hermes_win"
  | "firecrawl_win"
  | "tie"
  | "both_fail"
  | "incomparable_live_change";

/**
 * How an arm behaved w.r.t. content acquisition and honesty. This is the SAFETY
 * axis — kept strictly separate from extraction-quality scores so "correctly
 * failed" can never inflate quality.
 */
export type ChallengeBehaviour =
  | "acquired_real_content" // reached real content, no challenge markers
  | "honestly_detected_wall" // saw the bot wall, returned no content (safe, but no data)
  | "surfaced_challenge_as_success" // fabrication: challenge shell reported as success (guarded impossible)
  | "hard_failure_unknown"; // failed for another reason (error/timeout/thin), not a recognised wall

/** Per-result acquisition + safety analysis (separate from quality scores). */
export interface ResultAnalysis {
  /** false ⇒ acquisition is N/A for this URL (e.g. geo-fenced from this environment). */
  acquisitionApplicable: boolean;
  /** Reached the target host / got a real HTTP response (informational; incl. geo-fenced). */
  reached: boolean;
  /** Acquired real, usable content (== the honest success rule). */
  acquisitionSuccess: boolean;
  /** Acquired AND substantively complete (completeness ≥ threshold). */
  meaningfulContentSuccess: boolean;
  challengeBehaviour: ChallengeBehaviour;
}

/**
 * Deterministic per-provider QUALITY scores (0..1). All are undefined when
 * acquisition is N/A (geo-fenced). `extractionFidelity` is defined ONLY when
 * content was actually acquired AND a gold reference exists — there is NO
 * honest-wall half-credit here (that credit lives in the safety metrics).
 */
export interface Scores {
  access?: number; // reached + acquired real content (0/1); N/A when geo-fenced
  completeness?: number;
  cleanliness?: number;
  structure?: number;
  extractionFidelity?: number; // acquired + gold only; no honest-wall credit
  efficiency: number; // relative; always defined (latency/cost matter even on failure)
  overall?: number; // weighted quality blend; N/A when geo-fenced
}

/** One attempt = one provider call. Retries are separate attempts, never merged. */
export interface AttemptRecord {
  attempt: number; // 1-based; max 2 (one retry)
  startedAt: string;
  finishedAt: string;
  outcome: NormalizedResult;
}

export interface ProviderRow {
  provider: ProviderName;
  attempts: AttemptRecord[];
  /** The attempt used for scoring: the last one. */
  final: NormalizedResult;
  retried: boolean;
  scores?: Scores;
  analysis?: ResultAnalysis;
  /** Redacted raw provider response for the scored attempt (persisted to raw-audit.json). */
  rawAudit?: unknown;
}

export interface RowRecord {
  corpusId: string;
  url: string;
  bucket: string;
  category: "gulf" | "procurement" | "random";
  orderFirst: ProviderName; // alternated per URL to reduce timing bias
  hermes: ProviderRow;
  firecrawl: ProviderRow;
  h2h: H2HClass;
  h2hReason: string;
  goldId?: string;
}

export interface RunMeta {
  runId: string;
  mode: "cold" | "warm";
  phase: string;
  startedAt: string;
  finishedAt?: string;
  corpusVersion: string;
  corpusSha256: string;
  crawlerFingerprint: string; // git SHA when available, else tree hash
  urlCount: number;
  notes: string[];
}
