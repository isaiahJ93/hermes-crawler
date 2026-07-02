import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { computeCost, costAssumptions } from "../../bench/h2h/cost";
import type { NormalizedResult, ResultAnalysis } from "../../bench/h2h/types";

function nr(p: Partial<NormalizedResult>): NormalizedResult {
  return {
    url: "https://x/", provider: "hermes", success: true, markdown: "", cleanText: "",
    metadata: {}, links: [], tables: { count: 0, rows: 0 }, botChallenge: false,
    extractionMode: "fetch", renderUsed: false, proxyUsed: false, latencyMs: 1000,
    estimatedCostUsd: 0, bytesTransferred: 100_000, ...p,
  };
}
const acq = (ok: boolean): ResultAnalysis => ({ acquisitionApplicable: true, reached: ok, acquisitionSuccess: ok, meaningfulContentSuccess: ok, challengeBehaviour: ok ? "acquired_real_content" : "hard_failure_unknown" });

describe("h2h cost model (correction 3)", () => {
  const saved: Record<string, string | undefined> = {};
  const setEnv = (k: string, v: string) => { saved[k] = process.env[k]; process.env[k] = v; };
  beforeEach(() => {
    setEnv("HERMES_CPU_USD_PER_HR", "0.04");
    setEnv("HERMES_EGRESS_USD_PER_GB", "0");
    setEnv("HERMES_MONTHLY_FIXED_USD", "60");
    setEnv("HERMES_PAGES_PER_MONTH", "100000");
    setEnv("HERMES_COST_PER_PAGE_USD", "0");
    setEnv("FIRECRAWL_USD_PER_CREDIT", "0.00083");
  });
  afterEach(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

  it("reports fully-loaded ≥ marginal for Hermes (fixed infra added)", () => {
    const finals = [nr({ latencyMs: 1800 }), nr({ latencyMs: 500 })];
    const c = computeCost("hermes", finals, [acq(true), acq(true)], costAssumptions());
    expect(c.fullyLoadedPerUsableUsd).toBeGreaterThan(c.marginalPerUsableUsd);
    // fixed component = 60/100000 = 0.0006/page
    expect(c.fullyLoadedPerUsableUsd - c.marginalPerUsableUsd).toBeCloseTo(0.0006, 6);
  });

  it("cost is per USABLE extraction, not per request (failures raise per-usable cost)", () => {
    const finals = [nr({ latencyMs: 1000 }), nr({ latencyMs: 1000, success: false })];
    const c = computeCost("hermes", finals, [acq(true), acq(false)], costAssumptions());
    expect(c.usablePages).toBe(1);
    expect(c.pages).toBe(2);
    // per-usable divides total (2 pages of compute) by 1 usable
    const perOne = computeCost("hermes", [finals[0]!], [acq(true)], costAssumptions());
    expect(c.marginalPerUsableUsd).toBeGreaterThan(perOne.marginalPerUsableUsd);
  });

  it("Firecrawl fully-loaded == marginal (no infra on our side)", () => {
    const finals = [nr({ provider: "firecrawl", estimatedCostUsd: 0.00083 }), nr({ provider: "firecrawl", estimatedCostUsd: 0.00083 })];
    const c = computeCost("firecrawl", finals, [acq(true), acq(true)], costAssumptions());
    expect(c.fullyLoadedPer1000UsableUsd).toBe(c.marginalPer1000UsableUsd);
    expect(c.marginalPer1000UsableUsd).toBeCloseTo(0.83, 3); // 0.00083 × 1000
  });
});
