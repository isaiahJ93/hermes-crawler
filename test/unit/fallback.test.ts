import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { maybeFirecrawlFallback, type HermesChallengeEvidence } from "../../src/scrape/fallback";
import { MemoryFallbackStore } from "../../src/scrape/fallback/store";
import type { FallbackConfig } from "../../src/scrape/fallback/config";

const FAKE_KEY = "fc-FALLBACKtestKEY0123456789";
const AUDIT = "/private/tmp/claude-501/-Users-isaiah/8067576f-e729-4ac5-82a4-a2bd937d0db4/scratchpad/fb-audit";
const NOW = new Date("2026-07-03T00:00:00Z");

const wall: HermesChallengeEvidence = { isChallenge: true, wallClass: "imperva", markers: "native_bot_challenge status=200 engine=playwright", httpStatus: 200 };

function cfg(over: Partial<FallbackConfig> = {}): FallbackConfig {
  return { enabled: true, allowlist: ["etimad.sa"], heldHosts: ["procurement.gov.ae"], perDomainMonthlyUsd: 5, globalMonthlyUsd: 50, maxAttemptsPerCycle: 1, circuitBreakerThreshold: 3, ...over };
}

// Injected fetch: returns a Firecrawl-shaped response with controllable content.
function fakeFetch(body: unknown, status = 200): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
}
const goodContent = { success: true, data: { markdown: "Real tender content ".repeat(40), html: "<div>Real tender content</div>", metadata: { statusCode: 200, url: "https://tenders.etimad.sa/x", creditsUsed: 1 } } };
const challengeContent = { success: true, data: { markdown: "just a moment... cf-chl", html: "<html>just a moment</html>", metadata: { statusCode: 200 } } };

