import { describe, it, expect } from "vitest";
import { contentHash, discoverDocuments } from "../../src/scrape/output";

describe("contentHash", () => {
  it("is deterministic and sha256-prefixed", () => {
    const a = contentHash("hello world", undefined);
    const b = contentHash("hello world", undefined);
    expect(a).toBe(b);
    expect(a?.startsWith("sha256:")).toBe(true);
  });
  it("prefers primary, falls back to secondary, undefined when both empty", () => {
    expect(contentHash("primary", "fallback")).not.toBe(contentHash("", "fallback"));
    expect(contentHash("", "fallback")).toBe(contentHash("fallback", undefined));
    expect(contentHash(undefined, undefined)).toBeUndefined();
  });
});

describe("discoverDocuments", () => {
  it("finds document links by extension (case-insensitive), dedupes", () => {
    const docs = discoverDocuments([
      "https://a.example/report.pdf",
      "https://a.example/page.html",
      "https://a.example/spec.DOCX",
      "https://a.example/report.pdf",
      "https://a.example/nope",
      "not-a-url",
    ]);
    expect(docs).toEqual([
      { url: "https://a.example/report.pdf", type: "pdf" },
      { url: "https://a.example/spec.DOCX", type: "docx" },
    ]);
  });
});
