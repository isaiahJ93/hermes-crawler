import { describe, it, expect } from "vitest";
import { resolveRenderUrl, RENDER_ROUTE } from "../../src/scrape/engines/render";

/**
 * Contract: RENDER_SERVICE_URL is the BASE; the client owns the /scrape route.
 * Tolerant of a base that already includes the route or a trailing slash, so the
 * classic base-vs-/scrape mismatch (a clean 404) can't happen.
 */
describe("resolveRenderUrl", () => {
  it("appends the route to a base URL", () => {
    expect(resolveRenderUrl("http://127.0.0.1:3000")).toBe("http://127.0.0.1:3000/scrape");
  });
  it("normalizes a trailing slash", () => {
    expect(resolveRenderUrl("http://127.0.0.1:3000/")).toBe("http://127.0.0.1:3000/scrape");
  });
  it("does NOT double-append when the route is already present", () => {
    expect(resolveRenderUrl("http://127.0.0.1:3000/scrape")).toBe("http://127.0.0.1:3000/scrape");
    expect(resolveRenderUrl("http://127.0.0.1:3000/scrape/")).toBe("http://127.0.0.1:3000/scrape");
  });
  it("route constant matches the service", () => {
    expect(RENDER_ROUTE).toBe("/scrape");
  });
});
