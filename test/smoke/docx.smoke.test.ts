import { describe, it, expect } from "vitest";
import { scrapeUrl } from "../../src/scrape/scrapeUrl";
import { logger } from "../../src/logger";

/** DOCX extraction via mammoth, end-to-end through scrapeUrl (network, no render). */
const quiet = logger.child({ smoke: "docx" });
const DOCX_URL = "https://calibre-ebook.com/downloads/demos/demo.docx";

describe("DOCX via mammoth", () => {
  it("extracts text and classifies text_extracted", async () => {
    const r = await scrapeUrl(DOCX_URL, {}, quiet);
    expect(r.extractionMethod).toBe("docx");
    expect(r.documentStatus).toBe("text_extracted");
    expect(r.status).toBe("success");
    expect((r.cleanedText ?? "").length).toBeGreaterThan(500);
    expect(r.contentHash?.startsWith("sha256:")).toBe(true);
    expect(r.rawHtmlPath).toBeTruthy();
  });
});
