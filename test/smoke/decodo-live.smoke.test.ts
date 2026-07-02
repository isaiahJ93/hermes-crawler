import { describe, it, expect, beforeAll } from "vitest";
import { decodo, parseDecodoIpResponse } from "../../src/proxy/decodo";
import { rawFetch, decodeHtml } from "../../src/scrape/engines/fetch";
import { renderFetch, checkRenderRoute } from "../../src/scrape/engines/render";
import { scrapeUrl } from "../../src/scrape/scrapeUrl";
import { renderAvailable } from "../../src/config";

/**
 * LIVE Decodo connectivity — low-bandwidth, against https://ip.decodo.com/json.
 * Gated on DECODO_LIVE=1 AND real Decodo config (runs on the real host, not the
 * sandbox). Keep bytes minimal — this hits the 100 MB trial cap.
 *   DECODO_LIVE=1 DECODO_PROXY_HOST=... DECODO_PROXY_PORT=... \
 *   DECODO_PROXY_USERNAME=... DECODO_PROXY_PASSWORD=... \
 *   RENDER_SERVICE_URL=http://127.0.0.1:3000 npm run test:smoke
 */
const LIVE = process.env.DECODO_LIVE === "1" && decodo.isConfigured();
const TARGET = "https://ip.decodo.com/json";
const IP_RE = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/;

describe.skipIf(!LIVE)("Decodo live (low-bandwidth)", () => {
  // Preflight the render ROUTE so a plumbing 404 fails clearly here, not as a
  // render/proxy failure once Decodo bytes are on the line.
  beforeAll(async () => {
    if (renderAvailable()) {
      const rc = await checkRenderRoute();
      if (!rc.ok) throw new Error(`render route preflight failed: ${rc.error} (url=${rc.url})`);
    }
  });

  it("HTTP fetch through Decodo returns a proxy exit IP + location", async () => {
    const ep = decodo.endpoint();
    const raw = await rawFetch(TARGET, {}, 1 << 20, { server: ep.server, username: ep.username, password: ep.password });
    decodo.addBytes(raw.bytes.length);
    const info = parseDecodoIpResponse(decodeHtml(raw));
    expect(raw.statusCode).toBe(200);
    expect(info.ip ?? "").toMatch(IP_RE); // an exit IP
    expect(typeof info.countryCode).toBe("string"); // clean code, never an object
    expect(info.countryCode!.length).toBeLessThanOrEqual(4);
  }, 45000);

  it.skipIf(!renderAvailable())("Playwright render through Decodo returns a proxy exit IP", async () => {
    const ep = decodo.endpoint();
    const rr = await renderFetch(TARGET, {}, { server: ep.server, username: ep.username, password: ep.password });
    decodo.addBytes(rr.bytesTransferred);
    expect(rr.html).toMatch(IP_RE);
  }, 60000);

  it("scrapeUrl persists the ACTUAL exit country (from the response), not the config echo", async () => {
    const r = await scrapeUrl(TARGET, { proxyMode: "decodo_residential" });
    expect(r.status).toBe("success");
    expect(r.diagnostics?.proxyProvider).toBe("decodo");
    const c = r.diagnostics?.proxyCountry;
    expect(typeof c).toBe("string"); // clean code, never an object
    expect(c && c.length).toBeLessThanOrEqual(4); // e.g. "PH"/"AU" — the real exit
  }, 45000);
});
