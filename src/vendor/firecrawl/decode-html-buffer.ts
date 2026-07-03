/**
 * ADAPTED FROM Firecrawl @ 183d750
 *   apps/api/src/scraper/scrapeURL/engines/fetch/index.ts (decodeHtmlBuffer)
 * License: AGPL-3.0 (see ./NOTICE, ./LICENSE)
 *
 * Unchanged logic: decode a fetched body buffer using the charset from the
 * Content-Type header, falling back to a <meta charset> declaration, then utf8.
 */
import { TextDecoder } from "util";

export function decodeHtmlBuffer(
  buf: Buffer,
  contentType?: string,
): {
  text: string;
  charset?: string;
  charsetSource?: "header" | "meta" | "bom";
  decodeError?: unknown;
} {
  // BOM detection (Phase 4 WS6): a byte-order mark is authoritative over any
  // declared charset. UTF-8/UTF-16 BOMs are stripped by TextDecoder.
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: new TextDecoder("utf-8").decode(buf), charset: "utf-8", charsetSource: "bom" };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    try { return { text: new TextDecoder("utf-16le").decode(buf), charset: "utf-16le", charsetSource: "bom" }; } catch { /* fall through */ }
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    try { return { text: new TextDecoder("utf-16be").decode(buf), charset: "utf-16be", charsetSource: "bom" }; } catch { /* fall through */ }
  }

  const text = buf.toString("utf8");

  const headerCharset = (contentType?.match(
    /charset\s*=\s*["']?([^;"'\s]+)/i,
  ) ?? [])[1]?.trim();

  const metaCharset = (text.match(
    /<meta\b[^>]*charset\s*=\s*["']?([^"'\s\/>]+)/i,
  ) ?? [])[1]?.trim();

  if (headerCharset) {
    try {
      return {
        text: new TextDecoder(headerCharset).decode(buf),
        charset: headerCharset,
        charsetSource: "header",
      };
    } catch (headerDecodeError) {
      if (metaCharset && metaCharset.toLowerCase() !== headerCharset.toLowerCase()) {
        try {
          return {
            text: new TextDecoder(metaCharset).decode(buf),
            charset: metaCharset,
            charsetSource: "meta",
          };
        } catch {
          /* fall through */
        }
      }
      return { text, charset: headerCharset, charsetSource: "header", decodeError: headerDecodeError };
    }
  }

  if (metaCharset) {
    try {
      return {
        text: new TextDecoder(metaCharset).decode(buf),
        charset: metaCharset,
        charsetSource: "meta",
      };
    } catch (decodeError) {
      return { text, charset: metaCharset, charsetSource: "meta", decodeError };
    }
  }

  return { text };
}
