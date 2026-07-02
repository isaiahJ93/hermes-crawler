/**
 * Comparison metrics — applied IDENTICALLY to both arms (Hermes and cloud
 * Firecrawl). Everything is derived from each arm's MARKDOWN so neither arm is
 * scored on a field the other doesn't produce. The quality score is an explicit,
 * documented heuristic (a comparability signal, not ground truth).
 */
export interface ExtractionSample {
  arm: "hermes" | "firecrawl";
  url: string;
  ok: boolean; // the request itself completed (not an error/throw)
  status?: string;
  httpStatus?: number;
  markdown: string;
  rendered?: boolean;
  method?: string;
  creditsUsed?: number; // firecrawl only
  ms?: number;
  error?: string;
  // Cost/escalation signals — OUR arm only (Firecrawl is a managed black box; its
  // cost signal is creditsUsed). browserRequired/proxyRequired feed escalation-rate.
  bytesTransferred?: number;
  retries?: number;
  browserRequired?: boolean;
  proxyRequired?: boolean;
  proxyMode?: string;
}

/**
 * Rough downstream-LLM token estimate from markdown (~4 chars/token). This is the
 * Hermes reasoning cost per page — the other half of the economic picture.
 */
export function tokenEstimate(markdown: string): number {
  return Math.ceil(stripMarkdown(markdown).length / 4);
}

/** Below this many chars of markdown-derived text, content is "thin" (unusable). */
export const MIN_USABLE_TEXT = 200;

/** Rough markdown → plain text (identical for both arms). */
export function stripMarkdown(md: string): string {
  return (md || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function usableContent(s: ExtractionSample): { usable: boolean; reason?: string } {
  if (!s.ok) return { usable: false, reason: s.error ?? "request_failed" };
  if (s.httpStatus === 403 || s.httpStatus === 429) return { usable: false, reason: `blocked_${s.httpStatus}` };
  const text = stripMarkdown(s.markdown);
  if (text.length < MIN_USABLE_TEXT) return { usable: false, reason: `thin_${text.length}` };
  return { usable: true };
}

export interface QualitySignal {
  chars: number;
  headings: number;
  links: number;
  listItems: number;
  tables: number;
  tableRows: number;
  score: number;
}

function countTables(md: string): { tables: number; rows: number } {
  const lines = (md || "").split("\n");
  let tables = 0;
  let rows = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const isRow = /^\s*\|.*\|\s*$/.test(line);
    const isSep = /^\s*\|?[\s:|-]*[-:]{3,}[\s:|-]*\|?\s*$/.test(line) && line.includes("|");
    if (isRow && !isSep) rows++;
    if (isSep) tables++;
  }
  return { tables, rows: Math.max(0, rows - tables) }; // exclude header rows ≈ separators
}

export function qualitySignal(s: ExtractionSample): QualitySignal {
  const md = s.markdown || "";
  const chars = stripMarkdown(md).length;
  const headings = (md.match(/^#{1,6}\s/gm) ?? []).length;
  const links = (md.match(/\]\([^)]+\)/g) ?? []).length;
  const listItems = (md.match(/^\s*(?:[-*]|\d+\.)\s/gm) ?? []).length;
  const { tables, rows } = countTables(md);
  // Documented heuristic weights (comparability signal only):
  const score = chars + headings * 50 + links * 5 + listItems * 10 + rows * 30;
  return { chars, headings, links, listItems, tables, tableRows: rows, score };
}

export function tableFidelity(s: ExtractionSample): { tables: number; rows: number } {
  return countTables(s.markdown || "");
}
