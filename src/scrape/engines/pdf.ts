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
  links?: string[]; // real hyperlink annotations (structure)
  note?: string;
}

interface PdfLine { str: string; h: number; y: number; }

/**
 * Conservative structure pass (Phase 4 Track 1): group text items into lines,
 * infer heading levels ONLY from clearly-larger font height (never hallucinated),
 * drop headers/footers that repeat on most pages, and preserve page boundaries.
 */
function structurePdf(pageLines: PdfLine[][]): string {
  const nPages = pageLines.length;
  // Repeated header/footer detection: normalized lines appearing on ≥60% of pages.
  const freq = new Map<string, number>();
  for (const lines of pageLines) {
    const seen = new Set<string>();
    for (const l of lines) {
      const k = l.str.trim().toLowerCase().replace(/\d+/g, "#");
      if (k.length >= 3 && !seen.has(k)) { seen.add(k); freq.set(k, (freq.get(k) ?? 0) + 1); }
    }
  }
  const boiler = new Set([...freq].filter(([, c]) => nPages >= 3 && c >= Math.ceil(nPages * 0.6)).map(([k]) => k));

  const allH = pageLines.flat().map(l => l.h).filter(h => h > 0).sort((a, b) => a - b);
  const median = allH.length ? allH[Math.floor(allH.length / 2)]! : 0;

  const out: string[] = [];
  pageLines.forEach((lines, pi) => {
    if (nPages > 1) out.push(`\n<!-- page ${pi + 1} -->`);
    for (const l of lines) {
      const s = l.str.trim();
      if (!s) continue;
      if (boiler.has(s.toLowerCase().replace(/\d+/g, "#"))) continue; // drop repeated header/footer
      // Heading only when the font is clearly larger AND the line is short (a title,
      // not a large-font paragraph). Two conservative levels; never for long lines.
      if (median > 0 && s.length <= 90) {
        if (l.h >= median * 1.6) { out.push(`## ${s}`); continue; }
        if (l.h >= median * 1.3) { out.push(`### ${s}`); continue; }
      }
      out.push(s);
    }
  });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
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
    const pageLines: PdfLine[][] = [];
    const links = new Set<string>();
    for (let i = 1; i <= numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      parts.push(tc.items.map((it: unknown) => (it as { str?: string }).str ?? "").join(" "));
      // Group text items into lines by Y position, tracking font height for headings.
      const byY = new Map<number, { str: string[]; h: number }>();
      for (const it of tc.items as Array<{ str?: string; height?: number; transform?: number[] }>) {
        const s = it.str ?? "";
        if (!s.trim()) continue;
        const y = Math.round((it.transform?.[5] ?? 0) / 2) * 2;
        const h = it.height ?? 0;
        const e = byY.get(y) ?? { str: [], h: 0 };
        e.str.push(s);
        e.h = Math.max(e.h, h);
        byY.set(y, e);
      }
      const lines = [...byY.entries()].sort((a, b) => b[0] - a[0]).map(([y, v]) => ({ str: v.str.join(" ").replace(/\s+/g, " "), h: v.h, y }));
      pageLines.push(lines);
      // Real hyperlink annotations (structure).
      try {
        const anns = (await page.getAnnotations()) as Array<{ subtype?: string; url?: string }>;
        for (const a of anns) if ((a.subtype === "Link" || a.url) && a.url && /^https?:\/\//i.test(a.url)) links.add(a.url);
      } catch { /* annotations best-effort */ }
      page.cleanup();
    }
    const text = parts.join("\n").replace(/[ \t]+\n/g, "\n").trim();
    let structured = text;
    try {
      structured = structurePdf(pageLines) || text;
    } catch { /* fall back to plain text */ }
    const linkList = [...links].slice(0, 500);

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

    return { status: "text_extracted", markdown: structured, text, numPages, title, links: linkList };
  } catch (error) {
    return {
      status: "failed",
      note: `pdfjs extract error: ${error instanceof Error ? error.message : String(error)}`,
    };
  } finally {
    await doc.destroy().catch(() => {});
  }
}
