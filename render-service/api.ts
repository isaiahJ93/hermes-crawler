/**
 * Playwright render service — Hermes Crawler.
 *
 * FIRST-PARTY re-implementation of the behaviour of Firecrawl's
 * apps/playwright-service-ts/api.ts (@183d750): singleton Chromium, one context
 * per request, a semaphore concurrency cap, a load + wait + selector strategy.
 * Extended for cost control: blocks non-content assets (images/media/fonts) +
 * ad/analytics/tracker domains BY DEFAULT (bandwidth = proxy $), accepts a
 * per-request proxy rung, and reports bytesTransferred. SSRF: the target is
 * checked by the crawler before this is called; here we also block sub-requests
 * to private IP literals (full DNS-rebind egress proxy is deferred).
 */
import express, { type Request, type Response } from "express";
import { chromium, type Browser } from "playwright";
import net from "node:net";
import ipaddr from "ipaddr.js";

const PORT = Number(process.env.RENDER_PORT ?? process.env.PORT ?? 3000);
const BLOCK_ASSETS_DEFAULT = /^(1|true|yes|on)$/i.test(process.env.BLOCK_ASSETS ?? process.env.BLOCK_MEDIA ?? "true");
const MAX_CONCURRENT_PAGES = Math.max(1, Number(process.env.MAX_CONCURRENT_PAGES ?? 5));
const ALLOW_LOCAL = /^(1|true|yes|on)$/i.test(process.env.ALLOW_LOCAL_ADDRESSES ?? "false");

// Non-content resource types — blocked by default. These are the bandwidth hogs
// that do not affect text/markdown extraction.
const BLOCKED_TYPES = new Set(["image", "media", "font"]);

// Ad / analytics / tracker / unnecessary third-party hosts — blocked by default.
const TRACKER_DOMAINS = [
  "doubleclick.net", "googlesyndication.com", "googletagservices.com", "googletagmanager.com",
  "google-analytics.com", "analytics.google.com", "adservice.google.com", "adnxs.com",
  "amazon-adsystem.com", "ads-twitter.com", "facebook.net", "connect.facebook.net",
  "hotjar.com", "segment.com", "segment.io", "mixpanel.com", "fullstory.com",
  "optimizely.com", "quantserve.com", "scorecardresearch.com", "criteo.com",
  "taboola.com", "outbrain.com", "newrelic.com", "nr-data.net", "bugsnag.com",
  "sentry.io", "cdn.cookielaw.org", "onetrust.com",
];

class Semaphore {
  private permits: number;
  private queue: Array<() => void> = [];
  constructor(n: number) {
    this.permits = n;
  }
  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }
    await new Promise<void>(resolve => this.queue.push(resolve));
  }
  release(): void {
    this.permits++;
    const next = this.queue.shift();
    if (next) {
      this.permits--;
      next();
    }
  }
  get active(): number {
    return MAX_CONCURRENT_PAGES - this.permits;
  }
}

const sem = new Semaphore(MAX_CONCURRENT_PAGES);
let browser: Browser | undefined;

async function getBrowser(): Promise<Browser> {
  if (browser) return browser;
  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--no-first-run", "--no-zygote"],
  });
  return browser;
}

function isPrivateHost(host: string): boolean {
  if (!net.isIP(host)) return false; // hostnames pass; DNS-rebind guard deferred
  return ipaddr.isValid(host) && ipaddr.parse(host).range() !== "unicast";
}

/** Scrub proxy creds out of any error text before it leaves this service. */
function redact(text: string, secrets: Array<string | undefined>): string {
  let out = text ?? "";
  for (const s of secrets) if (s && s.length >= 3) out = out.split(s).join("***");
  return out;
}

