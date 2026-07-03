import { config, renderAvailable } from "../config";
import { logger as rootLogger, type Logger } from "../logger";
import { assertUrlAllowed, SsrfError } from "../security/ssrf";
import { CrawlError } from "../errors";
import { persistRaw } from "../storage";
import { rawFetch, decodeHtml, type RawFetch } from "./engines/fetch";
import { renderFetch } from "./engines/render";
import { extractPdf } from "./engines/pdf";
import { extractDocx } from "./engines/docx";
import { assessHtmlSufficiency, MIN_SUFFICIENT_TEXT } from "./quality";
import { looksLikeBotChallenge } from "./challenge";
import { classifyDocumentBytes, verdictToError, type DocKind, type DocSignatureVerdict } from "./docSignature";
import { extractXlsx } from "./engines/xlsx";
import { detectNonHtml, extractNonHtml, type NonHtmlDetection } from "./engines/nonhtml";
import { extractFromHtml } from "./extract";
import { contentHash, discoverDocuments } from "./output";
import { proxyLadder, isBlockSignal, type ProxyTier } from "../proxy/ladder";
import { decodo } from "../proxy/decodo";
import { maybeFirecrawlFallback, type HermesChallengeEvidence, type FallbackResult } from "./fallback";
import type {
  ExtractionMethod,
  PageDiagnostics,
  Provenance,
  ScrapeOptions,
  ScrapeResult,
  ScrapeStatus,
} from "../types";

type DocType = "pdf" | "docx" | "xlsx" | "other-doc" | "html";

const OTHER_DOC_EXT = ["doc", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "rtf"];

function extFromUrl(u: string): string {
  try {
    const p = new URL(u).pathname.toLowerCase();
    const dot = p.lastIndexOf(".");
    return dot === -1 ? "" : p.slice(dot + 1);
  } catch {
    return "";
  }
}

function detectDocType(contentType: string | undefined, url: string): DocType {
  const c = (contentType ?? "").toLowerCase();
  const ext = extFromUrl(url);
  if (c.includes("application/pdf") || ext === "pdf") return "pdf";
  if (ext === "docx" || c.includes("wordprocessingml")) return "docx";
  if (ext === "xlsx" || c.includes("spreadsheetml")) return "xlsx";
  if (
    OTHER_DOC_EXT.includes(ext) ||
    c.includes("officedocument") ||
    c.includes("msword") ||
    c.includes("ms-excel") ||
    c.includes("ms-powerpoint") ||
    c.includes("opendocument")
  ) {
    return "other-doc";
  }
  return "html"; // best-effort default
}

function baseResult(sourceUrl: string, stampMs: number): ScrapeResult {
  return {
    sourceUrl,
    extractedLinks: [],
    discoveredDocuments: [],
    extractionMethod: "none",
    rendered: false,
    crawlTimestamp: new Date(stampMs).toISOString(),
    status: "failed",
    metadata: {},
    provenance: {
      sourceUrl,
      engine: "none",
      proxyUsed: false,
      rendered: false,
      fetchedAt: new Date(stampMs).toISOString(),
    },
  };
}

function attachDiag(result: ScrapeResult, diag: PageDiagnostics): ScrapeResult {
  return {
    ...result,
    diagnostics: {
      ...diag,
      extractionSize: result.cleanedText?.length ?? 0,
      markdownSize: result.cleanedMarkdown?.length ?? 0,
    },
  };
}

/**
 * Scrape a single URL. HTTP-first with a content-quality render escalation, all
 * wrapped in a proxy-escalation ladder (none → datacenter → residential; step up
 * ONLY on a block signal). Every failure path is classified; nothing fake-succeeds.
 * Per-page diagnostics (incl. bytesTransferred = the proxy bill) are attached.
 */
