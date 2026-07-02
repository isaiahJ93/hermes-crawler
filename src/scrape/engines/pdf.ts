import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { DocumentStatus } from "../../types";

/**
 * Phase-1 PDF text extraction via pdfjs-dist (maintained pdf.js, Apache-2.0).
 *
 * NOTE: Firecrawl's JS fallback uses `pdf-parse`, which bundles a 2016-era pdf.js
 * that is non-deterministic under Node 26 (intermittent "Illegal character"
 * throws on valid PDFs). We substitute the maintained `pdfjs-dist` legacy build —
 * same underlying tech, deterministic. OCR is DEFERRED, so scanned / image-only
 * PDFs are classified `scanned_ocr_required`, never faked as success.
 */
export interface PdfExtraction {
  status: DocumentStatus;
  markdown?: string;
  text?: string;
  numPages?: number;
  title?: string;
  note?: string;
}

/** Chars of extracted text below this per-page ratio ⇒ treat as scanned/needs OCR. */
const MIN_CHARS_PER_PAGE = 20;

export async function extractPdf(bytes: Buffer): Promise<PdfExtraction> {
  // pdfjs transfers (detaches) the input buffer to its worker — hand it a copy
  // so the caller's `bytes` stay intact for persistence.
  const data = new Uint8Array(bytes);

  let doc;
  try {
    doc = await getDocument({
      data,
      isEvalSupported: false,
      useSystemFonts: true,
      verbosity: 0,
    }).promise;
  } catch (error) {
    const name = (error as { name?: string })?.name ?? "";
    const msg = error instanceof Error ? error.message : String(error);
    // Password-protected / encrypted PDFs cannot be read without a key — this is
    // NOT a parser failure; classify for manual review, never fake success.
    if (name === "PasswordException" || /password/i.test(msg)) {
      return { status: "manual_review", note: "PDF is encrypted/password-protected; extraction requires a key (not attempted)." };
    }
    // Justified fallback: retry once in pdfjs recovery mode (tolerates minor
    // structural corruption) before giving up. We deliberately do NOT add a
    // second parser — pdf-parse's bundled pdf.js is non-deterministic on Node 26
    // (documented); pdfjs-dist recovery IS the fallback of record.
    try {
      doc = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: true, stopAtErrors: false, verbosity: 0 }).promise;
    } catch (retryError) {
      return { status: "failed", note: `pdfjs load error: ${msg}${retryError instanceof Error ? ` (recovery retry: ${retryError.message})` : ""}` };
    }
  }

  try {
    const numPages = doc.numPages;
    const parts: string[] = [];
    for (let i = 1; i <= numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      parts.push(tc.items.map((it: unknown) => (it as { str?: string }).str ?? "").join(" "));
      page.cleanup();
    }
    const text = parts.join("\n").replace(/[ \t]+\n/g, "\n").trim();

    let title: string | undefined;
    try {
      const meta = await doc.getMetadata();
      const info = meta?.info as { Title?: string } | undefined;
      if (info?.Title) title = info.Title;
    } catch {
      /* metadata is best-effort */
    }

    if (text.length === 0) {
      return {
        status: "scanned_ocr_required",
        numPages,
        title,
        note: "No embedded text; likely scanned/image-based. OCR deferred (Phase 2).",
      };
    }
    if (numPages > 0 && text.length / numPages < MIN_CHARS_PER_PAGE) {
      return {
        status: "scanned_ocr_required",
        numPages,
        title,
        text,
        note: `Only ${text.length} chars across ${numPages} pages; likely scanned. OCR deferred.`,
      };
    }

    return { status: "text_extracted", markdown: text, text, numPages, title };
  } catch (error) {
    return {
      status: "failed",
      note: `pdfjs extract error: ${error instanceof Error ? error.message : String(error)}`,
    };
  } finally {
    await doc.destroy().catch(() => {});
  }
}
