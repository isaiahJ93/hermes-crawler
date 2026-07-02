import { describe, it, expect } from "vitest";
import { assessHtmlSufficiency } from "../../src/scrape/quality";

describe("assessHtmlSufficiency (content-quality escalation gate)", () => {
  it("flags an empty body", () => {
    const a = assessHtmlSufficiency("");
    expect(a.sufficient).toBe(false);
    expect(a.reason).toBe("empty_body");
  });

  it("flags a JS app shell (empty mount + scripts, no text)", () => {
    const html = `<html><body><div id="root"></div><script>window.x=1</script></body></html>`;
    const a = assessHtmlSufficiency(html);
    expect(a.sufficient).toBe(false);
    // empty-after-strip or js_app_shell both acceptable; must NOT be sufficient
    expect(["empty_after_strip", "js_app_shell"]).toContain(a.reason);
  });

  it("flags a 'requires JavaScript' page with thin visible text", () => {
    const html = `<html><body><p>Loading…</p><noscript>Please enable JavaScript to view this site.</noscript></body></html>`;
    const a = assessHtmlSufficiency(html);
    expect(a.sufficient).toBe(false);
    expect(a.reason).toBe("requires_javascript");
  });

  it("accepts a page with substantial visible text", () => {
    const body = "Procurement is the process of finding and agreeing to terms. ".repeat(8);
    const html = `<html><body><article><h1>Procurement</h1><p>${body}</p></article></body></html>`;
    const a = assessHtmlSufficiency(html);
    expect(a.sufficient).toBe(true);
    expect(a.visibleTextLength).toBeGreaterThan(200);
  });
});
