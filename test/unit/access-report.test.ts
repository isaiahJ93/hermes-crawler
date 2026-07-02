import { describe, it, expect } from "vitest";
import { GULF_PROFILES } from "../../bench/gulf-access-profiles";
import { accessReport } from "../../src/adapters/types";

describe("Gulf priority-list access report (Rider 1)", () => {
  const r = accessReport(GULF_PROFILES);

  it("covers all 8 priority targets", () => {
    expect(r.totalProbed).toBe(8);
  });

  it("only ~37.5% is public-crawler self-hostable; the rest splits across distinct walls", () => {
    // #1 Bahrain, #4 Abu Dhabi, #7 Ashghal
    expect(r.openSelfHostablePct).toBe(37.5);
    // #3 Dubai, #5 UAE Federal, #8 Bahrain eTendering
    expect(r.loginOnlyPct).toBe(37.5);
    expect(r.portalAgentDependentPct).toBe(37.5);
    // #2 Monaqasat
    expect(r.geoFencedPct).toBe(12.5);
    // #6 Etimad
    expect(r.botChallengePct).toBe(12.5);
    expect(r.firecrawlDependentPct).toBe(12.5);
    // #4 Abu Dhabi
    expect(r.apiFirstPct).toBe(12.5);
    // zero genuine IP-reputation blocks so far → Decodo idle
    expect(r.proxyNeededPct).toBe(0);
  });

  it("login-gated sources are NOT counted as self-hostable", () => {
    const dubai = GULF_PROFILES.find(p => p.source === "dubai_esupply")!;
    expect(dubai.wallClass).toBe("open"); // network-open
    expect(dubai.loginRequired).toBe(true); // but auth-gated
    expect(accessReport([dubai]).openSelfHostablePct).toBe(0);
  });
});
