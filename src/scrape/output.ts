import { createHash } from "node:crypto";
import type { DiscoveredDocument } from "../types";

const DOCUMENT_EXTENSIONS = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "odt", "ods", "odp", "rtf", "csv",
]);

/** sha256 over the most stable representation available, for change detection. */
export function contentHash(
  primary: string | undefined,
  fallback: string | undefined,
): string | undefined {
  const basis = (primary && primary.length > 0 ? primary : fallback) ?? "";
  if (basis.length === 0) return undefined;
  return "sha256:" + createHash("sha256").update(basis).digest("hex");
}

/** Links that point at downloadable documents (for Hermes to fetch/process). */
export function discoverDocuments(links: string[]): DiscoveredDocument[] {
  const out: DiscoveredDocument[] = [];
  const seen = new Set<string>();
  for (const link of links) {
    let pathname: string;
    try {
      pathname = new URL(link).pathname.toLowerCase();
    } catch {
      continue;
    }
    const dot = pathname.lastIndexOf(".");
    if (dot === -1) continue;
    const ext = pathname.slice(dot + 1);
    if (DOCUMENT_EXTENSIONS.has(ext) && !seen.has(link)) {
      seen.add(link);
      out.push({ url: link, type: ext });
    }
  }
  return out;
}
