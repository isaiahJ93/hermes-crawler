import { describe, it, expect } from "vitest";
import { classifyDocumentBytes, verdictToError } from "../../src/scrape/docSignature";

const buf = (s: string) => Buffer.from(s, "latin1");
const bytes = (arr: number[]) => Buffer.from(arr);

/**
 * WS1/WS2 regression fixtures. These reproduce the exact Phase-2 failures:
 * .pdf/.docx URLs that actually served a 404 HTML page or a challenge shell.
 * The validator must classify them precisely and the orchestrator must NEVER
 * hand them to the parser (proven here at the classification layer).
 */
describe("document signature validation (WS1/WS2)", () => {
  it("accepts a real PDF (%PDF magic, HTTP 200)", () => {
    const pdf = Buffer.concat([buf("%PDF-1.4\n"), bytes(new Array(64).fill(0x20))]);
    expect(classifyDocumentBytes(pdf, "pdf", 200, "application/pdf")).toEqual({ kind: "valid" });
  });

  it("accepts a real DOCX (ZIP PK\\x03\\x04 magic)", () => {
    const docx = Buffer.concat([bytes([0x50, 0x4b, 0x03, 0x04]), bytes(new Array(64).fill(0))]);
    expect(classifyDocumentBytes(docx, "docx", 200, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toEqual({ kind: "valid" });
  });

  it("flags a 404 HTML page served for a .pdf URL as http_error (un.org/nasa case)", () => {
    const html404 = buf("\r\n<!DOCTYPE html><html><head><title>404</title></head><body>Not Found</body></html>");
    const v = classifyDocumentBytes(html404, "pdf", 404, "text/html; charset=utf-8");
    expect(v.kind).toBe("http_error");
    const e = verdictToError(v as never, "pdf");
    expect(e.code).toBe("document_http_error");
    expect(e.challenge).toBe(false);
  });

  it("flags a soft-404 HTML (HTTP 200) for a .docx URL as content_type_mismatch (file-examples case)", () => {
    const softHtml = buf("<!DOCTYPE html><html><body>File not available</body></html>");
    const v = classifyDocumentBytes(softHtml, "docx", 200, "text/html; charset=UTF-8");
    expect(v).toEqual({ kind: "html_masquerade", challenge: false });
    expect(verdictToError(v as never, "docx").code).toBe("content_type_mismatch");
  });

  it("flags a bot-challenge shell served for a .pdf URL as a challenge (never parsed)", () => {
    const challenge = buf("<html><head><title>Just a moment...</title></head><body>cf-chl-bypass challenge-platform</body></html>");
    const v = classifyDocumentBytes(challenge, "pdf", 200, "text/html");
    expect(v).toEqual({ kind: "html_masquerade", challenge: true });
    const e = verdictToError(v as never, "pdf");
    expect(e.code).toBe("document_challenge");
    expect(e.challenge).toBe(true);
  });

  it("flags wrong magic (some other binary) as document_signature_mismatch", () => {
    const png = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const v = classifyDocumentBytes(png, "pdf", 200, "image/png");
    expect(v.kind).toBe("wrong_magic");
    expect(verdictToError(v as never, "pdf").code).toBe("document_signature_mismatch");
  });

  it("flags empty/near-empty bodies", () => {
    expect(classifyDocumentBytes(Buffer.alloc(0), "pdf", 200, undefined).kind).toBe("empty");
    expect(classifyDocumentBytes(Buffer.alloc(3), "pdf", 200, undefined).kind).toBe("empty");
  });

  it("tolerates leading junk before %PDF (pdfjs behaviour)", () => {
    const pdf = Buffer.concat([buf("   \n\n"), buf("%PDF-1.7"), bytes(new Array(32).fill(0x20))]);
    expect(classifyDocumentBytes(pdf, "pdf", 200, "application/pdf").kind).toBe("valid");
  });
});
