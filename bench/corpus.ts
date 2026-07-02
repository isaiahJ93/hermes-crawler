import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Benchmark corpus for the two-legs standard.
 *
 *   leg "broad"  — general-web STRESS (ceiling-finding): JS shells, messy HTML,
 *                  tables, pagination, cookie banners, rotating boilerplate,
 *                  bad markup, docs (PDF/DOCX), redirects. Fixed here.
 *   leg "hermes" — the USE-CASE leg: REAL Hermes target domains (supplier / EPC /
 *                  procurement / tender / directory + PDFs). OPERATOR-SUPPLIED via
 *                  bench/hermes-corpus.json. HELD until the real seed list lands —
 *                  the placeholder smoke pages are NOT decision-grade and are gone.
 *
 * Living corpus: when Hermes Crawler loses to Firecrawl (or fails) on a page, add
 * the URL + failure mode and retire the mode.
 */
export interface BenchTarget {
  id: string;
  url: string;
  leg: "hermes" | "broad";
  kind: string;
  expect?: {
    minText?: number;
    method?: string;
    rendered?: boolean;
    documentStatus?: string;
    wantTable?: boolean;
  };
  notes?: string;
}

/** General-web stress leg — fixed, for finding the extraction ceiling. */
export const BROAD_CORPUS: BenchTarget[] = [
  { id: "js-shell-quotes", url: "https://quotes.toscrape.com/js/", leg: "broad", kind: "JS shell (client-rendered)", expect: { rendered: true, minText: 500 } },
  { id: "pagination-books", url: "https://books.toscrape.com/", leg: "broad", kind: "pagination/catalogue", expect: { method: "fetch", minText: 500 } },
  { id: "tables-w3schools", url: "https://www.w3schools.com/html/html_tables.asp", leg: "broad", kind: "tables + messy layout", expect: { wantTable: true } },
  { id: "wikipedia-tables", url: "https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)", leg: "broad", kind: "large sortable wikitables", expect: { wantTable: true }, notes: "prior List_of_data_centers URL was a 404 (no tables); see docs/FINDINGS_wikipedia_tables.md" },
  { id: "redirect", url: "https://httpbingo.org/redirect/2", leg: "broad", kind: "redirect chain" },
  { id: "cookie-banner", url: "https://www.bbc.com/news", leg: "broad", kind: "cookie banner + heavy boilerplate" },
  // document formats are general-web artifacts too — keep local coverage here:
  { id: "pdf-text", url: "https://pdfobject.com/pdf/sample.pdf", leg: "broad", kind: "PDF (text)", expect: { method: "pdf", documentStatus: "text_extracted", minText: 200 } },
  { id: "pdf-scanlike", url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf", leg: "broad", kind: "PDF (near-empty)", expect: { method: "pdf" } },
  { id: "docx", url: "https://calibre-ebook.com/downloads/demos/demo.docx", leg: "broad", kind: "DOCX", expect: { method: "docx", documentStatus: "text_extracted", minText: 500 } },
];

const HERMES_FILE = path.resolve("bench/hermes-corpus.json");

/** Load the operator-supplied use-case leg. Returns [] (held) if absent. */
export function loadHermesCorpus(): BenchTarget[] {
  try {
    const raw = readFileSync(HERMES_FILE, "utf8");
    const parsed = JSON.parse(raw) as BenchTarget[];
    return parsed.map(t => ({ ...t, leg: "hermes" }));
  } catch {
    return [];
  }
}

export interface LoadedCorpus {
  targets: BenchTarget[];
  hermesHeld: boolean; // true when the use-case leg has no operator seed list
}

export function loadCorpus(leg?: "hermes" | "broad"): LoadedCorpus {
  const hermes = loadHermesCorpus();
  const hermesHeld = hermes.length === 0;
  let targets: BenchTarget[];
  if (leg === "broad") targets = BROAD_CORPUS;
  else if (leg === "hermes") targets = hermes;
  else targets = [...hermes, ...BROAD_CORPUS];
  return { targets, hermesHeld };
}
