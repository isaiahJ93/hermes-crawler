import { describe, it, expect, beforeAll } from "vitest";
import { scrapeUrl } from "../../src/scrape/scrapeUrl";
import { renderAvailable } from "../../src/config";
import { logger } from "../../src/logger";

/**
 * Smoke tests — hit the real network. The escalation tests additionally require
 * the Playwright render service to be running (RENDER_SERVICE_URL set + up).
 * Run via: `npm run render &` then `npm run test:smoke`.
 */
const quiet = logger.child({ smoke: true });

const STATIC_HTML = "https://en.wikipedia.org/wiki/Procurement";
const PDF_TEXT = "https://pdfobject.com/pdf/sample.pdf";
const JS_GATED = "https://quotes.toscrape.com/js/";

describe("scrape(url) — real target-type URLs", () => {
  beforeAll(() => {
    if (!renderAvailable()) {
      throw new Error(
        "RENDER_SERVICE_URL is not set — start the render service and set it before smoke tests.",
      );
    }
  });

  it("static HTML (reference/directory page) extracts via cheap fetch, no render", async () => {
    const r = await scrapeUrl(STATIC_HTML, {}, quiet);
    expect(r.status).toBe("success");
    expect(r.extractionMethod).toBe("fetch");
    expect(r.rendered).toBe(false);
    expect(r.title ?? "").toContain("Procurement");
    expect((r.cleanedMarkdown ?? "").length).toBeGreaterThan(1000);
    expect(r.extractedLinks.length).toBeGreaterThan(20);
    expect(r.contentHash?.startsWith("sha256:")).toBe(true);
    expect(r.provenance.escalationReason).toBeUndefined();
  });

  it("PDF extracts text and is explicitly classified text_extracted", async () => {
    const r = await scrapeUrl(PDF_TEXT, {}, quiet);
    expect(r.extractionMethod).toBe("pdf");
    expect(r.documentStatus).toBe("text_extracted");
    expect(r.status).toBe("success");
    expect((r.cleanedText ?? "").length).toBeGreaterThan(100);
  });

  it("JS-gated page: fetch-only is INSUFFICIENT (control)", async () => {
    const r = await scrapeUrl(JS_GATED, { disableRender: true }, quiet);
    expect(r.rendered).toBe(false);
    // We must NOT report a JS shell as success, and must say why render was skipped.
    expect(r.status).toBe("partial");
    expect(r.provenance.escalationReason?.startsWith("render_disabled")).toBe(true);
    expect(r.cleanedText ?? "").not.toContain("Einstein");
  });

  it("JS-gated page: render fallback FIRES on 200-but-JS-shell and extracts real content", async () => {
    const r = await scrapeUrl(JS_GATED, {}, quiet);
    // Escalation happened because the fetch body was content-insufficient (not an HTTP error).
    expect(r.rendered).toBe(true);
    expect(r.extractionMethod).toBe("playwright");
    expect(r.provenance.escalationReason).toBeTruthy();
    expect(r.provenance.escalationReason).not.toContain("http_status");
    // Real content that only exists after JS runs:
    expect(r.cleanedText ?? "").toContain("Einstein");
    expect((r.cleanedMarkdown ?? "").length).toBeGreaterThan(200);
  });

  it("SSRF: caller-supplied private IP is refused, classified, never scraped", async () => {
    const r = await scrapeUrl("http://169.254.169.254/latest/meta-data/", {}, quiet);
    expect(r.status).toBe("failed");
    expect(r.error?.code).toBe("private_address");
    expect(r.rendered).toBe(false);
  });
});
