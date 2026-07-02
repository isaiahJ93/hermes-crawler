import { describe, it, expect } from "vitest";
import { classifyProxyConnectError } from "../../src/proxy/classify";
import { describeError, type ErrorDetail } from "../../src/proxy/redact";

function detail(chain: { name: string; message: string; code?: string }[]): ErrorDetail {
  return { name: chain[0]!.name, message: chain[0]!.message, code: chain.find(c => c.code)?.code, phase: "", chain };
}

describe("classifyProxyConnectError", () => {
  it("CONNECT 407 → proxy_auth_failed", () => {
    expect(classifyProxyConnectError(detail([{ name: "Error", message: "Proxy response (407) !== 200 when HTTP Tunneling" }]))?.code).toBe("proxy_auth_failed");
    expect(classifyProxyConnectError(detail([{ name: "Error", message: "407 Proxy Authentication Required" }]))?.code).toBe("proxy_auth_failed");
  });
  it("CONNECT 403 restricted target → proxy_provider_denied_target", () => {
    expect(classifyProxyConnectError(detail([{ name: "Error", message: "Proxy response (403) !== 200 when HTTP Tunneling" }]))?.code).toBe("proxy_provider_denied_target");
    expect(classifyProxyConnectError(detail([{ name: "Error", message: "access denied. restricted target" }]))?.code).toBe("proxy_provider_denied_target");
  });
  it("a generic connect error is NOT a proxy denial (→ undefined, falls to fetch_failed)", () => {
    expect(classifyProxyConnectError(detail([{ name: "Error", message: "connect ECONNREFUSED 1.2.3.4:443", code: "ECONNREFUSED" }]))).toBeUndefined();
  });
});

describe("describeError", () => {
  it("walks the cause chain, redacts secrets, and infers phase", () => {
    const root = Object.assign(new Error("getaddrinfo ENOTFOUND gate.decodo.example"), { code: "ENOTFOUND" });
    const wrapped = new TypeError("fetch failed", { cause: root });
    const d = describeError(wrapped, ["s3cretPW"]);
    expect(d.name).toBe("TypeError");
    expect(d.chain.length).toBeGreaterThanOrEqual(2);
    expect(d.code).toBe("ENOTFOUND");
    expect(d.phase).toBe("dns");
  });
  it("redacts credentials that leak into an error message", () => {
    const err = new Error("proxy http://user:s3cretPW@host failed");
    const d = describeError(err, ["user", "s3cretPW"]);
    expect(JSON.stringify(d)).not.toContain("s3cretPW");
  });
  it("infers tls / timeout phases", () => {
    expect(describeError(Object.assign(new Error("write EPROTO ... SSL alert"), { code: "EPROTO" }), []).phase).toBe("tls");
    expect(describeError(Object.assign(new Error("connect timeout"), { code: "UND_ERR_CONNECT_TIMEOUT" }), []).phase).toBe("timeout");
  });
});
