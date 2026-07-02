import { describe, it, expect, beforeAll, afterAll } from "vitest";

// Configure fake Decodo creds BEFORE config is imported (env-only, per spec).
const FAKE = {
  DECODO_PROXY_HOST: "gate.decodo.example",
  DECODO_PROXY_PORT: "7000",
  DECODO_PROXY_USERNAME: "hermes_fake_user",
  DECODO_PROXY_PASSWORD: "FAKE_pw_9f3x",
  DECODO_COUNTRY: "AU",
  DECODO_USD_PER_GB: "2",
};
Object.assign(process.env, FAKE);

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let mod: typeof import("../../src/proxy/decodo");
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let ladder: typeof import("../../src/proxy/ladder");

describe("DecodoResidentialProvider", () => {
  beforeAll(async () => {
    mod = await import("../../src/proxy/decodo");
    ladder = await import("../../src/proxy/ladder");
  });
  afterAll(() => {
    for (const k of Object.keys(FAKE)) delete process.env[k];
  });

  it("is configured from env and exposes host/port/country (from config, not an auth URL)", () => {
    const d = mod.decodo;
    expect(d.isConfigured()).toBe(true);
    expect(d.host()).toBe(FAKE.DECODO_PROXY_HOST);
    expect(d.port()).toBe(7000);
    expect(d.country()).toBe("AU");
  });

  it("endpoint server carries NO credentials (no user:pass@host)", () => {
    const ep = mod.decodo.endpoint();
    expect(ep.server).toBe("http://gate.decodo.example:7000");
    expect(ep.server).not.toContain("@");
    expect(ep.server).not.toContain(FAKE.DECODO_PROXY_PASSWORD);
    expect(ep.username).toBe(FAKE.DECODO_PROXY_USERNAME);
    expect(ep.password).toBe(FAKE.DECODO_PROXY_PASSWORD);
    expect(mod.decodo.secrets()).toContain(FAKE.DECODO_PROXY_PASSWORD);
  });

  it("budget guard: exhausts once bytes cross the ceiling", async () => {
    const d = mod.decodo;
    expect(await d.isBudgetExhausted()).toBe(false); // default 100 MB, ~0 used
    d.addBytes(101 * 1024 * 1024); // over 100 MB
    expect(await d.isBudgetExhausted()).toBe(true);
  });

  it("estimatedCostUsd = bytes/GB × $/GB", () => {
    expect(mod.decodo.estimatedCostUsd(1024 ** 3)).toBeCloseTo(2, 5);
  });

  it("parseDecodoIpResponse flattens the country OBJECT to a clean code (never [object Object])", () => {
    const body = JSON.stringify({
      proxy: { ip: "87.121.93.145" },
      country: { name: "Japan", code: "JP", continent: "Asia" },
      city: { name: "Tokyo" },
      isp: { isp: "NTT" },
    });
    const info = mod.parseDecodoIpResponse(body);
    expect(info.ip).toBe("87.121.93.145");
    expect(info.countryCode).toBe("JP"); // the CODE, not the object
    expect(typeof info.countryCode).toBe("string");
    expect(JSON.stringify(info)).not.toContain("[object Object]");
    expect(info.city).toBe("Tokyo");
    expect(info.isp).toBe("NTT");
  });

  it("parseDecodoIpResponse handles a string country and garbage input", () => {
    expect(mod.parseDecodoIpResponse(JSON.stringify({ ip: "1.2.3.4", country: "US" })).countryCode).toBe("US");
    expect(mod.parseDecodoIpResponse("not json")).toEqual({});
  });

  it("parseExitCountry extracts the ACTUAL exit code from a response (fact over config echo)", () => {
    const body = JSON.stringify({ proxy: { ip: "49.146.35.217" }, country: { name: "Philippines", code: "PH" } });
    expect(mod.decodo.parseExitCountry(body)).toBe("PH"); // NOT the configured "AU"
    expect(mod.decodo.parseExitCountry("<html>not an ip-check</html>")).toBeUndefined(); // → config fallback
  });

  it("country() is the config echo (fallback only); a clean string, never an object", () => {
    expect(typeof mod.decodo.country()).toBe("string");
    expect(mod.decodo.country()).toBe("AU");
  });

  it("ladder: no_proxy default; decodo appended in auto; none-only when requested", () => {
    expect(ladder.proxyLadder({ proxyMode: "none" }).map(t => t.mode)).toEqual(["none"]);
    const auto = ladder.proxyLadder({}).map(t => t.mode);
    expect(auto[0]).toBe("none");
    expect(auto).toContain("residential"); // decodo configured ⇒ appended
    expect(ladder.proxyLadder({ proxyMode: "decodo_residential" }).map(t => t.mode)).toEqual(["residential"]);
  });
});
