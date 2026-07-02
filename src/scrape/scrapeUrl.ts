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
import { extractFromHtml } from "./extract";
import { contentHash, discoverDocuments } from "./output";
import { proxyLadder, isBlockSignal, type ProxyTier } from "../proxy/ladder";
import { decodo } from "../proxy/decodo";
import type {
  ExtractionMethod,
  PageDiagnostics,
  Provenance,
  ScrapeOptions,
  ScrapeResult,
  ScrapeStatus,
} from "../types";

type DocType = "pdf" | "docx" | "other-doc" | "html";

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
export async function scrapeUrl(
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
          rendered: true, engine: "playwright", proxyUsed: rr.proxyUsed, escalationReason: escalateReason, finalUrl: raw.finalUrl, stampMs, options, l,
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
  const extraction = extractFromHtml(html, baseUrl, ctx.options);
  const rawHtmlPath = await persistRaw(url.href, ".html", html, ctx.stampMs).catch(() => undefined);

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
    metadata: challenged ? { ...extraction.metadata, botChallenge: true } : extraction.metadata,
  };
}

async function finishDocx(
  result: ScrapeResult,
  url: URL,
  raw: RawFetch,
  stampMs: number,
  l: Logger,
): Promise<ScrapeResult> {
  const rawHtmlPath = await persistRaw(url.href, ".docx", raw.bytes, stampMs).catch(() => undefined);
  const extraction = await extractDocx(raw.bytes);
  const status: ScrapeStatus = extraction.status === "text_extracted" ? "success" : "failed";

  l.info("docx finished", { documentStatus: extraction.status });
  return {
    ...result,
    cleanedMarkdown: extraction.markdown,
    cleanedText: extraction.text,
    rawHtmlPath,
    extractedLinks: [],
    discoveredDocuments: [],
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

async function finishPdf(
  result: ScrapeResult,
  url: URL,
  raw: RawFetch,
  stampMs: number,
  l: Logger,
): Promise<ScrapeResult> {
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
    extractedLinks: [],
    discoveredDocuments: [],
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
