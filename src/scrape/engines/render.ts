import { config } from "../../config";
import { CrawlError } from "../../errors";
import { redactError, redactSecrets } from "../../proxy/redact";
import type { ScrapeOptions } from "../../types";
import type { ProxyOpts } from "../../vendor/firecrawl/secure-dispatcher";

export interface RenderResult {
  finalUrl?: string;
  statusCode: number;
  contentType?: string;
  html: string;
  /** Shadow-DOM-aware rendered visible text (fallback for web-component SPAs). */
  deepText?: string;
  proxyUsed: boolean;
  bytesTransferred: number;
}

/** Generic post-load interaction (source-agnostic) — e.g. click-to-paginate. */
export interface RenderAction {
  click?: string;
  waitMs?: number;
}

/** The single route the render service exposes. Owned here (the client), matches api.ts. */
export const RENDER_ROUTE = "/scrape";

/**
 * Resolve the scrape endpoint from RENDER_SERVICE_URL. CONVENTION: the env is the
 * render service BASE (e.g. http://127.0.0.1:3000); the client appends the route.
 * Tolerant of an env that already includes the route (or a trailing slash) so
 * nobody produces /scrape/scrape or a base-vs-full mismatch.
 */
export function resolveRenderUrl(base: string): string {
  const u = base.replace(/\/+$/, "");
  return u.endsWith(RENDER_ROUTE) ? u : `${u}${RENDER_ROUTE}`;
}

function renderScrapeUrl(): string {
  if (!config.RENDER_SERVICE_URL) throw new CrawlError("render_unavailable", "RENDER_SERVICE_URL is not configured");
  return resolveRenderUrl(config.RENDER_SERVICE_URL);
}

/**
 * Preflight the ACTUAL route the client uses (not GET / liveness). POSTs an empty
 * body: 400 (missing url) / 200 ⇒ route exists; 404 ⇒ wrong endpoint. Lets a
 * plumbing 404 surface as "render route not found", never as render/proxy failure.
 */
export async function checkRenderRoute(baseOverride?: string): Promise<{ ok: boolean; url: string; status?: number; error?: string }> {
  const base = baseOverride ?? config.RENDER_SERVICE_URL;
  if (!base) return { ok: false, url: "", error: "RENDER_SERVICE_URL is not configured" };
  const url = resolveRenderUrl(base);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404) return { ok: false, url, status: 404, error: `render route not found at ${url}` };
    return { ok: true, url, status: res.status };
  } catch (e) {
    return { ok: false, url, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * HTTP client to the Playwright render service. Called only when the fetch result
 * is insufficient. Passes the proxy rung (per-request) and asks the service to
 * block non-content assets by default (bandwidth = proxy $). The render service
 * reports bytesTransferred (the sub-request bill).
 */
export async function renderFetch(
  url: string,
  opts: ScrapeOptions,
  proxy?: ProxyOpts,
  actions?: RenderAction[],
): Promise<RenderResult> {
  const endpoint = renderScrapeUrl();
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        wait_after_load: opts.waitFor ?? 0,
        timeout: config.NAV_TIMEOUT_MS,
        headers: opts.headers,
        skip_tls_verification: opts.skipTlsVerification ?? false,
        block_assets: true,
        actions: actions && actions.length ? actions : undefined,
        proxy: proxy?.server
          ? { server: proxy.server, username: proxy.username, password: proxy.password }
          : undefined,
      }),
      signal: AbortSignal.timeout(config.NAV_TIMEOUT_MS + 15000),
    });
  } catch (error) {
    throw new CrawlError("render_failed", redactError(error, [proxy?.username, proxy?.password]));
  }

  if (res.status === 404) {
    // Plumbing, not a render/proxy failure — a wrong endpoint. Say so distinctly.
    throw new CrawlError(
      "render_route_not_found",
      `Render route not found at ${endpoint} — set RENDER_SERVICE_URL to the render service base (e.g. http://127.0.0.1:3000)`,
      404,
    );
  }
  if (!res.ok) {
    throw new CrawlError("render_failed", `Render service returned HTTP ${res.status}`, res.status);
  }

  const json = (await res.json()) as {
    content?: string;
    deepText?: string;
    a11yText?: string;
    scrollCycles?: number;
    pageStatusCode?: number;
    contentType?: string;
    pageError?: string;
    bytesTransferred?: number;
  };

  // No content, or empty content WITH a page error (e.g. proxy/nav failure) ⇒ a
  // real render failure. Surface it (classified), scrubbing proxy creds first —
  // don't silently return empty and mislabel it downstream as empty_content.
  if (typeof json.content !== "string" || (json.content === "" && json.pageError)) {
    throw new CrawlError("render_failed", redactSecrets(json.pageError ?? "Render service returned no content", [proxy?.username, proxy?.password]));
  }

  return {
    finalUrl: undefined,
    statusCode: json.pageStatusCode ?? 200,
    contentType: json.contentType,
    html: json.content,
    // Deep text used as an ensemble candidate for web-component SPAs: the richer
    // of the shadow-DOM walk (open roots) and the accessibility tree (can reach
    // closed roots). Both are standards-compliant; neither breaks encapsulation.
    deepText: [json.deepText, json.a11yText].filter((s): s is string => typeof s === "string").sort((a, b) => b.length - a.length)[0],
    proxyUsed: !!proxy?.server,
    bytesTransferred: json.bytesTransferred ?? 0,
  };
}