async function scrapeUrlNative(
  sourceUrl: string,
  options: ScrapeOptions = {},
  log: Logger = rootLogger,
): Promise<ScrapeResult> {
  const stampMs = Date.now();
  const l = log.child({ sourceUrl });

  // --- SSRF / scheme validation (once, before any proxy attempt) ---
  let url: URL;
  try {
    url = await assertUrlAllowed(sourceUrl);
  } catch (e) {
    const code = e instanceof SsrfError ? e.code : "invalid_url";
    const r = baseResult(sourceUrl, stampMs);
    r.status = "failed";
    r.error = { code, message: e instanceof Error ? e.message : String(e) };
    l.warn("scrape rejected pre-flight", { code });
    return attachDiag(r, emptyDiag("none", 0));
  }

  // --- explicit paid-proxy mode requested but not configured ---
  if (options.proxyMode === "decodo_residential" && !decodo.isConfigured()) {
    const r = baseResult(url.href, stampMs);
    r.status = "failed";
    r.error = { code: "proxy_not_configured", message: "Decodo residential proxy requested but not configured (set DECODO_PROXY_*)" };
    l.warn("decodo requested but not configured");
    return attachDiag(r, emptyDiag("none", 0));
  }

  // --- proxy escalation ladder: cheapest rung first, step up only on a block ---
  const tiers = proxyLadder(options);
  let result!: ScrapeResult;
  let diag!: PageDiagnostics;
  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i]!;
    diag = emptyDiag(tier.mode, i);

    // BUDGET GUARD: for a paid rung, halt BEFORE issuing a request once the
    // per-provider ceiling is hit (pre-request, not post-hoc).
    if (tier.provider && (await tier.provider.isBudgetExhausted())) {
      result = budgetExhaustedResult(url.href, stampMs, tier);
      annotateProxyDiag(diag, tier);
      diag.blockReason = "proxy_budget_exhausted";
      l.warn("proxy budget exhausted; halting escalation", {
        provider: tier.provider.name,
        usedMB: Math.round(tier.provider.usedBytes() / (1024 * 1024)),
      });
      break;
    }

    result = await attemptScrape(url, options, tier, diag, stampMs, l);

    if (tier.provider) {
      tier.provider.addBytes(diag.bytesTransferred); // running counter toward the cap
      annotateProxyDiag(diag, tier);
      diag.estimatedProxyCostUsd = tier.provider.estimatedCostUsd(diag.bytesTransferred);
    }

    const blocked = isBlockSignal(result);
    if (i === tiers.length - 1) {
      if (blocked) diag.blockReason = diag.blockReason ?? "human_review"; // ladder exhausted
      break;
    }
    if (!blocked) break;
    l.info("proxy escalation", {
      from: tier.mode,
      to: tiers[i + 1]!.mode,
      httpStatus: result.provenance.httpStatus,
      status: result.status,
    });
  }
  return attachDiag(result, diag);
}

/**
 * Native Hermes classified this as a high-confidence public wall (a 200/40x
 * bot-challenge shell with no usable content).
 */
function isHighConfidenceWall(r: ScrapeResult): boolean {
  // A detected bot-challenge (looksLikeBotChallenge is high-precision) on a
  // non-success result IS the wall signal — the length of the challenge/CAPTCHA
  // shell text is irrelevant (Imperva's "support id" page is ~218 chars).
  return r.metadata?.["botChallenge"] === true && r.status !== "success";
}

/**
 * Orchestrator entry point. Runs native Hermes (fetch → render → proxy ladder),
 * then — ONLY when native hit a high-confidence PUBLIC wall AND the approved
 * fallback is enabled+allowlisted+in-budget — invokes the Firecrawl fallback.
 * The fallback is owned HERE (never by an adapter), every route transition is
 * logged, and native vs fallback results are never conflated. Default config
 * has the fallback disabled, so native-only runs are unaffected.
 */
