/**
 * Phase-1 proof. Scrapes a curated set of REAL target-type URLs (supplier/cert
 * body, gov procurement, directory, PDFs, and JS-gated pages) end-to-end with the
 * render service enabled, prints a summary table, and writes each full
 * ScrapeResult to .data/proof/. Some targets are bot-protected (e.g. CloudFront
 * 403) — those are reported as classified partial/failed, which is the point:
 * we never fake success.
 *
 * Usage: `npm run render &` then `npm run proof`.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { renderAvailable } from "../src/config";
import { logger } from "../src/logger";
import type { ScrapeOptions } from "../src/types";

interface Target {
  label: string;
  url: string;
  options?: ScrapeOptions;
}

const TARGETS: Target[] = [
  { label: "reference/directory (Wikipedia)", url: "https://en.wikipedia.org/wiki/Procurement" },
  { label: "certification body (ISO)", url: "https://www.iso.org/home.html" },
  { label: "gov publications (GOV.UK)", url: "https://www.gov.uk/government/publications" },
  { label: "directory (books.toscrape)", url: "https://books.toscrape.com/" },
  { label: "PDF text (pdfobject)", url: "https://pdfobject.com/pdf/sample.pdf" },
  { label: "PDF near-empty (w3 dummy)", url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf" },
  { label: "JS-gated SPA (quotes/js)", url: "https://quotes.toscrape.com/js/" },
  { label: "gov procurement (tenders.gov.au, bot-protected)", url: "https://www.tenders.gov.au/" },
];

const quiet = logger.child({ proof: true });

function pad(s: string, n: number): string {
  return (s + " ".repeat(n)).slice(0, n);
}

async function main() {
  if (!renderAvailable()) {
    console.error("RENDER_SERVICE_URL not set — start the render service first (npm run render).");
    process.exit(1);
  }
  const outDir = path.resolve(".data/proof");
  await mkdir(outDir, { recursive: true });

  console.log(
    "\n" +
      pad("TARGET", 40) +
      pad("STATUS", 9) +
      pad("METHOD", 11) +
      pad("REND", 6) +
      pad("TXT", 8) +
      pad("LINKS", 7) +
      pad("DOCS", 6) +
      "PDF/ESCALATION",
  );
  console.log("-".repeat(120));

  let i = 0;
  for (const t of TARGETS) {
    i++;
    let r;
    try {
      r = await scrapeUrl(t.url, t.options ?? {}, quiet);
    } catch (e) {
      console.log(pad(t.label, 40) + "THREW  " + (e instanceof Error ? e.message : String(e)));
      continue;
    }
    await writeFile(path.join(outDir, `${String(i).padStart(2, "0")}.json`), JSON.stringify(r, null, 2));
    const extra = r.documentStatus ? `pdf:${r.documentStatus}` : (r.provenance.escalationReason ?? "-");
    console.log(
      pad(t.label, 40) +
        pad(r.status, 9) +
        pad(r.extractionMethod, 11) +
        pad(r.rendered ? "yes" : "no", 6) +
        pad(String(r.cleanedText?.length ?? 0), 8) +
        pad(String(r.extractedLinks.length), 7) +
        pad(String(r.discoveredDocuments.length), 6) +
        extra,
    );
  }
  console.log("\nFull ScrapeResults written to .data/proof/*.json\n");
  process.exit(0);
}

void main();
