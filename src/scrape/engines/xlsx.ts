/**
 * XLSX extraction (Phase 4 WS3) via SheetJS. Emits a markdown/table view plus
 * structured sheets and parser diagnostics. Encrypted/malformed workbooks are
 * classified with a typed error, never faked as success. OCR is not relevant.
 */
import * as XLSX from "xlsx";
import type { DocumentStatus } from "../../types";

export interface XlsxSheet {
  name: string;
  ref?: string; // used range, e.g. "A1:D20"
  rows: number;
  cols: number;
}

export interface XlsxExtraction {
  status: DocumentStatus;
  markdown?: string;
  text?: string;
  sheets?: XlsxSheet[];
  links?: string[]; // cell hyperlinks (structure)
  metadata?: Record<string, unknown>;
  note?: string;
}

const MAX_ROWS_PER_SHEET = 2000;

export function extractXlsx(bytes: Buffer): XlsxExtraction {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, { type: "buffer", cellHTML: false, cellFormula: false, cellDates: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/password|encrypt/i.test(msg)) return { status: "manual_review", note: "Workbook is encrypted/password-protected; extraction requires a key (not attempted)." };
    return { status: "failed", note: `xlsx parse error: ${msg}` };
  }

  const names = wb.SheetNames ?? [];
  if (names.length === 0) return { status: "failed", note: "workbook has no sheets" };

  const sheets: XlsxSheet[] = [];
  const mdParts: string[] = [];
  const textParts: string[] = [];
  const links = new Set<string>();
  let anyCells = false;
  // Workbook properties (title/author/subject) — document metadata (structure).
  const props = (wb.Props ?? {}) as { Title?: string; Author?: string; Subject?: string };
  if (props.Title) mdParts.push(`# ${props.Title}`);

  for (const name of names) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    // Cell hyperlinks (real links, structure).
    for (const [addr, cell] of Object.entries(ws)) {
      if (addr.startsWith("!")) continue;
      const target = (cell as { l?: { Target?: string } }).l?.Target;
      if (target && /^https?:\/\//i.test(target)) links.add(target);
    }
    const ref = ws["!ref"];
    const range = ref ? XLSX.utils.decode_range(ref) : undefined;
    const nRows = range ? range.e.r - range.s.r + 1 : 0;
    const nCols = range ? range.e.c - range.s.c + 1 : 0;
    sheets.push({ name, ref, rows: nRows, cols: nCols });

    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false, defval: "" });
    if (aoa.length === 0) { mdParts.push(`## ${name}\n\n_(empty sheet)_`); continue; }
    anyCells = true;
    const capped = aoa.slice(0, MAX_ROWS_PER_SHEET);
    const width = Math.max(...capped.map(r => r.length), 1);
    const header = capped[0]!.map((c, i) => String(c ?? `col${i + 1}`));
    while (header.length < width) header.push(`col${header.length + 1}`);

    const mdRows: string[] = [];
    mdRows.push(`## ${name}${ref ? ` (${ref})` : ""}`);
    mdRows.push("");
    mdRows.push(`| ${header.join(" | ")} |`);
    mdRows.push(`| ${header.map(() => "---").join(" | ")} |`);
    for (const r of capped.slice(1)) {
      const cells = Array.from({ length: width }, (_, i) => String(r[i] ?? "").replace(/\|/g, "\\|").replace(/\n/g, " "));
      mdRows.push(`| ${cells.join(" | ")} |`);
    }
    if (aoa.length > MAX_ROWS_PER_SHEET) mdRows.push(`\n_… ${aoa.length - MAX_ROWS_PER_SHEET} more rows omitted_`);
    mdParts.push(mdRows.join("\n"));
    textParts.push(`${name}\n` + capped.map(r => r.join("\t")).join("\n"));
  }

  if (!anyCells) return { status: "partial", sheets, markdown: mdParts.join("\n\n"), text: sheets.map(s => s.name).join("\n"), metadata: { sheetNames: names }, note: "workbook has sheets but no cell data" };

  return {
    status: "text_extracted",
    markdown: mdParts.join("\n\n"),
    text: textParts.join("\n\n"),
    sheets,
    links: [...links].slice(0, 500),
    metadata: { sheetNames: names, sheetCount: names.length, title: props.Title, author: props.Author },
  };
}