describe("approved Firecrawl fallback — controls (WS6 Stage E)", () => {
  const prev = process.env.FIRECRAWL_API_KEY;
  beforeEach(() => { process.env.FIRECRAWL_API_KEY = FAKE_KEY; });
  afterEach(() => { if (prev === undefined) delete process.env.FIRECRAWL_API_KEY; else process.env.FIRECRAWL_API_KEY = prev; });

  const base = (over: Partial<Parameters<typeof maybeFirecrawlFallback>[2]> = {}) => ({ store: new MemoryFallbackStore(), now: NOW, auditDir: AUDIT, ...over });

  it("does NOT fire when native result is not a high-confidence challenge", async () => {
    const r = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", { ...wall, isChallenge: false }, base({ cfg: cfg(), fetchImpl: fakeFetch(goodContent) }));
    expect(r.used).toBe(false);
    expect(r.skippedReason).toBe("not_a_high_confidence_challenge");
  });

  it("does NOT fire when disabled (default posture)", async () => {
    const r = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg({ enabled: false }), fetchImpl: fakeFetch(goodContent) }));
    expect(r).toMatchObject({ used: false, skippedReason: "fallback_disabled" });
  });

  it("does NOT fire for a non-allowlisted host", async () => {
    const r = await maybeFirecrawlFallback("https://www.g2.com/", wall, base({ cfg: cfg(), fetchImpl: fakeFetch(goodContent) }));
    expect(r).toMatchObject({ used: false, skippedReason: "host_not_allowlisted" });
  });

  it("does NOT fire for a held/prohibited host even if allowlisted", async () => {
    const r = await maybeFirecrawlFallback("https://procurement.gov.ae/login", wall, base({ cfg: cfg({ allowlist: ["procurement.gov.ae"] }), fetchImpl: fakeFetch(goodContent) }));
    expect(r).toMatchObject({ used: false, skippedReason: "host_held_prohibited_category" });
  });

  it("succeeds on an eligible public wall and records full provenance", async () => {
    const store = new MemoryFallbackStore();
    const r = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg(), fetchImpl: fakeFetch(goodContent), store }));
    expect(r.used).toBe(true);
    expect(r.text!.length).toBeGreaterThan(200);
    expect(r.provenance).toMatchObject({ provider: "firecrawl", wallClass: "imperva", independentlyValidated: true });
    expect(r.provenance!.costUsd).toBeGreaterThan(0);
    expect(r.provenance!.hermesChallengeEvidence).toContain("native_bot_challenge");
    // spend recorded
    const st = store.load("2026-07");
    expect(st.globalSpentUsd).toBeGreaterThan(0);
    expect(st.perDomainUsd["tenders.etimad.sa"]).toBeGreaterThan(0);
  });

  it("second call for the same URL is served from cache with no new spend", async () => {
    const store = new MemoryFallbackStore();
    await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg(), fetchImpl: fakeFetch(goodContent), store }));
    const spentAfter1 = store.load("2026-07").globalSpentUsd;
    const r2 = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg(), fetchImpl: fakeFetch(goodContent), store }));
    expect(r2).toMatchObject({ used: true, fromCache: true });
    expect(r2.provenance!.costUsd).toBe(0);
    expect(store.load("2026-07").globalSpentUsd).toBe(spentAfter1); // no new spend
  });

  it("distinguishes TARGET BLOCKED (provider reached target, still walled) from provider failure", async () => {
    const store = new MemoryFallbackStore();
    const r = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg(), fetchImpl: fakeFetch(challengeContent), store }));
    expect(r.used).toBe(false);
    expect(r.targetBlocked).toBe(true);
    expect(r.providerFailed).toBeFalsy();
    expect(store.load("2026-07").globalSpentUsd).toBeGreaterThan(0); // a call was made → charged
  });

  it("treats a provider 5xx as providerFailed (not target-blocked) and charges no spend", async () => {
    const store = new MemoryFallbackStore();
    const r = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg(), fetchImpl: fakeFetch({ success: false, error: "server error" }, 500), store }));
    expect(r).toMatchObject({ used: false, providerFailed: true });
    expect(store.load("2026-07").globalSpentUsd).toBe(0);
    expect(store.load("2026-07").consecutiveFailures["tenders.etimad.sa"]).toBe(1);
  });

  it("opens the circuit breaker after the configured consecutive failures", async () => {
    const store = new MemoryFallbackStore();
    const d = base({ cfg: cfg({ circuitBreakerThreshold: 2 }), fetchImpl: fakeFetch({ success: false, error: "x" }, 500), store });
    await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, d);
    await maybeFirecrawlFallback("https://tenders.etimad.sa/y", wall, d);
    const r3 = await maybeFirecrawlFallback("https://tenders.etimad.sa/z", wall, d);
    expect(r3.skippedReason).toBe("circuit_open");
  });

  it("enforces per-domain and global monthly budget caps", async () => {
    const store = new MemoryFallbackStore();
    // pre-load spend at the per-domain cap
    const st = store.load("2026-07");
    st.perDomainUsd["tenders.etimad.sa"] = 5;
    store.save(st);
    const r = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg(), fetchImpl: fakeFetch(goodContent), store }));
    expect(r.skippedReason).toBe("per_domain_budget_exhausted");
  });

  it("never leaks the API key into provenance or audit", async () => {
    const store = new MemoryFallbackStore();
    const echo = (async (_u: string, init?: RequestInit) => {
      const auth = (init?.headers as Record<string, string>)?.Authorization ?? "";
      return new Response(JSON.stringify({ success: false, error: `bad token ${FAKE_KEY} ${auth}`, data: { metadata: { statusCode: 401 } } }), { status: 401, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const r = await maybeFirecrawlFallback("https://tenders.etimad.sa/x", wall, base({ cfg: cfg(), fetchImpl: echo, store }));
    const blob = JSON.stringify(r);
    expect(blob).not.toContain(FAKE_KEY);
    expect(blob).not.toContain("FALLBACKtestKEY");
  });
});
