import { describe, it, expect, beforeAll } from "vitest";

// Ensure Decodo is NOT configured for this file, regardless of other files.
for (const k of ["DECODO_PROXY_HOST", "DECODO_PROXY_PORT", "DECODO_PROXY_USERNAME", "DECODO_PROXY_PASSWORD"]) {
  delete process.env[k];
}

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let scrapeUrl: typeof import("../../src/scrape/scrapeUrl").scrapeUrl;

describe("explicit decodo mode without config", () => {
  beforeAll(async () => {
    ({ scrapeUrl } = await import("../../src/scrape/scrapeUrl"));
  });

  it("→ proxy_not_configured (no request)", async () => {
    const r = await scrapeUrl("https://example.com/", { proxyMode: "decodo_residential" });
    expect(r.status).toBe("failed");
    expect(r.error?.code).toBe("proxy_not_configured");
    expect(r.diagnostics?.proxyMode).toBe("none");
  });
});
