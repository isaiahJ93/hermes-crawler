import * as undici from "undici";
import { config } from "../../config";
import {
  getDispatcher,
  InsecureConnectionError,
  type ProxyOpts,
} from "../../vendor/firecrawl/secure-dispatcher";
import { decodeHtmlBuffer } from "../../vendor/firecrawl/decode-html-buffer";
import { redactError, describeError } from "../../proxy/redact";
import { classifyProxyConnectError } from "../../proxy/classify";
import { CrawlError } from "../../errors";
import type { ScrapeOptions } from "../../types";

export interface RawFetch {
  finalUrl: string;
  statusCode: number;
  contentType?: string;
  bytes: Buffer;
  proxyUsed: boolean;
}

/**
 * Read a response body stream into a Buffer with a hard byte cap.
 *
 * CORRECTNESS-CRITICAL: `value` from `reader.read()` is a VIEW into undici's
 * reusable socket receive buffer. That buffer is recycled on the very next read
 * (and during any intervening async work — DNS, disk I/O). We must therefore
 * copy each chunk into memory WE OWN *synchronously, inside the loop, before the
 * next `await`* — never keep the view and copy later, which would copy
 * already-overwritten bytes. `Buffer.alloc(n).set(view)` is an explicit,
 * pool-independent copy (not reliant on `Buffer.from`'s copy semantics).
 *
 * This is the single choke point for every fetched body (HTML and documents
 * alike route through `rawFetch` → here), so getting it right here is sufficient.
 *
 * Exported for the regression test in test/unit/fetch-body.test.ts.
 */
export async function readBodyCapped(
  body: ReadableStream<Uint8Array> | null,
  contentLength: number | undefined,
  maxBytes: number,
): Promise<Buffer> {
  if (contentLength !== undefined && contentLength > maxBytes) {
    throw new CrawlError(
      "too_large",
      `Content-Length ${contentLength} exceeds cap ${maxBytes}`,
    );
  }
  if (!body) return Buffer.alloc(0);
  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new CrawlError("too_large", `Body exceeds cap ${maxBytes}`);
      }
      // Own the bytes NOW, before the next read recycles undici's buffer.
      const owned = Buffer.alloc(value.byteLength);
      owned.set(value);
      chunks.push(owned);
    }
  }
  // chunks are already independent copies; concat just assembles them.
  return Buffer.concat(chunks);
}

/**
 * Cheap HTTP-first fetch via undici with the SSRF-guarding secure dispatcher.
 * Returns raw bytes + content-type; the orchestrator decides HTML vs document.
 */
export async function rawFetch(
  url: string,
  opts: ScrapeOptions,
  maxBytes: number,
  proxy?: ProxyOpts,
  init?: { method?: string; body?: string },
): Promise<RawFetch> {
  const proxyUsed = !!proxy?.server;
  try {
    const res = await undici.fetch(url, {
      dispatcher: getDispatcher(proxy, opts.skipTlsVerification),
      redirect: "follow",
      method: init?.method ?? "GET", // API-first adapters POST to JSON endpoints
      body: init?.body,
      headers: opts.headers,
      signal: AbortSignal.timeout(config.NAV_TIMEOUT_MS),
    });

    const contentType = res.headers.get("content-type") ?? undefined;
    const clHeader = res.headers.get("content-length");
    const contentLength = clHeader ? Number(clHeader) : undefined;
    const bytes = await readBodyCapped(
      res.body as ReadableStream<Uint8Array> | null,
      Number.isFinite(contentLength) ? contentLength : undefined,
      maxBytes,
    );

    return {
      finalUrl: res.url || url,
      statusCode: res.status,
      contentType,
      bytes,
      proxyUsed,
    };
  } catch (error) {
    if (error instanceof CrawlError) throw error;
    if (
      error instanceof InsecureConnectionError ||
      (error instanceof TypeError && error.cause instanceof InsecureConnectionError)
    ) {
      throw new CrawlError("ssrf_blocked", "Connection resolved to a private IP");
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new CrawlError("fetch_timeout", `Fetch timed out after ${config.NAV_TIMEOUT_MS}ms`, undefined, { cause: error });
    }
    const secrets = [proxy?.username, proxy?.password];
    const d = describeError(error, secrets);
    // Proxy CONNECT-stage denial (407 auth / 403 restricted-target) is a PROVIDER
    // outcome, not a target WAF and not a Hermes fetch bug — classify it distinctly.
    if (proxy?.server) {
      const pc = classifyProxyConnectError(d);
      if (pc) {
        throw new CrawlError(pc.code, `${pc.reason}${d.message ? ` [provider: ${d.message}]` : ""}`, undefined, { cause: error });
      }
    }
    // Otherwise surface the real (sanitized) transport reason + preserve the cause
    // chain, so an opaque "fetch failed" becomes a classified phase (dns/connect/tls/…).
    throw new CrawlError(
      "fetch_failed",
      `${d.phase}: ${d.name}: ${d.message}${d.code ? ` (${d.code})` : ""}`,
      undefined,
      { cause: error },
    );
  }
}

/** Decode raw HTML bytes to text using header/meta charset detection. */
export function decodeHtml(raw: RawFetch): string {
  return decodeHtmlBuffer(raw.bytes, raw.contentType).text;
}
