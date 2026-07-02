/**
 * Fetch-only probe: runs scrapeUrl with disableRender against candidate URLs and
 * prints the quality-gate verdict. Used to validate the fetch path live and to
 * pick JS-gated URLs the gate reliably flags for escalation. No render needed.
 */
import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { logger } from "../src/logger";

const CANDIDATES = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      "https://en.wikipedia.org/wiki/Procurement",
      "https://quotes.toscrape.com/",
      "https://quotes.toscrape.com/js/",
      "https://books.toscrape.com/",
      "https://www.tenders.gov.au/",
    ];

const quiet = logger.child({ probe: true });

for (const url of CANDIDATES) {
  try {
    const r = await scrapeUrl(url, { disableRender: true }, quiet);
    // eslint-disable-next-line no-console
    console.log(
      [
        `\n${url}`,
        `  http=${r.provenance.httpStatus} status=${r.status} method=${r.extractionMethod}`,
        `  textLen=${r.cleanedText?.length ?? 0} mdLen=${r.cleanedMarkdown?.length ?? 0} links=${r.extractedLinks.length}`,
        `  escalationReason=${r.provenance.escalationReason ?? "-"}`,
        `  title=${JSON.stringify(r.title ?? null)}`,
      ].join("\n"),
    );
  } catch (e) {
    console.log(`\n${url}\n  THREW: ${e instanceof Error ? e.message : String(e)}`);
  }
}
process.exit(0);
