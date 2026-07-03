import mammoth from "mammoth";
import { load } from "cheerio";
import { parseMarkdown } from "../../vendor/firecrawl/html-to-markdown";
import type { DocumentStatus } from "../../types";

/**
 * DOCX extraction via mammoth (pure JS, BSD-2). mammoth converts .docx → semantic
 * HTML, which we run through the same cleanup→markdown path as web pages. Uses the
 * shared document status taxonomy. Only Office Open XML (.docx) is supported here;
 * legacy .doc / .xls / .ppt / .odt remain `unsupported` (no JS path).
 */
export interface DocxExtraction {
  status: DocumentStatus;
  markdown?: string;
  text?: string;
  links?: string[]; // hyperlinks preserved by mammoth (structure)
  note?: string;
}

export async function extractDocx(bytes: Buffer): Promise<DocxExtraction> {
  let html: string;
  try {
    const result = await mammoth.convertToHtml({ buffer: bytes });
    html = result.value ?? "";
  } catch (error) {
    return {
      status: "failed",
      note: `mammoth error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  const markdown = parseMarkdown(html);
  let text = "";
  const links: string[] = [];
  try {
    const $ = load(html);
    text = $.text().replace(/\s+/g, " ").trim();
    $("a[href]").each((_, a) => {
      const href = $(a).attr("href");
      if (href && /^https?:\/\//i.test(href)) links.push(href);
    });
  } catch {
    /* ignore */
  }

  if (text.length === 0 && markdown.trim().length === 0) {
    return { status: "failed", note: "DOCX produced no extractable text (empty or unsupported content)." };
  }
  return { status: "text_extracted", markdown, text, links: [...new Set(links)].slice(0, 500) };
}
