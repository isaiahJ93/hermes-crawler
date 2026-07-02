import { describe, it, expect, beforeAll, afterAll } from "vitest";

// Fake Decodo config with a ZERO budget (kill switch) BEFORE config import.
const ENV = {
  DECODO_PROXY_HOST: "budget.decodo.example",
  DECODO_PROXY_PORT: "7000",
  DECODO_PROXY_USERNAME: "hermes_fake_user",
  DECODO_PROXY_PASSWORD: "FAKE_pw_budget",
  DECODO_BUDGET_MB: "0",
};
Object.assign(process.env, ENV);

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let scrapeUrl: typeof import("../../src/scrape/scrapeUrl").scrapeUrl;

describe("BUDGET GUARD — halts Decodo BEFORE issuing a request", () => {
  beforeAll(async () => {
    ({ scrapeUrl } = await import("../../src/scrape/scrapeUrl"));
  });
  afterAll(() => {
    for (const k of Object.keys(ENV)) delete process.env[k];
  });

  it("explicit decodo with exhausted budget → proxy_budget_exhausted (no request)", async () => {
    const r = await scrapeUrl("https://example.com/", { proxyMode: "decodo_residential" });
    expect(r.status).toBe("failed");
    expect(r.error?.code).toBe("proxy_budget_exhausted");
    expect(r.diagnostics?.blockReason).toBe("proxy_budget_exhausted");
    expect(r.diagnostics?.proxyProvider).toBe("decodo");
    // fetchMode stays "skipped" — we never issued the request.
    expect(r.diagnostics?.fetchMode).toBe("skipped");
  });
});
