/**
 * Hermes ingestion contract. `ScrapeResult` is the per-page output object the
 * downstream Hermes engine consumes. Every field is filled where available and
 * explicitly marked otherwise — we NEVER report a failed extraction as success.
 */

/** Which engine actually produced the content. */
export type ExtractionMethod =
  | "fetch"
  | "playwright"
  | "pdf"
  | "docx"
  | "xlsx" // spreadsheet (Phase 4 WS3)
  | "json" // non-HTML structured/text (Phase 4 WS1)
  | "xml"
  | "csv"
  | "text"
  | "firecrawl" // approved fallback provider (WS6 Stage E) — never a native path
  | "none";

export type FetchMode = "fetch" | "skipped";
export type RenderMode = "none" | "playwright";
/** Proxy escalation ladder rung. Default is always "none". */
export type ProxyMode = "none" | "datacenter" | "residential";

/**
 * Per-page cost/behaviour diagnostics. `bytesTransferred` is the priority field —
 * it is the proxy bandwidth bill. Persisted to Postgres for rollup.
 */
export interface PageDiagnostics {
  fetchMode: FetchMode;
  renderMode: RenderMode;
  proxyMode: ProxyMode;
  bytesTransferred: number;
  retryCount: number; // proxy-ladder escalations before this result
  extractionSize: number; // cleanedText length
  markdownSize: number; // cleanedMarkdown length
  // Proxy provenance — host/port sourced from CONFIG, never parsed from an auth URL.
  proxyProvider?: string;
  proxyHost?: string;
  proxyPort?: number;
  proxyCountry?: string;
  blockReason?: string;
  /** bytesTransferred × $/GB (env). Feeds the benchmark proxy-arm cost/page. */
  estimatedProxyCostUsd?: number;
}

/** Top-level page status. `partial` = we got something but not clean/complete. */
export type ScrapeStatus = "success" | "partial" | "failed";

/**
 * Explicit document (PDF) extraction status. OCR is deferred in Phase 1, so
 * scanned PDFs are classified, never silently "succeeded".
 */
/** Document (PDF/DOCX/…) extraction status. Same taxonomy across formats. */
export type DocumentStatus =
  | "text_extracted"
  | "partial"
  | "scanned_ocr_required"
  | "failed"
  | "unsupported"
  | "too_large"
  | "manual_review";

export interface ScrapeError {
  code: string;
  message: string;
}

/** Source-of-truth trail for a single acquisition. Never discarded. */
export interface Provenance {
  sourceUrl: string;
  finalUrl?: string;
  engine: ExtractionMethod;
  httpStatus?: number;
  contentType?: string;
  proxyUsed: boolean;
  rendered: boolean;
  /** Why we escalated fetch → render (or why we could not). */
  escalationReason?: string;
  fetchedAt: string;
  /** Who produced the content: "hermes" (native) or "firecrawl" (approved fallback). */
  providerUsed?: "hermes" | "firecrawl";
  /** Populated ONLY when the approved Firecrawl fallback ran (never silent). */
  fallback?: FallbackProvenance;
}

/**
 * Full audit for an approved-provider fallback acquisition (WS6 Stage E). Present
 * only when the orchestrator invoked Firecrawl after native fetch+render failed
 * on a high-confidence public wall. Never conflated with native Hermes success.
 */
export interface FallbackProvenance {
  provider: "firecrawl";
  wallClass: string; // e.g. "fingerprint_bot" | "cloudflare" | "imperva"
  reason: string; // why the fallback fired (fallbackReason)
  credits?: number;
  costUsd: number;
  latencyMs: number;
  finalUrl?: string;
  extractionConfidence: number; // 0..1 (usable-content heuristic on the fallback result)
  rawAuditRef?: string; // pointer to the persisted, redacted raw provider response
  hermesChallengeEvidence: string; // what native Hermes observed (challenge markers/status)
  independentlyValidated: boolean; // did we cross-check the content is the real target page
}

/** A downstream-fetchable document (PDF/DOCX/etc.) discovered on the page. */
export interface DiscoveredDocument {
  url: string;
  type: string; // pdf | docx | xlsx | ...
}

export interface ScrapeResult {
  sourceUrl: string;
  canonicalUrl?: string;
  title?: string;
  cleanedMarkdown?: string;
  cleanedText?: string;
  rawHtmlPath?: string;
  extractedLinks: string[];
  discoveredDocuments: DiscoveredDocument[];
  contentHash?: string;
  extractionMethod: ExtractionMethod;
  rendered: boolean;
  crawlTimestamp: string;
  status: ScrapeStatus;
  error?: ScrapeError;
  provenance: Provenance;
  metadata: Record<string, unknown>;
  /** Present only when the resource was a document (PDF/DOCX/…). */
  documentStatus?: DocumentStatus;
  /** Change-tracking verdict vs the last time this source was recorded. */
  changeStatus?: ChangeStatus;
  /** The content hash from the previous recording, when changeStatus is set. */
  previousContentHash?: string;
  /** Noise-normalized hash used for the meaningful-diff decision. */
  normalizedContentHash?: string;
  /** Per-page cost/behaviour diagnostics (bytesTransferred = the proxy bill). */
  diagnostics?: PageDiagnostics;
}

export type ChangeStatus = "new" | "same" | "changed";

export interface ChangeRecord {
  url: string;
  contentHash?: string;
  normalizedHash?: string;
  simhash?: string;
  firstSeenAt: string;
  lastSeenAt: string;
  lastChangedAt: string;
  history: { contentHash?: string; normalizedHash?: string; kind: string; at: string }[];
}

export interface ScrapeOptions {
  /** onlyMainContent strips nav/footer/boilerplate (default true). */
  onlyMainContent?: boolean;
  includeTags?: string[];
  excludeTags?: string[];
  /** Force render regardless of the quality gate (debug/override). */
  forceRender?: boolean;
  /** Never render even if the fetch result is insufficient. */
  disableRender?: boolean;
  /** Disable the proxy escalation ladder for this request (stay on "none"). */
  disableProxyEscalation?: boolean;
  /**
   * Proxy selection. undefined/"auto" = ladder (none→datacenter→residential, on
   * block). "none" = never proxy. "decodo_residential" = explicit paid residential.
   */
  proxyMode?: "none" | "auto" | "decodo_residential";
  /** ms to wait after load in the render engine. */
  waitFor?: number;
  headers?: Record<string, string>;
  skipTlsVerification?: boolean;
  /** Disable the orchestrator's approved-provider fallback for this scrape. */
  disableFallback?: boolean;
}

/** Raw result from a single engine, before extraction/transform. */
export interface EngineResult {
  engine: ExtractionMethod;
  url: string; // final url after redirects
  html?: string;
  statusCode: number;
  contentType?: string;
  proxyUsed: boolean;
  /** For document engines: path to the downloaded temp file. */
  filePath?: string;
  fileBytes?: number;
}
