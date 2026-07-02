/**
 * ADAPTED FROM Firecrawl @ 183d750
 *   apps/api/src/lib/html-to-markdown.ts (Turndown fallback path)
 * License: AGPL-3.0 (see ./NOTICE, ./LICENSE)
 *
 * Changes: this is the pure-JS (Turndown + GFM) path only. Dropped the Go
 * HTTP microservice, the koffi/Go shared-lib path, Sentry, and the Rust
 * `postProcessMarkdown` — the latter is replaced with the two JS post-process
 * helpers that already existed in the upstream file (processMultiLineLinks,
 * removeSkipToContentLinks).
 */
import TurndownService from "turndown";
import turndownPluginGfm from "joplin-turndown-plugin-gfm";

function buildTurndown(): TurndownService {
  const turndownService = new TurndownService({ headingStyle: "atx" });
  turndownService.addRule("inlineLink", {
    filter: (node, options) =>
      options.linkStyle === "inlined" &&
      node.nodeName === "A" &&
      !!node.getAttribute("href"),
    replacement: (content, node) => {
      const el = node as unknown as {
        getAttribute(name: string): string | null;
        title?: string;
      };
      const href = (el.getAttribute("href") ?? "").trim();
      const title = el.title ? ' "' + el.title + '"' : "";
      return "[" + content.trim() + "](" + href + title + ")\n";
    },
  });
  const gfm = (turndownPluginGfm as any).gfm;
  turndownService.use(gfm);
  return turndownService;
}

function processMultiLineLinks(markdownContent: string): string {
  let newMarkdownContent = "";
  let linkOpenCount = 0;
  for (let i = 0; i < markdownContent.length; i++) {
    const char = markdownContent[i];
    if (char === "[") linkOpenCount++;
    else if (char === "]") linkOpenCount = Math.max(0, linkOpenCount - 1);
    const insideLinkContent = linkOpenCount > 0;
    if (insideLinkContent && char === "\n") newMarkdownContent += "\\" + "\n";
    else newMarkdownContent += char;
  }
  return newMarkdownContent;
}

function removeSkipToContentLinks(markdownContent: string): string {
  return markdownContent.replace(/\[Skip to Content\]\(#[^\)]*\)/gi, "");
}

/** JS substitute for the Rust postProcessMarkdown. */
function postProcessMarkdown(md: string): string {
  return removeSkipToContentLinks(processMultiLineLinks(md)).trim();
}

export function parseMarkdown(html: string | null | undefined): string {
  if (!html) return "";
  try {
    const md = buildTurndown().turndown(html);
    return postProcessMarkdown(md);
  } catch {
    return "";
  }
}
