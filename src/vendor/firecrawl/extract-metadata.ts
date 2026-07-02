/**
 * ADAPTED FROM Firecrawl @ 183d750
 *   apps/api/src/scraper/scrapeURL/lib/extractMetadata.ts (cheerio fallback)
 * License: AGPL-3.0 (see ./NOTICE, ./LICENSE)
 *
 * Changes: pure-JS (Cheerio) path only; dropped the Rust `_extractMetadata`
 * primary and the `Meta` object (favicon/base resolved from the passed url).
 * Extracts title/description/favicon/lang + OpenGraph + Dublin Core + article
 * tags + any other <meta name|property|itemprop> as custom metadata.
 */
import { load } from "cheerio";

export function extractMetadata(
  html: string,
  url: string,
): Record<string, string | string[] | undefined> {
  const out: Record<string, string | string[] | undefined> = {};
  const customMetadata: Record<string, string | string[]> = {};
  const soup = load(html);

  try {
    out.title = soup("title").first().text().trim() || undefined;
    out.description = soup('meta[name="description"]').attr("content") || undefined;

    const faviconLink =
      soup('link[rel="icon"]').attr("href") ||
      soup('link[rel*="icon"]').first().attr("href") ||
      undefined;
    if (faviconLink) {
      try {
        const baseUrl = new URL(url).origin;
        out.favicon = faviconLink.startsWith("http")
          ? faviconLink
          : `${baseUrl}${faviconLink.startsWith("/") ? "" : "/"}${faviconLink}`;
      } catch {
        out.favicon = faviconLink;
      }
    }

    out.language = soup("html").attr("lang") || undefined;
    out.keywords = soup('meta[name="keywords"]').attr("content") || undefined;
    out.robots = soup('meta[name="robots"]').attr("content") || undefined;
    out.ogTitle = soup('meta[property="og:title"]').attr("content") || undefined;
    out.ogDescription = soup('meta[property="og:description"]').attr("content") || undefined;
    out.ogUrl = soup('meta[property="og:url"]').attr("content") || undefined;
    out.ogImage = soup('meta[property="og:image"]').attr("content") || undefined;
    out.ogAudio = soup('meta[property="og:audio"]').attr("content") || undefined;
    out.ogDeterminer = soup('meta[property="og:determiner"]').attr("content") || undefined;
    out.ogLocale = soup('meta[property="og:locale"]').attr("content") || undefined;
    const localeAlt = soup('meta[property="og:locale:alternate"]')
      .map((_i, el) => soup(el).attr("content"))
      .get();
    out.ogLocaleAlternate = localeAlt.length ? localeAlt : undefined;
    out.ogSiteName = soup('meta[property="og:site_name"]').attr("content") || undefined;
    out.ogVideo = soup('meta[property="og:video"]').attr("content") || undefined;
    out.articleSection = soup('meta[name="article:section"]').attr("content") || undefined;
    out.articleTag = soup('meta[name="article:tag"]').attr("content") || undefined;
    out.publishedTime = soup('meta[property="article:published_time"]').attr("content") || undefined;
    out.modifiedTime = soup('meta[property="article:modified_time"]').attr("content") || undefined;
    out.dcTermsKeywords = soup('meta[name="dcterms.keywords"]').attr("content") || undefined;
    out.dcDescription = soup('meta[name="dc.description"]').attr("content") || undefined;
    out.dcSubject = soup('meta[name="dc.subject"]').attr("content") || undefined;
    out.dcTermsSubject = soup('meta[name="dcterms.subject"]').attr("content") || undefined;
    out.dcTermsAudience = soup('meta[name="dcterms.audience"]').attr("content") || undefined;
    out.dcType = soup('meta[name="dc.type"]').attr("content") || undefined;
    out.dcTermsType = soup('meta[name="dcterms.type"]').attr("content") || undefined;
    out.dcDate = soup('meta[name="dc.date"]').attr("content") || undefined;
    out.dcDateCreated = soup('meta[name="dc.date.created"]').attr("content") || undefined;
    out.dcTermsCreated = soup('meta[name="dcterms.created"]').attr("content") || undefined;

    soup("meta").each((_i, elem) => {
      const name =
        soup(elem).attr("name") ||
        soup(elem).attr("property") ||
        soup(elem).attr("itemprop");
      const content = soup(elem).attr("content");
      if (name && content) {
        if (customMetadata[name] === undefined) {
          customMetadata[name] = content;
        } else if (Array.isArray(customMetadata[name])) {
          (customMetadata[name] as string[]).push(content);
        } else {
          customMetadata[name] = [customMetadata[name] as string, content];
        }
      }
    });
  } catch {
    /* best-effort metadata; never throw */
  }

  return { ...out, ...customMetadata };
}
