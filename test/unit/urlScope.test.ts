import { describe, it, expect } from "vitest";
import { normalizeUrl, dedupeKey, scopeFromSeed, inScope } from "../../src/discovery/urlScope";

describe("normalizeUrl", () => {
  it("lowercases host, drops fragment + default port", () => {
    expect(normalizeUrl("HTTP://Example.com:80/a/b#frag")).toBe("http://example.com/a/b");
    expect(normalizeUrl("https://Example.com:443/x")).toBe("https://example.com/x");
  });
  it("resolves relative against base", () => {
    expect(normalizeUrl("/path?q=1", "https://a.com/base/")).toBe("https://a.com/path?q=1");
  });
  it("rejects non-http(s)", () => {
    expect(normalizeUrl("ftp://x/y")).toBeUndefined();
    expect(normalizeUrl("mailto:a@b.com")).toBeUndefined();
  });
});

describe("dedupeKey", () => {
  it("collapses protocol / www / trailing slash", () => {
    const a = dedupeKey("https://www.Example.com/a/");
    const b = dedupeKey("http://example.com/a");
    expect(a).toBe(b);
    expect(a).toBe("example.com/a");
  });
  it("keeps query string", () => {
    expect(dedupeKey("https://x.com/p?id=2")).toBe("x.com/p?id=2");
  });
});

describe("inScope", () => {
  const base = scopeFromSeed("https://www.example.com/products", { includeSubdomains: false })!;
  it("keeps same registrable host, rejects other domains", () => {
    expect(inScope("https://example.com/products/x", base)).toBe(true);
    expect(inScope("https://other.com/products", base)).toBe(false);
  });
  it("excludes subdomains unless enabled", () => {
    expect(inScope("https://shop.example.com/x", base)).toBe(false);
    const sub = scopeFromSeed("https://example.com/", { includeSubdomains: true })!;
    expect(inScope("https://shop.example.com/x", sub)).toBe(true);
  });
  it("applies include/exclude path rules", () => {
    const scoped = scopeFromSeed("https://example.com/", {
      includePaths: ["/products"],
      excludePaths: ["/products/private"],
    })!;
    expect(inScope("https://example.com/products/a", scoped)).toBe(true);
    expect(inScope("https://example.com/about", scoped)).toBe(false);
    expect(inScope("https://example.com/products/private/x", scoped)).toBe(false);
  });
});
