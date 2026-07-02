/**
 * ADAPTED FROM Firecrawl @ 183d750
 *   apps/api/src/scraper/scrapeURL/lib/extractLinks.ts (cheerio fallback)
 * License: AGPL-3.0 (see ./NOTICE, ./LICENSE)
 *
 * Changes: pure-JS (Cheerio) path only; dropped the Rust primary + Firecrawl
 * logger. Resolves <base href> and relative URLs, drops fragments, dedupes.
 */
import { load } from "cheerio";

function resolveUrlWithBaseHref(
  href: string,
  baseUrl: string,
  baseHref: string,
): string {
  let resolutionBase = baseUrl;
  if (baseHref) {
    try {
      new URL(baseHref);
      resolutionBase = baseHref;
    } catch {
      try {
        resolutionBase = new URL(baseHref, baseUrl).href;
      } catch {
        resolutionBase = baseUrl;
      }
    }
  }
  try {
    if (href.startsWith("http://") || href.startsWith("https://")) return href;
    if (href.startsWith("mailto:")) return href;
    if (href.startsWith("#")) return "";
    return new URL(href, resolutionBase).href;
  } catch {
    return "";
  }
}

export function extractLinks(html: string, baseUrl: string): string[] {
  const $ = load(html);
  const baseHref = $("base[href]").first().attr("href") || "";
  const links: string[] = [];

  $("a").each((_, element) => {
    let href = $(element).attr("href");
    if (href) {
      href = href.trim();
      const resolved = resolveUrlWithBaseHref(href, baseUrl, baseHref);
      if (resolved) links.push(resolved);
    }
  });

  return [...new Set(links)];
}
