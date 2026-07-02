import { describe, it, expect } from "vitest";
import { decodeHtmlBuffer } from "../../src/vendor/firecrawl/decode-html-buffer";
import { extractFromHtml } from "../../src/scrape/extract";

/**
 * WS3 byte-clean multilingual fixtures. Phase-2's Arabic/multilingual "failures"
 * were all DEAD URLs (u.ae/ar-ae → 404, zh.wikipedia → 404, moj PDF → moved), NOT
 * decode/extract bugs. These fixtures lock the decode→extract→cleanup path so
 * Arabic/CJK survive byte-exact, bidi marks are preserved, cleanup does not strip
 * non-ASCII as noise, and there is no transliteration.
 */
const AR_SENTENCE = "المنافسات الحكومية في أبوظبي — مناقصة رقم ٦٣٣١٠٥"; // real Arabic incl. Arabic-Indic digits
const AR_WITH_BIDI = "‏السعر: 100 درهم‎"; // RLM … LRM around a Latin number

describe("multilingual decode + extraction (WS3)", () => {
  it("UTF-8 Arabic survives byte-exact through decode (header charset)", () => {
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${AR_SENTENCE}</title></head><body><h1>${AR_SENTENCE}</h1><p>${AR_WITH_BIDI}</p></body></html>`;
    const buf = Buffer.from(html, "utf8");
    const { text, charset } = decodeHtmlBuffer(buf, "text/html; charset=utf-8");
    expect(charset).toBe("utf-8");
    expect(text).toContain(AR_SENTENCE); // no mojibake
    expect(text).toContain("‏"); // RLM preserved
    expect(text).toContain("‎"); // LRM preserved
  });

  it("windows-1256 Arabic decodes correctly from the header charset (not garbled)", () => {
    // Encode a short Arabic string in windows-1256 and prove header-charset decode restores it.
    const arabic = "مرحبا"; // "hello"
    // windows-1256 code points for م ر ح ب ا
    const win1256 = Buffer.from([0xe3, 0xd1, 0xcd, 0xc8, 0xc7]);
    const html = Buffer.concat([Buffer.from("<html><body>", "latin1"), win1256, Buffer.from("</body></html>", "latin1")]);
    const { text } = decodeHtmlBuffer(html, "text/html; charset=windows-1256");
    expect(text).toContain(arabic);
    // A naive utf-8 read would have produced replacement chars — assert it did NOT.
    expect(text).not.toContain("�");
  });

  it("cleanup/extraction keeps Arabic content (does not strip it as noise) and does not transliterate", () => {
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${AR_SENTENCE}</title></head>` +
      `<body><nav>روابط</nav><main><h1>${AR_SENTENCE}</h1><p>${AR_WITH_BIDI}</p></main><footer>حقوق</footer></body></html>`;
    const ex = extractFromHtml(html, "https://example.gov.ae/ar", {});
    const out = `${ex.cleanedMarkdown ?? ""}\n${ex.cleanedText ?? ""}`;
    expect(out).toContain("المنافسات"); // core Arabic term survived
    expect(out).toContain("٦٣٣١٠٥"); // Arabic-Indic digits survived (no ASCII transliteration)
    expect(out).not.toMatch(/munafasat|al-?munafas/i); // no romanization/transliteration
  });

  it("CJK survives decode byte-exact (multilingual, non-Arabic)", () => {
    const zh = "網頁擷取"; // "web scraping"
    const { text } = decodeHtmlBuffer(Buffer.from(`<html><body><h1>${zh}</h1></body></html>`, "utf8"), "text/html; charset=utf-8");
    expect(text).toContain(zh);
  });
});
