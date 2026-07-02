import { describe, it, expect } from "vitest";
import { checkRenderRoute } from "../../src/scrape/engines/render";
import { renderAvailable } from "../../src/config";

/**
 * Route preflight — validates the ACTUAL endpoint the client POSTs to (not GET /
 * liveness). A wrong endpoint must report "render route not found", never a
 * render/proxy failure. Requires the render service up.
 */
describe.skipIf(!renderAvailable())("render route preflight", () => {
  it("route exists at the configured base (POST /scrape → 400/200, not 404)", async () => {
    const r = await checkRenderRoute();
    expect(r.ok).toBe(true);
    expect(r.status === 400 || r.status === 200).toBe(true);
    expect(r.url.endsWith("/scrape")).toBe(true);
  });

  it("a wrong base is reported as 'render route not found', not a failure", async () => {
    const r = await checkRenderRoute("http://127.0.0.1:3000/wrong-base");
    expect(r.ok).toBe(false);
    expect(r.status).toBe(404);
    expect(r.error ?? "").toContain("render route not found");
  });
});