interface ProxyReq {
  server: string;
  username?: string;
  password?: string;
}
interface RenderAction {
  click?: string; // Playwright selector to click (e.g. a pagination anchor)
  waitMs?: number; // wait after the action (let AJAX repopulate the DOM)
}
interface ScrapeBody {
  url: string;
  wait_after_load?: number;
  timeout?: number;
  headers?: Record<string, string>;
  check_selector?: string;
  skip_tls_verification?: boolean;
  block_assets?: boolean;
  proxy?: ProxyReq;
  // Generic post-load interactions — e.g. click-to-paginate on a JS/AJAX list.
  // Source-agnostic: the adapter supplies selectors; the service just drives them.
  actions?: RenderAction[];
  // Bounded deterministic scroll for lazy/infinite-scroll public pages (WS4).
  // Default on; set false to disable. Strictly bounded (cycles/time), no crawling.
  scroll?: boolean;
}

/**
 * Bounded, deterministic scroll (WS4). Scrolls to the bottom in measured cycles,
 * detecting content growth, and stops after `quiet` no-growth cycles or when the
 * cycle/time cap is hit. Returns the number of cycles performed. This loads lazy
 * and infinite-scroll content on legitimate public pages — it never navigates,
 * clicks account/destructive controls, or crawls unboundedly.
 */
async function autoScroll(page: import("playwright").Page, opts: { maxCycles: number; maxMs: number; quiet: number }): Promise<number> {
  const start = Date.now();
  let lastHeight = -1;
  let quietRun = 0;
  let cycles = 0;
  for (; cycles < opts.maxCycles; cycles++) {
    if (Date.now() - start > opts.maxMs) break;
    const height = await page.evaluate(() => {
      const d: any = (globalThis as any).document;
      (globalThis as any).scrollTo(0, d.body ? d.body.scrollHeight : 0);
      return d.body ? d.body.scrollHeight : 0;
    }).catch(() => lastHeight);
    await page.waitForTimeout(600);
    if (height <= lastHeight) {
      if (++quietRun >= opts.quiet) break;
    } else quietRun = 0;
    lastHeight = height;
  }
  return cycles;
}

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", maxConcurrentPages: MAX_CONCURRENT_PAGES, activePages: sem.active, blockAssetsDefault: BLOCK_ASSETS_DEFAULT });
});

