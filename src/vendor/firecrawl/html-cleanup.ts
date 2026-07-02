/**
 * ADAPTED FROM Firecrawl @ 183d750
 *   apps/api/src/scraper/scrapeURL/lib/removeUnwantedElements.ts (cheerio fallback)
 * License: AGPL-3.0 (see ./NOTICE, ./LICENSE)
 *
 * Changes: this is the pure-JS (Cheerio) path only. Dropped the Rust
 * `transformHtml` primary path and the `__experimental_omce` signature lookup
 * (the sole GCS/index read in the original — see docs/GCS_INDEPENDENCE.md).
 * Behaviour preserved: strip script/style/nav/footer/ads/boilerplate, honour
 * includeTags/excludeTags/onlyMainContent, resolve srcset to the largest image,
 * and absolutise img/a URLs.
 */
import { load } from "cheerio";

export interface HtmlCleanupOptions {
  onlyMainContent?: boolean;
  includeTags?: string[];
  excludeTags?: string[];
}

const excludeNonMainTags = [
  "header", "footer", "nav", "aside", ".header", ".top", ".navbar", "#header",
  ".footer", ".bottom", "#footer", ".sidebar", ".side", ".aside", "#sidebar",
  ".modal", ".popup", "#modal", ".overlay", ".ad", ".ads", ".advert", "#ad",
  ".lang-selector", ".language", "#language-selector", ".social", ".social-media",
  ".social-links", "#social", ".menu", ".navigation", "#nav", ".breadcrumbs",
  "#breadcrumbs", ".share", "#share", ".widget", "#widget", ".cookie", "#cookie",
];

const forceIncludeMainTags = [
  "#main", ".swoogo-cols", ".swoogo-text", ".swoogo-table-div", ".swoogo-space",
  ".swoogo-alert", ".swoogo-sponsors", ".swoogo-title", ".swoogo-tabs",
  ".swoogo-logo", ".swoogo-image", ".swoogo-button", ".swoogo-agenda",
];

export function htmlCleanup(
  html: string,
  url: string,
  opts: HtmlCleanupOptions,
): string {
  let soup = load(html);

  const includeTags = (opts.includeTags ?? []).filter(x => x.trim().length !== 0);
  if (includeTags.length > 0) {
    const newRoot = load("<div></div>")("div");
    includeTags.forEach(tag => {
      soup(tag).each((_, element) => {
        newRoot.append(soup(element).clone());
      });
    });
    soup = load(newRoot.html() ?? "");
  }

  soup("script, style, noscript, meta, head").remove();

  const excludeTags = (opts.excludeTags ?? []).filter(x => x.trim().length !== 0);
  if (excludeTags.length > 0) {
    excludeTags.forEach(tag => {
      let elementsToRemove: ReturnType<typeof soup>;
      if (tag.startsWith("*") && tag.endsWith("*")) {
        let classMatch = false;
        const regexPattern = new RegExp(tag.slice(1, -1), "i");
        elementsToRemove = soup("*").filter((_i, element) => {
          if (element.type === "tag") {
            const attributes = element.attribs;
            const tagNameMatches = regexPattern.test(element.name);
            const attributesMatch = Object.keys(attributes).some(attr =>
              regexPattern.test(`${attr}="${attributes[attr]}"`),
            );
            if (tag.startsWith("*.")) {
              classMatch = Object.keys(attributes).some(attr =>
                regexPattern.test(`class="${attributes[attr]}"`),
              );
            }
            return tagNameMatches || attributesMatch || classMatch;
          }
          return false;
        });
      } else {
        elementsToRemove = soup(tag);
      }
      elementsToRemove.remove();
    });
  }

  if (opts.onlyMainContent) {
    excludeNonMainTags.forEach(tag => {
      const elementsToRemove = soup(tag).filter(
        forceIncludeMainTags.map(x => ":not(:has(" + x + "))").join(""),
      );
      elementsToRemove.remove();
    });
  }

  // always keep the biggest image referenced by srcset
  soup("img[srcset]").each((_, el) => {
    const srcset = el.attribs.srcset;
    if (!srcset) return;
    const sizes = srcset.split(",").map(x => {
      const tok = x.trim().split(" ");
      return {
        url: tok[0] ?? "",
        size: parseInt((tok[1] ?? "1x").slice(0, -1), 10),
        isX: (tok[1] ?? "").endsWith("x"),
      };
    });
    if (sizes.every(x => x.isX) && el.attribs.src) {
      sizes.push({ url: el.attribs.src, size: 1, isX: true });
    }
    sizes.sort((a, b) => b.size - a.size);
    if (sizes[0]?.url) el.attribs.src = sizes[0].url;
  });

  // absolutise links
  soup("img[src]").each((_, el) => {
    const src = el.attribs.src;
    if (!src) return;
    try {
      el.attribs.src = new URL(src, url).href;
    } catch {
      /* ignore */
    }
  });
  soup("a[href]").each((_, el) => {
    const href = el.attribs.href;
    if (!href) return;
    try {
      el.attribs.href = new URL(href, url).href;
    } catch {
      /* ignore */
    }
  });

  return soup.html() ?? "";
}
