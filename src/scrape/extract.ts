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
  /** Which ensemble candidate won (WS2). "main" = the default main-content path. */
  extractor?: string;
}

/** Below this many chars of main-content text, run the extraction ensemble (WS2). */
const ENSEMBLE_TRIGGER = 200;

const BOILERPLATE = /\b(cookie|consent|accept all|subscribe|newsletter|sign in|log in|menu|navigation|skip to)\b/gi;

function textOf(html: string): string {
  try {
    return load(html).text().replace(/\s+/g, " ").trim();
  } catch {
    return "";
  }
}

interface Candidate { name: string; markdown: string; text: string; score: number; }

/** Deterministic quality score: content reward (capped) + structure − boilerplate. */
function scoreCandidate(markdown: string, text: string): number {
  const chars = Math.min(text.length, 20000);
  const headings = (markdown.match(/^#{1,6}\s/gm) ?? []).length;
  const listItems = (markdown.match(/^\s*(?:[-*]|\d+\.)\s/gm) ?? []).length;
  const rows = (markdown.match(/^\s*\|.*\|\s*$/gm) ?? []).length;
  const boiler = (text.match(BOILERPLATE) ?? []).length;
  const ratio = text.length / Math.max(1, markdown.length); // visible-text / markup density
  return chars + headings * 40 + listItems * 8 + rows * 20 - boiler * 60 + (ratio < 0.25 ? -200 : 0);
}

/**
 * Content ensemble (WS2). The default main-content extraction is used unchanged
 * when it is already sufficient — so working pages never regress. Only when main
 * content is thin do we try richer candidates (full body, largest-density block,
 * shadow-DOM deep text) and pick the best by deterministic quality signals.
 */
function ensembleContent(rawHtml: string, url: string, opts: ScrapeOptions, mainHtml: string, deepText?: string): { markdown: string; text: string; extractor: string } {
  const mainMd = parseMarkdown(mainHtml);
  const mainText = textOf(mainHtml);
  if (mainText.length >= ENSEMBLE_TRIGGER) return { markdown: mainMd, text: mainText, extractor: "main" };

  const mainCand: Candidate = { name: "main", markdown: mainMd, text: mainText, score: scoreCandidate(mainMd, mainText) };
  const alts: Candidate[] = [];
  try {
    const fullHtml = htmlCleanup(rawHtml, url, { onlyMainContent: false, includeTags: opts.includeTags, excludeTags: opts.excludeTags });
    const md = parseMarkdown(fullHtml);
    const t = textOf(fullHtml);
    alts.push({ name: "full_body", markdown: md, text: t, score: scoreCandidate(md, t) });
  } catch { /* ignore */ }
  try {
    const dense = densestBlock(rawHtml);
    if (dense) {
      const md = parseMarkdown(dense);
      const t = textOf(dense);
      alts.push({ name: "density", markdown: md, text: t, score: scoreCandidate(md, t) });
    }
  } catch { /* ignore */ }
  if (deepText && deepText.trim().length > mainText.length) {
    const dt = deepText.trim();
    alts.push({ name: "shadow_deeptext", markdown: dt, text: dt, score: scoreCandidate(dt, dt) });
  }

  // An alternative overrides main ONLY when it is genuinely richer: it must score
  // higher AND either cross the meaningful threshold that main misses, or hold
  // ≥1.5× main's text. This recovers over-stripped SPAs (material.angular) without
  // letting a marginally-longer, boilerplate-heavier candidate displace a clean
  // short page (which stays as main).
  const bestAlt = alts.reduce<Candidate | undefined>((b, c) => (!b || c.score > b.score ? c : b), undefined);
  const override =
    bestAlt &&
    bestAlt.score > mainCand.score &&
    ((bestAlt.text.length >= ENSEMBLE_TRIGGER && mainText.length < ENSEMBLE_TRIGGER) || bestAlt.text.length >= mainText.length * 1.5);
  const winner = override ? bestAlt! : mainCand;
  return { markdown: winner.markdown, text: winner.text, extractor: winner.name };
}

/** Find the element whose subtree has the most text after removing chrome. */
function densestBlock(rawHtml: string): string | undefined {
  try {
    const $ = load(rawHtml);
    $("script, style, noscript, template, nav, header, footer, aside, form").remove();
    let best: { html: string; len: number } | undefined;
    $("main, article, [role=main], .content, #content, .main, section, div").each((_, el) => {
      const $el = $(el);
      const t = $el.text().replace(/\s+/g, " ").trim();
      // Prefer blocks with real prose density and not deeply nested link-lists.
      const links = $el.find("a").length;
      if (t.length > 200 && t.length / Math.max(1, links) > 40) {
        if (!best || t.length > best.len) best = { html: $.html($el), len: t.length };
      }
    });
    return best?.html;
  } catch {
    return undefined;
  }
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
  deepText?: string,
): Extraction {
  const onlyMainContent = opts.onlyMainContent ?? true;
  const cleanedHtml = htmlCleanup(rawHtml, url, {
    onlyMainContent,
    includeTags: opts.includeTags,
    excludeTags: opts.excludeTags,
  });

  // Content ensemble (WS2): main-content path is used unchanged when sufficient;
  // otherwise richer candidates are scored and the best wins.
  const { markdown: cleanedMarkdown, text: cleanedText, extractor } = ensembleContent(rawHtml, url, opts, cleanedHtml, deepText);

  const metadata = extractMetadata(rawHtml, url);
  const links = extractLinks(rawHtml, url);
  const canonicalUrl =
    canonicalFrom(rawHtml, url) ??
    (typeof metadata.ogUrl === "string" ? metadata.ogUrl : undefined);
  const title =
    (typeof metadata.title === "string" && metadata.title) ||
    (typeof metadata.ogTitle === "string" ? metadata.ogTitle : undefined) ||
    undefined;

  return { title, canonicalUrl, cleanedHtml, cleanedMarkdown, cleanedText, metadata, links, extractor };
}