export async function scrapeUrl(
  sourceUrl: string,
  options: ScrapeOptions = {},
  log: Logger = rootLogger,
): Promise<ScrapeResult> {
  const native = await scrapeUrlNative(sourceUrl, options, log);
  if (options.disableFallback || !isHighConfidenceWall(native)) return native;

  const l = log.child({ sourceUrl, route: "fallback" });
  const evidence: HermesChallengeEvidence = {
    isChallenge: true,
    wallClass: "fingerprint_bot",
    markers: `native_bot_challenge status=${native.provenance.httpStatus ?? "?"} engine=${native.provenance.engine}`,
    httpStatus: native.provenance.httpStatus,
  };
  l.info("route transition: native wall → approved fallback check", { wall: evidence.markers });

  let fb: FallbackResult;
  try {
    fb = await maybeFirecrawlFallback(sourceUrl, evidence);
  } catch (e) {
    l.warn("fallback attempt errored", { error: e instanceof Error ? e.message : String(e) });
    return native; // fallback must never break the native result
  }

  if (!fb.used) {
    // No silent fallback: record WHY on provenance so the audit shows the decision.
    l.info("fallback not used", { reason: fb.skippedReason, providerFailed: fb.providerFailed, targetBlocked: fb.targetBlocked });
    return {
      ...native,
      provenance: { ...native.provenance, providerUsed: "hermes", fallback: fb.provenance, escalationReason: `${native.provenance.escalationReason ?? "wall"}; fallback_skipped:${fb.skippedReason}` },
    };
  }

  // Fallback obtained content — return it as a DISTINCT, fully-provenanced result.
  l.info("route transition: fallback acquired content", { costUsd: fb.provenance?.costUsd, fromCache: fb.provenance?.reason === "cache_hit", confidence: fb.provenance?.extractionConfidence });
  const md = fb.markdown ?? "";
  const text = fb.text ?? "";
  // The fallback obtained a REAL page — do not let the native wall's status/
  // challenge flag leak into the successful result. botChallenge is dropped
  // (content is real, not a shell) and httpStatus reflects a successful
  // acquisition; the native wall's status is preserved under provenance.fallback
  // + escalationReason so the audit still shows what native saw.
  const { botChallenge: _nativeChallenge, ...nativeMetaNoChallenge } = native.metadata as Record<string, unknown>;
  return {
    ...native,
    cleanedMarkdown: md,
    cleanedText: text,
    contentHash: contentHash(md, text),
    extractionMethod: "firecrawl",
    status: "success",
    error: undefined,
    metadata: { ...nativeMetaNoChallenge, providerUsed: "firecrawl", fallbackUsed: true, nativeWall: true },
    provenance: {
      ...native.provenance,
      providerUsed: "firecrawl",
      httpStatus: 200, // fallback acquired a real page; native wall status is under .fallback
      fallback: fb.provenance,
      escalationReason: `${native.provenance.escalationReason ?? "wall"}; fallback_acquired(native_http=${native.provenance.httpStatus ?? "?"})`,
      finalUrl: fb.provenance?.finalUrl ?? native.provenance.finalUrl,
    },
  };
}

/** Set proxy provenance from CONFIG (never the auth URL) for diagnostics. */
function annotateProxyDiag(diag: PageDiagnostics, tier: ProxyTier): void {
  if (!tier.provider) return;
  diag.proxyProvider = tier.provider.name;
  diag.proxyHost = tier.provider.host();
  diag.proxyPort = tier.provider.port();
  // Prefer the ACTUAL exit country captured from the response; config is a fallback.
  diag.proxyCountry = diag.proxyCountry ?? tier.provider.country();
}

/**
 * Capture the ACTUAL exit country from the body of the engine that produced the
 * result (fetch vs render are separate, per-request-rotating connections). Sets a
 * clean string, or undefined when the body doesn't reveal it (→ config fallback).
 */
function captureExit(diag: PageDiagnostics, proxy: ProxyTier, body: string): void {
  if (proxy.provider?.parseExitCountry) diag.proxyCountry = proxy.provider.parseExitCountry(body);
}

function budgetExhaustedResult(sourceUrl: string, stampMs: number, tier: ProxyTier): ScrapeResult {
  const r = baseResult(sourceUrl, stampMs);
  r.status = "failed";
  r.error = { code: "proxy_budget_exhausted", message: `${tier.provider?.name ?? "proxy"} budget exhausted; not issuing request` };
  r.provenance = { ...r.provenance, escalationReason: "proxy_budget_exhausted" };
  return r;
}

function emptyDiag(proxyMode: PageDiagnostics["proxyMode"], retryCount: number): PageDiagnostics {
  return { fetchMode: "skipped", renderMode: "none", proxyMode, bytesTransferred: 0, retryCount, extractionSize: 0, markdownSize: 0 };
}

/**
 * Extract a meta-refresh / Refresh-header redirect target from a thin HTML shell.
 * Returns an absolute URL to follow, or undefined. Only fires when the body has
 * little real content (a genuine redirect page, not a page that merely contains
 * a refresh tag alongside content).
 */
