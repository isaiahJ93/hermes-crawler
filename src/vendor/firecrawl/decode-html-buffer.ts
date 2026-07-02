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
  charsetSource?: "header" | "meta";
  decodeError?: unknown;
} {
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
