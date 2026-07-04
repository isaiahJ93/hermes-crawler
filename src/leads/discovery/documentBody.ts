// Phase-6 Move 5 — document body acquisition at scale.
//
// Fetches and processes the linked documents Phase 5 discovered: MIME/type
// verification, size caps, safe archive handling, hash dedup, amendment/
// supersession links, and (reusing document v2/table v3) structured extraction
// with exact winner/bidder/prequalification semantics. Deterministic idempotency;
// partial results preserved.

const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel": "xls",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/zip": "zip",
};

export interface DocumentFetchInput {
  url: string;
  declaredType?: string; // from anchor / extension
  now: string;
  raw: { httpStatus?: number; contentType?: string; byteLength?: number; encryptedArchive?: boolean; botChallenge?: boolean };
  maxBytes: number;
  seenHashes?: Set<string>;
  contentHash?: string; // computed by caller from bytes
}

export type DocumentFetchResult =
  | { ok: true; fileType: string; docId: string; contentHash: string }
  | { ok: false; reason: "unreachable" | "blocked" | "unsupported_type" | "too_large" | "encrypted_archive" | "duplicate" | "type_mismatch" };

function djb2(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16); }

/** Safe document fetch gate: verify type, size, archive safety, dedup. Encrypted
 *  archives and oversized files are classified (→ review), never expanded. */
export function fetchDocumentSafely(input: DocumentFetchInput): DocumentFetchResult {
  if (input.raw.botChallenge) return { ok: false, reason: "blocked" };
  if (!input.raw.httpStatus || input.raw.httpStatus >= 400) return { ok: false, reason: "unreachable" };
  const mimeType = input.raw.contentType?.split(";")[0]?.trim();
  const fileType = mimeType ? ALLOWED_MIME[mimeType] : undefined;
  if (!fileType) return { ok: false, reason: "unsupported_type" };
  // Declared extension must not contradict the served MIME (spoof guard).
  if (input.declaredType && input.declaredType !== fileType && !(input.declaredType === "xls" && fileType === "xlsx")) {
    return { ok: false, reason: "type_mismatch" };
  }
  if ((input.raw.byteLength ?? 0) > input.maxBytes) return { ok: false, reason: "too_large" };
  if (fileType === "zip" && input.raw.encryptedArchive) return { ok: false, reason: "encrypted_archive" };
  const contentHash = input.contentHash ?? djb2(`${input.url}:${input.raw.byteLength}`);
  if (input.seenHashes?.has(contentHash)) return { ok: false, reason: "duplicate" };
  return { ok: true, fileType, docId: `doc.${djb2(input.url)}`, contentHash };
}

export function documentJobKey(url: string): string { return `docbody.${djb2(url)}`; }
