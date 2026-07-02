import { load } from "cheerio";
import { htmlCleanup } from "../vendor/firecrawl/html-cleanup";
import { parseMarkdown } from "../vendor/firecrawl/html-to-markdown";
import { extractMetadata } from "../vendor/firecrawl/extract-metadata";
import { extractLinks } from "../vendor/firecrawl/extract-links";
import type { ScrapeOptions } from "../types";

export interface Extraction {
  title?: string;
  canonicalUrl?: string;
  cleanedHtml: string;
  cleanedMarkdown: string;
  cleanedText: string;
  metadata: Record<string, unknown>;
  links: string[];
}

function canonicalFrom(rawHtml: string, url: string): string | undefined {
  try {
    const $ = load(rawHtml);
    const href = $('link[rel="canonical"]').attr("href");
    if (href) return new URL(href, url).href;
  } catch {
    /* ignore */
  }
  return undefined;
}

/**
 * Turn raw page HTML into the cleaned artifacts Hermes ingests. Metadata and
 * links are pulled from the RAW html (htmlCleanup strips <head>/<meta> and, under
 * onlyMainContent, nav links) so provenance and link discovery are not lost.
 */
export function extractFromHtml(
  rawHtml: string,
  url: string,
  opts: ScrapeOptions,
): Extraction {
  const onlyMainContent = opts.onlyMainContent ?? true;
  const cleanedHtml = htmlCleanup(rawHtml, url, {
    onlyMainContent,
    includeTags: opts.includeTags,
    excludeTags: opts.excludeTags,
  });
  const cleanedMarkdown = parseMarkdown(cleanedHtml);

  let cleanedText = "";
  try {
    cleanedText = load(cleanedHtml).text().replace(/\s+/g, " ").trim();
  } catch {
    /* ignore */
  }

  const metadata = extractMetadata(rawHtml, url);
  const links = extractLinks(rawHtml, url);
  const canonicalUrl =
    canonicalFrom(rawHtml, url) ??
    (typeof metadata.ogUrl === "string" ? metadata.ogUrl : undefined);
  const title =
    (typeof metadata.title === "string" && metadata.title) ||
    (typeof metadata.ogTitle === "string" ? metadata.ogTitle : undefined) ||
    undefined;

  return { title, canonicalUrl, cleanedHtml, cleanedMarkdown, cleanedText, metadata, links };
}
