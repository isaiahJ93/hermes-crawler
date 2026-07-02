/**
 * Document signature validation — run BEFORE the PDF/DOCX parser.
 *
 * A URL ending in `.pdf`/`.docx` (or a matching content-type) is only a promise,
 * not a guarantee. In the wild those URLs frequently return:
 *   - an HTTP 4xx/5xx error page (dead/moved link) with a text/html body,
 *   - a soft-404 HTML page served with HTTP 200,
 *   - a bot-challenge / login interstitial,
 *   - some other binary that is not the claimed format.
 * Feeding any of those to the document parser produces a confusing
 * `pdf_extraction_failed` / `docx_extraction_failed` that masks the real cause,
 * and risks surfacing HTML/challenge text as if it were document content.
 *
 * This validator inspects the actual bytes + HTTP status and returns a precise
 * verdict so the orchestrator can classify honestly and NEVER hand a non-document
 * to the parser. Magic numbers:
 *   PDF  → "%PDF"           (25 50 44 46), tolerated within the first 1KB
 *   DOCX → ZIP local header (50 4B 03 04 / 05 06 / 07 08) — OOXML is a zip
 */
import { looksLikeBotChallenge } from "./challenge";

export type DocKind = "pdf" | "docx";

export type DocSignatureVerdict =
  | { kind: "valid" }
  | { kind: "http_error"; status: number } // 4xx/5xx — dead/error URL
  | { kind: "html_masquerade"; challenge: boolean } // body is HTML, not the document
  | { kind: "empty" } // zero / near-zero bytes
  | { kind: "wrong_magic"; got: string }; // some other binary, not the claimed format

const PDF_MAGIC = Buffer.from("%PDF");
const ZIP_MAGICS = [Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from([0x50, 0x4b, 0x05, 0x06]), Buffer.from([0x50, 0x4b, 0x07, 0x08])];

/** First ~512 decoded chars, lowercased — enough to spot an HTML/challenge shell. */
function headText(bytes: Buffer): string {
  return bytes.subarray(0, 2048).toString("latin1").toLowerCase();
}

function looksLikeHtml(head: string): boolean {
  const t = head.replace(/^[\s﻿]+/, ""); // tolerate leading whitespace/BOM
  return t.startsWith("<!doctype") || t.startsWith("<html") || t.startsWith("<?xml") || /<html[\s>]|<head[\s>]|<body[\s>]/.test(head);
}

/** Scan the first `window` bytes for the PDF magic (pdfjs tolerates leading junk). */
function hasPdfMagic(bytes: Buffer, window = 1024): boolean {
  return bytes.subarray(0, window).indexOf(PDF_MAGIC) !== -1;
}

function hasZipMagic(bytes: Buffer): boolean {
  return ZIP_MAGICS.some(m => bytes.subarray(0, 4).equals(m));
}

/**
 * Classify the fetched bytes against the claimed document kind. HTTP status is
 * authoritative for dead/error URLs; otherwise magic bytes decide, with an
 * explicit HTML/challenge masquerade branch so nothing non-document is parsed.
 */
export function classifyDocumentBytes(bytes: Buffer, claimed: DocKind, statusCode: number | undefined, _contentType: string | undefined): DocSignatureVerdict {
  if (!bytes || bytes.length < 8) return { kind: "empty" };
  // A 4xx/5xx on a document URL is a dead/error link regardless of body shape.
  if (statusCode !== undefined && statusCode >= 400) return { kind: "http_error", status: statusCode };

  const head = headText(bytes);
  if (looksLikeHtml(head)) {
    return { kind: "html_masquerade", challenge: looksLikeBotChallenge(head) };
  }

  if (claimed === "pdf") {
    if (hasPdfMagic(bytes)) return { kind: "valid" };
    return { kind: "wrong_magic", got: bytes.subarray(0, 8).toString("hex") };
  }
  // docx
  if (hasZipMagic(bytes)) return { kind: "valid" };
  return { kind: "wrong_magic", got: bytes.subarray(0, 8).toString("hex") };
}

/** Human-readable reason + stable error code for a non-valid verdict. */
export function verdictToError(v: Exclude<DocSignatureVerdict, { kind: "valid" }>, claimed: DocKind): { code: string; message: string; challenge: boolean } {
  switch (v.kind) {
    case "http_error":
      return { code: "document_http_error", message: `${claimed.toUpperCase()} URL returned HTTP ${v.status} (dead/moved link); not a document.`, challenge: false };
    case "html_masquerade":
      return v.challenge
        ? { code: "document_challenge", message: `${claimed.toUpperCase()} URL served a bot-challenge/interstitial HTML page, not a document.`, challenge: true }
        : { code: "content_type_mismatch", message: `${claimed.toUpperCase()} URL served an HTML page (likely soft-404/redirect), not a ${claimed}.`, challenge: false };
    case "empty":
      return { code: "empty_document", message: `${claimed.toUpperCase()} URL returned an empty/near-empty body.`, challenge: false };
    case "wrong_magic":
      return { code: "document_signature_mismatch", message: `${claimed.toUpperCase()} URL body does not start with the expected magic bytes (got ${v.got}).`, challenge: false };
  }
}