app.post("/scrape", async (req: Request, res: Response) => {
  const body = req.body as ScrapeBody;
  if (!body?.url || typeof body.url !== "string") {
    res.status(400).json({ pageError: "missing url" });
    return;
  }
  const timeout = Math.max(1000, Number(body.timeout ?? 20000));
  const blockAssets = body.block_assets ?? BLOCK_ASSETS_DEFAULT;

  await sem.acquire();
  const b = await getBrowser();
  const context = await b.newContext({
    ignoreHTTPSErrors: body.skip_tls_verification === true,
    userAgent: "Mozilla/5.0 (compatible; HermesCrawler/0.1; +internal) AppleWebKit/537.36",
    extraHTTPHeaders: body.headers,
    proxy: body.proxy?.server
      ? { server: body.proxy.server.includes("://") ? body.proxy.server : `http://${body.proxy.server}`, username: body.proxy.username, password: body.proxy.password }
      : undefined,
  });

  let bytesTransferred = 0;

  try {
    await context.route("**/*", route => {
      const request = route.request();
      const reqUrl = request.url();
      let host = "";
      try {
        host = new URL(reqUrl).hostname;
      } catch {
        /* ignore */
      }
      if (!ALLOW_LOCAL && isPrivateHost(host)) return route.abort();
      if (blockAssets) {
        if (BLOCKED_TYPES.has(request.resourceType())) return route.abort();
        if (TRACKER_DOMAINS.some(d => host.includes(d))) return route.abort();
      }
      return route.continue();
    });

    const page = await context.newPage();
    page.on("requestfinished", req => {
      req
        .sizes()
        .then(s => {
          bytesTransferred += (s.responseBodySize || 0) + (s.responseHeadersSize || 0);
        })
        .catch(() => {});
    });

    let status = 0;
    let contentType: string | undefined;
    try {
      const resp = await page.goto(body.url, { waitUntil: "load", timeout });
      status = resp?.status() ?? 0;
      contentType = resp?.headers()["content-type"];
      if (body.wait_after_load && body.wait_after_load > 0) await page.waitForTimeout(body.wait_after_load);
      if (body.check_selector) await page.waitForSelector(body.check_selector, { timeout });
      // Post-load interactions (e.g. click-to-paginate). A failed click does not
      // abort the render — the caller validates the resulting DOM.
      for (const action of Array.isArray(body.actions) ? body.actions : []) {
        if (action.click) await page.click(action.click, { timeout: Math.min(timeout, 15000) }).catch(() => {});
        if (action.waitMs && action.waitMs > 0) await page.waitForTimeout(Math.min(action.waitMs, 20000));
      }
      // Bounded deterministic scroll to load lazy / infinite-scroll content (WS4).
      let scrollCycles = 0;
      if (body.scroll !== false) {
        scrollCycles = await autoScroll(page, { maxCycles: 8, maxMs: 10_000, quiet: 2 }).catch(() => 0);
        if (scrollCycles > 0) await page.waitForTimeout(400); // settle after the last load
      }
      const content = await page.content();
      // Shadow-DOM-aware visible text. page.content() serializes only the LIGHT
      // DOM, so web-component SPAs (Lit/Stencil/etc., e.g. archive.org's
      // <app-root>) look empty even after rendering. Walk light DOM + shadow
      // roots to capture what the browser actually shows. Used downstream ONLY as
      // a fallback when light-DOM extraction is empty. Ordinary rendering — no
      // stealth, no fingerprint tricks.
      // Runs in the browser context; typed as `any` to avoid DOM libs in the
      // Node tsconfig. Walks light DOM + shadow roots, skipping non-content tags.
      const deepText = await page
        .evaluate(() => {
          const doc: any = (globalThis as any).document;
          const parts: string[] = [];
          const skip = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);
          const visit = (node: any) => {
            if (node.nodeType === 3) {
              const t = (node.textContent || "").trim();
              if (t) parts.push(t);
              return;
            }
            if (node.nodeType !== 1) return;
            if (skip.has(node.tagName)) return;
            if (node.shadowRoot) node.shadowRoot.childNodes.forEach(visit);
            node.childNodes.forEach(visit);
          };
          if (doc && doc.body) doc.body.childNodes.forEach(visit);
          return parts.join(" ").replace(/\s+/g, " ").trim();
        })
        .catch(() => "");
      // Aria snapshot (WS5): a standards-compliant text view that can surface
      // content from CLOSED shadow roots the DOM walk cannot reach. Uses the
      // browser's own accessibility representation — no JS patching / no
      // encapsulation breaking. Best-effort; unavailable → light DOM + deep walk.
      let a11yText = "";
      try {
        // ariaSnapshot yields YAML-ish `- role "name" [attrs]: value` lines. Keep
        // the human-visible names/values; drop role labels, urls and attributes.
        const snap = await page.locator("body").ariaSnapshot();
        a11yText = snap
          .replace(/\/url:\s*\S+/g, " ") // drop link urls
          .replace(/\[[^\]]*\]/g, " ") // drop [level=…] etc.
          .split("\n")
          .map(line => {
            const q = line.match(/"((?:[^"\\]|\\.)*)"/); // quoted accessible name
            if (q) return q[1];
            const kv = line.match(/^\s*-\s*(?:text|paragraph|heading|listitem|cell|term|definition)\s*:\s*(.+)$/i);
            return kv ? kv[1] : "";
          })
          .filter(Boolean)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
      } catch { /* best-effort */ }
      res.json({ content, deepText, a11yText, scrollCycles, pageStatusCode: status, contentType, bytesTransferred });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const pageError = redact(raw, [body.proxy?.username, body.proxy?.password]);
      res.status(200).json({ content: "", pageStatusCode: status || 0, contentType, bytesTransferred, pageError });
    } finally {
      await page.close().catch(() => {});
    }
  } finally {
    await context.close().catch(() => {});
    sem.release();
  }
});

const server = app.listen(PORT, () => {
  process.stdout.write(JSON.stringify({ msg: "render-service up", port: PORT, blockAssetsDefault: BLOCK_ASSETS_DEFAULT }) + "\n");
});

async function shutdown() {
  server.close();
  if (browser) await browser.close().catch(() => {});
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