function metaRefreshTarget(html: string, headerRefresh: string | undefined, baseUrl: string): string | undefined {
  const fromHeader = headerRefresh?.match(/url\s*=\s*(.+)\s*$/i)?.[1]?.trim();
  const fromMeta = html.slice(0, 4096).match(/<meta[^>]*http-equiv=["']?refresh["']?[^>]*content=["']?\s*\d+\s*;\s*url\s*=\s*([^"'>\s]+)/i)?.[1]?.trim();
  const target = fromHeader || fromMeta;
  if (!target) return undefined;
  try {
    return new URL(target, baseUrl).href;
  } catch {
    return undefined;
  }
}

async function followMetaRefresh(raw: RawFetch, url: URL, options: ScrapeOptions, proxy: ProxyTier, diag: PageDiagnostics, l: Logger): Promise<RawFetch> {
  const seen = new Set<string>([url.href]);
  let cur = raw;
  for (let hop = 0; hop < 2; hop++) {
    const ct = (cur.contentType ?? "").toLowerCase();
    if (!ct.includes("html") && ct !== "") break; // only HTML can carry a meta refresh
    const html = decodeHtml(cur);
    const bodyText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (bodyText.length > MIN_SUFFICIENT_TEXT) break; // has real content → not a redirect shell
    const target = metaRefreshTarget(html, undefined, cur.finalUrl ?? url.href);
    if (!target || seen.has(target)) break;
    seen.add(target);
    try {
      const next = await rawFetch(target, options, config.MAX_DOCUMENT_BYTES, proxy);
      diag.bytesTransferred += next.bytes.length;
      l.info("meta-refresh followed", { from: cur.finalUrl ?? url.href, to: target });
      cur = { ...next, finalUrl: next.finalUrl ?? target };
    } catch {
      break; // keep the shell; downstream will classify honestly
    }
  }
  return cur;
}

/** One attempt at a given proxy rung: HTTP-first fetch → content-quality render. */
async function attemptScrape(
  url: URL,
  options: ScrapeOptions,
  proxy: ProxyTier,
  diag: PageDiagnostics,
  stampMs: number,
  l: Logger,
): Promise<ScrapeResult> {
  const result = baseResult(url.href, stampMs);

  // --- HTTP-first fetch ---
  let raw: RawFetch | undefined;
  let fetchErrorCode: string | undefined;
  try {
    raw = await rawFetch(url.href, options, config.MAX_DOCUMENT_BYTES, proxy);
  } catch (e) {
    if (e instanceof CrawlError) {
      fetchErrorCode = e.code;
      if (e.code === "too_large") {
        result.status = "failed";
        result.error = { code: "too_large", message: e.message };
        result.documentStatus = detectDocType(undefined, url.href) !== "html" ? "too_large" : undefined;
        return result;
      }
      if (e.code === "ssrf_blocked") {
        result.status = "failed";
        result.error = { code: e.code, message: e.message };
        return result;
      }
    } else {
      fetchErrorCode = "fetch_failed";
    }
  }
  if (raw) {
    diag.fetchMode = "fetch";
    diag.bytesTransferred += raw.bytes.length;
    // Meta-refresh / Refresh-header following (WS8): a page that is essentially a
    // client-side redirect shell (e.g. expressjs.com → /en/) is not followed by
    // HTTP clients. Follow it, bounded to a couple of hops, when the body is thin.
    raw = await followMetaRefresh(raw, url, options, proxy, diag, l);
  }

  // If the cheap fetch failed outright, try the render engine as a fallback.
  if (!raw) {
    if (renderAvailable() && !options.disableRender) {
      try {
        const rr = await renderFetch(url.href, options, proxy);
        diag.renderMode = "playwright";
        diag.bytesTransferred += rr.bytesTransferred;
        captureExit(diag, proxy, rr.html);
        return finishHtml(result, url, rr.html, rr.statusCode, rr.contentType, {
          rendered: true, engine: "playwright", proxyUsed: rr.proxyUsed,
          escalationReason: `fetch_error:${fetchErrorCode}`, finalUrl: undefined, stampMs, options, l,
        });
      } catch (e) {
        result.status = "failed";
        result.error = { code: "fetch_and_render_failed", message: `fetch(${fetchErrorCode}) then render(${e instanceof Error ? e.message : e})` };
        return result;
      }
    }
    result.status = "failed";
    result.error = { code: fetchErrorCode ?? "fetch_failed", message: "Fetch failed and render unavailable/disabled" };
    return result;
  }

  const docType = detectDocType(raw.contentType, url.href);
  if (docType === "pdf") return finishPdf(result, url, raw, stampMs, l);
  if (docType === "docx") return finishDocx(result, url, raw, stampMs, l);
  if (docType === "xlsx") return finishXlsx(result, url, raw, stampMs, l);

  // --- Route: non-HTML structured/text (JSON/XML/CSV/plain text) ---
  // Handled directly, NEVER rendered. Detection uses Content-Type + a content
  // signature so a wrong Content-Type is recovered (WS1).
  if (docType !== "other-doc") {
    const nh = detectNonHtml(raw.contentType, raw.bytes, url.href);
    if (nh.kind) return finishNonHtml(result, url, raw, stampMs, l, nh);
  }

  // --- Route: other document (legacy office formats — no JS path) ---
  if (docType === "other-doc") {
    const ext = extFromUrl(url.href) || "document";
    const path = await persistRaw(url.href, `.${ext}`, raw.bytes, stampMs).catch(() => undefined);
    result.status = "partial";
    result.documentStatus = "unsupported";
    result.extractionMethod = "none";
    result.rawHtmlPath = path;
    result.metadata = { documentType: ext, note: `Legacy office format .${ext} not supported (no JS path); raw file retained.` };
    result.provenance = { ...result.provenance, finalUrl: raw.finalUrl, engine: "none", httpStatus: raw.statusCode, contentType: raw.contentType, proxyUsed: raw.proxyUsed };
    l.info("document type deferred", { ext });
    return result;
  }

  // --- Route: HTML (content-quality escalation) ---
  if (raw.bytes.length > config.MAX_HTML_BYTES) {
    result.status = "failed";
    result.error = { code: "too_large", message: `HTML ${raw.bytes.length} exceeds MAX_HTML_BYTES` };
    return result;
  }

  const fetchedHtml = decodeHtml(raw);
  captureExit(diag, proxy, fetchedHtml); // exit country if the fetch serves the result
  const assessment = assessHtmlSufficiency(fetchedHtml);
  const httpBad = raw.statusCode >= 400;
  const wantRender = options.forceRender === true || !assessment.sufficient || httpBad;
  const escalateReason = options.forceRender ? "force_render" : !assessment.sufficient ? assessment.reason : httpBad ? `http_status:${raw.statusCode}` : undefined;

  l.info("fetch complete", { statusCode: raw.statusCode, bytes: raw.bytes.length, sufficient: assessment.sufficient, reason: assessment.reason, signals: assessment.signals, wantRender });

  if (wantRender && !options.disableRender) {
    if (renderAvailable()) {
      try {
        const rr = await renderFetch(url.href, options, proxy);
        diag.renderMode = "playwright";
        diag.bytesTransferred += rr.bytesTransferred;
        captureExit(diag, proxy, rr.html); // render is a separate exit; recapture from its body
        l.info("render escalation fired", { reason: escalateReason });
        return finishHtml(result, url, rr.html, rr.statusCode, rr.contentType ?? raw.contentType, {
          rendered: true, engine: "playwright", proxyUsed: rr.proxyUsed, escalationReason: escalateReason, finalUrl: raw.finalUrl, stampMs, options, l, deepText: rr.deepText,
        });
      } catch (e) {
        l.warn("render escalation failed; using fetch html", { reason: escalateReason, error: e instanceof Error ? e.message : String(e) });
        return finishHtml(result, url, fetchedHtml, raw.statusCode, raw.contentType, {
          rendered: false, engine: "fetch", proxyUsed: raw.proxyUsed, escalationReason: `render_failed_after:${escalateReason}`, finalUrl: raw.finalUrl, stampMs, options, l,
        });
      }
    } else {
      return finishHtml(result, url, fetchedHtml, raw.statusCode, raw.contentType, {
        rendered: false, engine: "fetch", proxyUsed: raw.proxyUsed, escalationReason: `escalation_wanted_but_render_unavailable:${escalateReason}`, finalUrl: raw.finalUrl, stampMs, options, l,
      });
    }
  }

  const disabledReason = wantRender && options.disableRender ? `render_disabled:${escalateReason}` : undefined;
  return finishHtml(result, url, fetchedHtml, raw.statusCode, raw.contentType, {
    rendered: false, engine: "fetch", proxyUsed: raw.proxyUsed, escalationReason: disabledReason, finalUrl: raw.finalUrl, stampMs, options, l,
  });
}

interface FinishHtmlCtx {
  rendered: boolean;
  engine: ExtractionMethod;
  proxyUsed: boolean;
  escalationReason?: string;
  finalUrl?: string;
  stampMs: number;
  options: ScrapeOptions;
  l: Logger;
  /** Shadow-DOM-aware rendered text from the render engine (fallback only). */
  deepText?: string;
}

async function finishHtml(
  result: ScrapeResult,
  url: URL,
  html: string,
  statusCode: number,
  contentType: string | undefined,
  ctx: FinishHtmlCtx,
): Promise<ScrapeResult> {
  const baseUrl = ctx.finalUrl ?? url.href;
  // The ensemble (WS2) receives the render's shadow-DOM deep text and uses it as
  // one candidate when main-content is thin (web-component SPAs). It only diverges
  // from the default main-content path on thin pages, so working pages don't move.
  const extraction = extractFromHtml(html, baseUrl, ctx.options, ctx.deepText);
  const rawHtmlPath = await persistRaw(url.href, ".html", html, ctx.stampMs).catch(() => undefined);
  const usedShadowText = extraction.extractor === "shadow_deeptext";

  const hasContent =
    extraction.cleanedMarkdown.trim().length > 0 || extraction.cleanedText.length > 0;
  const escalationUnavailable = ctx.escalationReason?.startsWith("escalation_wanted_but_render_unavailable");
  const renderFailed = ctx.escalationReason?.startsWith("render_failed_after");
  const renderDisabled = ctx.escalationReason?.startsWith("render_disabled");
  // A 200 bot-defense JS challenge is NOT real content — never call it success.
  const challenged = looksLikeBotChallenge(html);

  let status: ScrapeStatus;
  if (!hasContent) {
    status = "failed";
  } else if (
    challenged ||
    statusCode >= 400 ||
    escalationUnavailable ||
    renderFailed ||
    renderDisabled ||
    extraction.cleanedText.length < MIN_SUFFICIENT_TEXT
  ) {
    status = "partial";
  } else {
    status = "success";
  }

  const provenance: Provenance = {
    sourceUrl: result.sourceUrl,
    finalUrl: ctx.finalUrl,
    engine: ctx.engine,
    httpStatus: statusCode,
    contentType,
    proxyUsed: ctx.proxyUsed,
    rendered: ctx.rendered,
    escalationReason: ctx.escalationReason,
    fetchedAt: new Date(ctx.stampMs).toISOString(),
  };

  ctx.l.info("scrape finished", {
    status,
    engine: ctx.engine,
    rendered: ctx.rendered,
    markdownLen: extraction.cleanedMarkdown.length,
    textLen: extraction.cleanedText.length,
    links: extraction.links.length,
  });

  return {
    ...result,
    canonicalUrl: extraction.canonicalUrl,
    title: extraction.title,
    cleanedMarkdown: extraction.cleanedMarkdown,
    cleanedText: extraction.cleanedText,
    rawHtmlPath,
    extractedLinks: extraction.links,
    discoveredDocuments: discoverDocuments(extraction.links),
    contentHash: contentHash(extraction.cleanedMarkdown, extraction.cleanedText),
    extractionMethod: ctx.engine,
    rendered: ctx.rendered,
    status,
    error: hasContent ? undefined : { code: "empty_content", message: "No content extracted" },
    provenance,
    metadata: {
      ...extraction.metadata,
      ...(challenged ? { botChallenge: true } : {}),
      ...(usedShadowText ? { shadowDomTextFallback: true } : {}),
      ...(extraction.extractor && extraction.extractor !== "main" ? { extractorWon: extraction.extractor } : {}),
    },
  };
}

async function finishDocx(
  result: ScrapeResult,
  url: URL,
  raw: RawFetch,
  stampMs: number,
  l: Logger,
): Promise<ScrapeResult> {
  // Validate the DOCX signature BEFORE the parser: a .docx URL that actually
  // served a 4xx page, a soft-404 HTML body, or a challenge must be classified
  // precisely — never handed to mammoth (which would emit a confusing
  // docx_extraction_failed and could surface HTML as "document text").
  const sig = classifyDocumentBytes(raw.bytes, "docx", raw.statusCode, raw.contentType);
  if (sig.kind !== "valid") return finishNonDocument(result, url, raw, stampMs, l, "docx", sig);

  const rawHtmlPath = await persistRaw(url.href, ".docx", raw.bytes, stampMs).catch(() => undefined);
  const extraction = await extractDocx(raw.bytes);
  const status: ScrapeStatus = extraction.status === "text_extracted" ? "success" : "failed";

  l.info("docx finished", { documentStatus: extraction.status });
  return {
    ...result,
    cleanedMarkdown: extraction.markdown,
    cleanedText: extraction.text,
    rawHtmlPath,
    extractedLinks: extraction.links ?? [],
    discoveredDocuments: discoverDocuments(extraction.links ?? []),
    contentHash: contentHash(extraction.markdown, extraction.text),
    extractionMethod: "docx",
    rendered: false,
    status,
    error:
      extraction.status !== "text_extracted"
        ? { code: "docx_extraction_failed", message: extraction.note ?? "DOCX extraction failed" }
        : undefined,
    documentStatus: extraction.status,
    metadata: extraction.note ? { note: extraction.note } : {},
    provenance: {
      sourceUrl: result.sourceUrl,
      finalUrl: raw.finalUrl,
      engine: "docx",
      httpStatus: raw.statusCode,
      contentType: raw.contentType,
      proxyUsed: raw.proxyUsed,
      rendered: false,
      fetchedAt: new Date(stampMs).toISOString(),
    },
  };
}

/**
 * A .pdf/.docx URL whose bytes are NOT the claimed document (dead link, soft-404
 * HTML, bot-challenge, or wrong magic). Classify honestly, surface NO document
 * text, and flag a challenge so downstream treats it as a wall — never success.
 */
async function finishNonDocument(
  result: ScrapeResult,
  url: URL,
  raw: RawFetch,
  stampMs: number,
  l: Logger,
  claimed: DocKind,
  sig: Exclude<DocSignatureVerdict, { kind: "valid" }>,
): Promise<ScrapeResult> {
  const err = verdictToError(sig, claimed);
  l.info("document signature rejected", { claimed, kind: sig.kind, status: raw.statusCode, contentType: raw.contentType, code: err.code });
  return {
    ...result,
    cleanedMarkdown: undefined, // never surface the non-document body as content
    cleanedText: undefined,
    extractedLinks: [],
    discoveredDocuments: [],
    extractionMethod: claimed,
    rendered: false,
    status: "failed",
    error: { code: err.code, message: err.message },
    documentStatus: "failed",
    metadata: { claimedDocumentType: claimed, signatureKind: sig.kind, ...(err.challenge ? { botChallenge: true } : {}) },
    provenance: {
      sourceUrl: result.sourceUrl,
      finalUrl: raw.finalUrl,
      engine: claimed,
      httpStatus: raw.statusCode,
      contentType: raw.contentType,
      proxyUsed: raw.proxyUsed,
      rendered: false,
      fetchedAt: new Date(stampMs).toISOString(),
    },
  };
}

/** XLSX workbook → table markdown + structured sheets (WS3). */
async function finishXlsx(result: ScrapeResult, url: URL, raw: RawFetch, stampMs: number, l: Logger): Promise<ScrapeResult> {
  const sig = classifyDocumentBytes(raw.bytes, "docx", raw.statusCode, raw.contentType); // xlsx shares the ZIP signature
  if (sig.kind !== "valid") return finishNonDocument(result, url, raw, stampMs, l, "docx", sig);
  const rawHtmlPath = await persistRaw(url.href, ".xlsx", raw.bytes, stampMs).catch(() => undefined);
  const ex = extractXlsx(raw.bytes);
  const status: ScrapeStatus = ex.status === "text_extracted" ? "success" : ex.status === "failed" || ex.status === "unsupported" ? "failed" : "partial";
  l.info("xlsx finished", { documentStatus: ex.status, sheets: ex.sheets?.length });
  return {
    ...result,
    cleanedMarkdown: ex.markdown,
    cleanedText: ex.text,
    rawHtmlPath,
    extractedLinks: ex.links ?? [],
    discoveredDocuments: discoverDocuments(ex.links ?? []),
    contentHash: contentHash(ex.markdown, ex.text),
    extractionMethod: "xlsx",
    rendered: false,
    status,
    error: ex.status === "failed" ? { code: "xlsx_extraction_failed", message: ex.note ?? "XLSX extraction failed" } : undefined,
    documentStatus: ex.status,
    metadata: { ...(ex.metadata ?? {}), ...(ex.note ? { note: ex.note } : {}) },
    provenance: { sourceUrl: result.sourceUrl, finalUrl: raw.finalUrl, engine: "xlsx", httpStatus: raw.statusCode, contentType: raw.contentType, proxyUsed: raw.proxyUsed, rendered: false, fetchedAt: new Date(stampMs).toISOString() },
  };
}

/** JSON/XML/CSV/plain-text resource → normalized text, no render (WS1). */
async function finishNonHtml(result: ScrapeResult, url: URL, raw: RawFetch, stampMs: number, l: Logger, nh: NonHtmlDetection): Promise<ScrapeResult> {
  const ex = await extractNonHtml(nh.kind!, raw.bytes, raw.contentType);
  const engineOf: Record<string, ExtractionMethod> = { json: "json", xml: "xml", csv: "csv", text: "text" };
  const hasContent = (ex.text?.trim().length ?? 0) > 0;
  l.info("non-html finished", { kind: nh.kind, detectedMime: nh.detectedMime, bySignature: nh.bySignature, chars: ex.text.length, links: ex.links.length });
  return {
    ...result,
    cleanedMarkdown: ex.markdown,
    cleanedText: ex.text,
    rawHtmlPath: await persistRaw(url.href, `.${nh.kind}`, raw.bytes, stampMs).catch(() => undefined),
    extractedLinks: ex.links,
    discoveredDocuments: discoverDocuments(ex.links),
    contentHash: contentHash(ex.markdown, ex.text),
    extractionMethod: engineOf[nh.kind!]!,
    rendered: false,
    status: hasContent ? "success" : "failed",
    error: hasContent ? undefined : { code: "empty_content", message: `empty ${nh.kind} resource` },
    documentStatus: undefined,
    metadata: { ...ex.metadata, ...(ex.note ? { note: ex.note } : {}), rawMime: raw.contentType, detectedMime: nh.detectedMime, mimeBySignature: nh.bySignature, routingDecision: `non_html:${nh.kind}` },
    provenance: { sourceUrl: result.sourceUrl, finalUrl: raw.finalUrl, engine: engineOf[nh.kind!]!, httpStatus: raw.statusCode, contentType: raw.contentType, proxyUsed: raw.proxyUsed, rendered: false, fetchedAt: new Date(stampMs).toISOString() },
  };
}

async function finishPdf(
  result: ScrapeResult,
  url: URL,
  raw: RawFetch,
  stampMs: number,
  l: Logger,
): Promise<ScrapeResult> {
  // Validate the PDF signature BEFORE the parser (see finishDocx rationale).
  const sig = classifyDocumentBytes(raw.bytes, "pdf", raw.statusCode, raw.contentType);
  if (sig.kind !== "valid") return finishNonDocument(result, url, raw, stampMs, l, "pdf", sig);

  const rawHtmlPath = await persistRaw(url.href, ".pdf", raw.bytes, stampMs).catch(() => undefined);
  const extraction = await extractPdf(raw.bytes);

  const status: ScrapeStatus =
    extraction.status === "text_extracted"
      ? "success"
      : extraction.status === "failed" || extraction.status === "unsupported"
        ? "failed"
        : "partial"; // scanned_ocr_required / partial / manual_review / too_large

  l.info("pdf finished", { documentStatus: extraction.status, numPages: extraction.numPages });

  return {
    ...result,
    title: extraction.title,
    cleanedMarkdown: extraction.markdown,
    cleanedText: extraction.text,
    rawHtmlPath,
    extractedLinks: extraction.links ?? [],
    discoveredDocuments: discoverDocuments(extraction.links ?? []),
    contentHash: contentHash(extraction.text, undefined),
    extractionMethod: "pdf",
    rendered: false,
    status,
    error:
      extraction.status === "failed"
        ? { code: "pdf_extraction_failed", message: extraction.note ?? "PDF extraction failed" }
        : undefined,
    documentStatus: extraction.status,
    metadata: {
      numPages: extraction.numPages,
      ...(extraction.note ? { note: extraction.note } : {}),
    },
    provenance: {
      sourceUrl: result.sourceUrl,
      finalUrl: raw.finalUrl,
      engine: "pdf",
      httpStatus: raw.statusCode,
      contentType: raw.contentType,
      proxyUsed: raw.proxyUsed,
      rendered: false,
      fetchedAt: new Date(stampMs).toISOString(),
    },
  };
}
