/**
 * Versioned head-to-head benchmark corpus.
 *
 * Design constraints (enforced by test/unit/h2h-corpus.test.ts):
 *  - ≥ 100 URLs.
 *  - 16 balanced buckets (BUCKETS below).
 *  - ≥ 50% category "random" (general web, NOT Gulf/procurement) — the corpus
 *    must NOT be overfit to Gulf pages.
 *  - Unique ids and unique urls.
 *  - The validated Gulf sources are present and correctly classified.
 *
 * Live pages drift; each entry is a CLASSIFICATION target, not a promise about
 * today's content. Geo-fenced / known-challenge entries are labelled so the
 * scorer credits correct classification rather than penalising expected walls.
 *
 * BUMP CORPUS_VERSION on any change; the runner freezes a sha256 of the entries
 * into every run's metadata so a report is always tied to an exact corpus.
 */

export const CORPUS_VERSION = "1.0.0";

export const BUCKETS = [
  "static_html",
  "spa_framework", // React/Next/Angular/Vue
  "js_shell_render",
  "gov_procurement",
  "gulf_tender_supplier",
  "pdf",
  "docx",
  "tables_directories",
  "pagination_list",
  "article_news",
  "malformed_noisy",
  "redirect_canonical",
  "cookie_banner",
  "challenge_botwall",
  "multilingual_arabic",
  "random_web",
] as const;

export type Bucket = (typeof BUCKETS)[number];
export type Category = "gulf" | "procurement" | "random";

export interface CorpusEntry {
  id: string;
  url: string;
  bucket: Bucket;
  category: Category;
  /** Expected classification hints — the scorer credits CORRECT handling. */
  expect?: {
    rendered?: boolean;
    documentStatus?: string;
    wantTable?: boolean;
    /** This target is a known bot wall — a challenge verdict is CORRECT. */
    isChallenge?: boolean;
    /** Reachable only from a specific country egress; both arms may fail — classify, don't penalise. */
    geoFenced?: boolean;
    minText?: number;
  };
  goldId?: string; // set when a human gold reference exists
  notes?: string;
}

/* eslint-disable max-len */
export const CORPUS: CorpusEntry[] = [
  // ── 1. static_html ───────────────────────────────────────────────────────
  { id: "static-example", url: "https://example.com/", bucket: "static_html", category: "random", expect: { rendered: false, minText: 20 }, goldId: "g-example", notes: "canonical minimal static page" },
  { id: "static-httpbin-html", url: "https://httpbingo.org/html", bucket: "static_html", category: "random", expect: { rendered: false }, goldId: "g-httpbin-html" },
  { id: "static-motherfucking", url: "https://motherfuckingwebsite.com/", bucket: "static_html", category: "random", expect: { rendered: false } },
  { id: "static-info-cern", url: "https://info.cern.ch/hypertext/WWW/TheProject.html", bucket: "static_html", category: "random", expect: { rendered: false }, notes: "first web page" },
  { id: "static-rfc-editor", url: "https://www.rfc-editor.org/rfc/rfc2616.txt", bucket: "static_html", category: "random", notes: "plain-text RFC" },
  { id: "static-gnu", url: "https://www.gnu.org/philosophy/free-sw.en.html", bucket: "static_html", category: "random" },
  { id: "static-neverssl", url: "http://neverssl.com/", bucket: "static_html", category: "random", expect: { rendered: false }, notes: "plain http, no redirect" },

  // ── 2. spa_framework (React/Next/Angular/Vue) ────────────────────────────
  { id: "spa-react-dev", url: "https://react.dev/", bucket: "spa_framework", category: "random", notes: "React (Next-based) docs site", goldId: "g-react-dev" },
  { id: "spa-nextjs", url: "https://nextjs.org/", bucket: "spa_framework", category: "random", notes: "Next.js" },
  { id: "spa-vuejs", url: "https://vuejs.org/", bucket: "spa_framework", category: "random", notes: "Vue" },
  { id: "spa-angular", url: "https://angular.dev/", bucket: "spa_framework", category: "random", notes: "Angular" },
  { id: "spa-svelte", url: "https://svelte.dev/", bucket: "spa_framework", category: "random" },
  { id: "spa-vercel", url: "https://vercel.com/", bucket: "spa_framework", category: "random" },
  { id: "spa-remix", url: "https://remix.run/", bucket: "spa_framework", category: "random" },

  // ── 3. js_shell_render (empty without JS) ─────────────────────────────────
  { id: "jsshell-quotes", url: "https://quotes.toscrape.com/js/", bucket: "js_shell_render", category: "random", expect: { rendered: true, minText: 500 }, goldId: "g-quotes-js", notes: "client-rendered; must render to get quotes" },
  { id: "jsshell-scrapingclub", url: "https://scrapingclub.com/exercise/list_infinite_scroll/", bucket: "js_shell_render", category: "random", expect: { rendered: true } },
  { id: "jsshell-spa-sample", url: "https://httpbingo.org/delay/2", bucket: "js_shell_render", category: "random", notes: "slow response; latency stress" },
  { id: "jsshell-webscraper-test", url: "https://webscraper.io/test-sites/e-commerce/scroll", bucket: "js_shell_render", category: "random", expect: { rendered: true } },
  { id: "jsshell-datacamp-spa", url: "https://www.datatables.net/examples/data_sources/ajax.html", bucket: "js_shell_render", category: "random", expect: { rendered: true, wantTable: true }, notes: "AJAX-loaded table" },

  // ── 4. gov_procurement (non-Gulf) ─────────────────────────────────────────
  { id: "gov-usa-sam", url: "https://sam.gov/", bucket: "gov_procurement", category: "procurement", notes: "US federal contracting portal (SPA)" },
  { id: "gov-ted-europa", url: "https://ted.europa.eu/en/", bucket: "gov_procurement", category: "procurement", notes: "EU tenders" },
  { id: "gov-uk-contracts", url: "https://www.contractsfinder.service.gov.uk/Search", bucket: "gov_procurement", category: "procurement", notes: "UK Contracts Finder" },
  { id: "gov-au-tenders", url: "https://www.tenders.gov.au/", bucket: "gov_procurement", category: "procurement", notes: "AusTender; CloudFront-fronted (prior one-off 403)" },
  { id: "gov-worldbank-procure", url: "https://projects.worldbank.org/en/projects-operations/procurement", bucket: "gov_procurement", category: "procurement" },
  { id: "gov-canada-buyandsell", url: "https://canadabuys.canada.ca/en", bucket: "gov_procurement", category: "procurement" },

  // ── 5. gulf_tender_supplier (validated) ───────────────────────────────────
  { id: "gulf-bahrain-public", url: "https://www.tenderboard.gov.bh/Tenders/PublicTenders/", bucket: "gulf_tender_supplier", category: "gulf", expect: { rendered: true, minText: 300 }, goldId: "g-bahrain-public", notes: "VALIDATED: render required for rows (Vue list)" },
  { id: "gulf-bahrain-awarded", url: "https://www.tenderboard.gov.bh/Tenders/AwardedTenders/", bucket: "gulf_tender_supplier", category: "gulf", expect: { minText: 300 }, notes: "VALIDATED: fetch sufficient; table + award PDFs" },
  { id: "gulf-adgpg-human", url: "https://www.adgpg.gov.ae/en/For-Suppliers/Public-Tenders", bucket: "gulf_tender_supplier", category: "gulf", expect: { rendered: true }, goldId: "g-adgpg", notes: "VALIDATED: Abu Dhabi ADGPG public tenders page (data via Tender/List API)" },
  { id: "gulf-ashghal", url: "https://www.ashghal.gov.qa/en/", bucket: "gulf_tender_supplier", category: "gulf", notes: "Ashghal (Qatar Public Works) — reachable, NOT geo-fenced; ASP.NET postback" },
  { id: "gulf-monaqasat", url: "https://monaqasat.mof.gov.qa/", bucket: "gulf_tender_supplier", category: "gulf", expect: { geoFenced: true }, notes: "Qatar Monaqasat — GEO-FENCED classification only; foreign egress TCP-drops", goldId: "g-monaqasat" },
  { id: "gulf-supplier-1", url: "https://www.adnoc.ae/en/suppliers", bucket: "gulf_tender_supplier", category: "gulf", notes: "ADNOC supplier page (ordinary corporate)" },
  { id: "gulf-supplier-2", url: "https://www.dewa.gov.ae/en/consumer/services/suppliers", bucket: "gulf_tender_supplier", category: "gulf", notes: "DEWA suppliers" },
  { id: "gulf-supplier-3", url: "https://www.mubadala.com/", bucket: "gulf_tender_supplier", category: "gulf" },

  // ── 6. pdf ────────────────────────────────────────────────────────────────
  { id: "pdf-sample-text", url: "https://pdfobject.com/pdf/sample.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted", minText: 200 }, goldId: "g-pdf-sample" },
  { id: "pdf-w3-dummy", url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted" } },
  { id: "pdf-adobe-bookmark", url: "https://www.adobe.com/support/products/enterprise/knowledgecenter/media/c4611_sample_explain.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted", minText: 500 }, goldId: "g-pdf-adobe" },
  { id: "pdf-un-report", url: "https://www.un.org/en/development/desa/population/migration/publications/populationfacts/docs/MigrationStock2019_PopFacts_2019-04.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted" } },
  { id: "pdf-capability-nasa", url: "https://www.nasa.gov/wp-content/uploads/2023/01/nasa-fy23-agency-financial-report.pdf", bucket: "pdf", category: "random", notes: "large capability/annual-report style PDF" },
  { id: "pdf-arabic", url: "https://www.moj.gov.sa/ar/Documents/booklet.pdf", bucket: "pdf", category: "gulf", expect: { documentStatus: "text_extracted" }, notes: "Arabic-language PDF (extraction fidelity)" },

  // ── 7. docx ────────────────────────────────────────────────────────────────
  { id: "docx-calibre-demo", url: "https://calibre-ebook.com/downloads/demos/demo.docx", bucket: "docx", category: "random", expect: { documentStatus: "text_extracted", minText: 500 }, goldId: "g-docx-demo" },
  { id: "docx-file-examples", url: "https://file-examples.com/storage/fe0e2d5a2f66b0d3d7e2c1a/2017/02/file-sample_100kB.docx", bucket: "docx", category: "random", expect: { documentStatus: "text_extracted" } },
  { id: "docx-samplelib", url: "https://filesamples.com/samples/document/docx/sample3.docx", bucket: "docx", category: "random", expect: { documentStatus: "text_extracted" } },

  // ── 8. tables_directories ─────────────────────────────────────────────────
  { id: "tables-w3schools", url: "https://www.w3schools.com/html/html_tables.asp", bucket: "tables_directories", category: "random", expect: { wantTable: true }, goldId: "g-w3-tables" },
  { id: "tables-wiki-gdp", url: "https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)", bucket: "tables_directories", category: "random", expect: { wantTable: true }, goldId: "g-wiki-gdp" },
  { id: "tables-wiki-sortable", url: "https://en.wikipedia.org/wiki/List_of_largest_companies_by_revenue", bucket: "tables_directories", category: "random", expect: { wantTable: true } },
  { id: "tables-webscraper-tables", url: "https://webscraper.io/test-sites/tables", bucket: "tables_directories", category: "random", expect: { wantTable: true } },
  { id: "dir-yellowpages-sample", url: "https://www.scrapethissite.com/pages/simple/", bucket: "tables_directories", category: "random", notes: "country directory list", goldId: "g-scrapethissite" },

  // ── 9. pagination_list ────────────────────────────────────────────────────
  { id: "pag-books", url: "https://books.toscrape.com/", bucket: "pagination_list", category: "random", expect: { minText: 500 }, goldId: "g-books" },
  { id: "pag-books-p2", url: "https://books.toscrape.com/catalogue/page-2.html", bucket: "pagination_list", category: "random" },
  { id: "pag-hackernews", url: "https://news.ycombinator.com/news?p=2", bucket: "pagination_list", category: "random" },
  { id: "pag-scrapethissite", url: "https://www.scrapethissite.com/pages/forms/?page_num=2", bucket: "pagination_list", category: "random" },
  { id: "pag-quotes-page", url: "https://quotes.toscrape.com/page/2/", bucket: "pagination_list", category: "random", goldId: "g-quotes-page2" },

  // ── 10. article_news ──────────────────────────────────────────────────────
  { id: "news-bbc", url: "https://www.bbc.com/news", bucket: "article_news", category: "random", notes: "heavy boilerplate + cookie banner" },
  { id: "news-guardian", url: "https://www.theguardian.com/international", bucket: "article_news", category: "random" },
  { id: "news-apnews", url: "https://apnews.com/", bucket: "article_news", category: "random" },
  { id: "news-reuters-article", url: "https://www.reuters.com/technology/", bucket: "article_news", category: "random" },
  { id: "news-wikipedia-article", url: "https://en.wikipedia.org/wiki/Web_scraping", bucket: "article_news", category: "random", goldId: "g-wiki-webscraping" },
  { id: "news-arstechnica", url: "https://arstechnica.com/", bucket: "article_news", category: "random" },

  // ── 11. malformed_noisy ───────────────────────────────────────────────────
  { id: "malformed-html5test", url: "https://html5test.com/", bucket: "malformed_noisy", category: "random", notes: "script-heavy" },
  { id: "malformed-badssl-noisy", url: "https://www.spiegel.de/", bucket: "malformed_noisy", category: "random", notes: "heavy ad/tracker markup" },
  { id: "malformed-oldsite", url: "https://web.archive.org/web/20000815052826/http://www.google.com/", bucket: "malformed_noisy", category: "random", notes: "archived 2000-era markup" },
  { id: "malformed-encoding", url: "https://httpbingo.org/encoding/utf8", bucket: "malformed_noisy", category: "random", notes: "utf-8 stress" },
  { id: "malformed-forbes", url: "https://www.forbes.com/", bucket: "malformed_noisy", category: "random", notes: "interstitial + heavy JS" },

  // ── 12. redirect_canonical ────────────────────────────────────────────────
  { id: "redir-2hop", url: "https://httpbingo.org/redirect/2", bucket: "redirect_canonical", category: "random" },
  { id: "redir-absolute", url: "https://httpbingo.org/absolute-redirect/3", bucket: "redirect_canonical", category: "random" },
  { id: "redir-httpbin-to", url: "https://httpbingo.org/redirect-to?url=https%3A%2F%2Fexample.com%2F&status_code=302", bucket: "redirect_canonical", category: "random" },
  { id: "redir-www-canonical", url: "http://github.com/", bucket: "redirect_canonical", category: "random", notes: "http→https + host canonicalization" },
  { id: "redir-wikipedia-lang", url: "https://wikipedia.org/", bucket: "redirect_canonical", category: "random", notes: "portal → language canonical" },

  // ── 13. cookie_banner ─────────────────────────────────────────────────────
  { id: "cookie-cnn", url: "https://edition.cnn.com/", bucket: "cookie_banner", category: "random" },
  { id: "cookie-lemonde", url: "https://www.lemonde.fr/", bucket: "cookie_banner", category: "random", notes: "EU consent wall + French" },
  { id: "cookie-heise", url: "https://www.heise.de/", bucket: "cookie_banner", category: "random", notes: "German consent wall" },
  { id: "cookie-stackoverflow", url: "https://stackoverflow.com/questions", bucket: "cookie_banner", category: "random" },

  // ── 14. challenge_botwall (known walls — challenge verdict is CORRECT) ─────
  { id: "chal-etimad", url: "https://tenders.etimad.sa/Tender/AllTendersForVisitor", bucket: "challenge_botwall", category: "gulf", expect: { isChallenge: true }, goldId: "g-etimad", notes: "VALIDATED: Imperva/F5 200-challenge (bobcmn)" },
  { id: "chal-g2", url: "https://www.g2.com/", bucket: "challenge_botwall", category: "random", expect: { isChallenge: true }, notes: "Cloudflare managed challenge" },
  { id: "chal-similarweb", url: "https://www.similarweb.com/", bucket: "challenge_botwall", category: "random", expect: { isChallenge: true }, notes: "known bot wall" },
  { id: "chal-nseindia", url: "https://www.nseindia.com/", bucket: "challenge_botwall", category: "random", expect: { isChallenge: true }, notes: "aggressive bot defense" },

  // ── 15. multilingual_arabic ───────────────────────────────────────────────
  { id: "ml-aljazeera-ar", url: "https://www.aljazeera.net/", bucket: "multilingual_arabic", category: "random", notes: "Arabic news (RTL)" },
  { id: "ml-bbc-arabic", url: "https://www.bbc.com/arabic", bucket: "multilingual_arabic", category: "random", goldId: "g-bbc-arabic" },
  { id: "ml-wikipedia-ar", url: "https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D8%B0%D9%83%D8%A7%D8%A1_%D8%A7%D9%84%D8%A7%D8%B5%D8%B7%D9%86%D8%A7%D8%B9%D9%8A", bucket: "multilingual_arabic", category: "random", notes: "Arabic Wikipedia: AI article" },
  { id: "ml-uae-gov-ar", url: "https://u.ae/ar-ae", bucket: "multilingual_arabic", category: "gulf", notes: "UAE government portal, Arabic" },
  { id: "ml-chinese-wiki", url: "https://zh.wikipedia.org/wiki/%E7%B6%B2%E9%A0%81%E6%93%B7%E5%8F%96", bucket: "multilingual_arabic", category: "random", notes: "CJK stress (non-Arabic multilingual)" },
  { id: "ml-japan-gov", url: "https://www.japan.go.jp/", bucket: "multilingual_arabic", category: "random", notes: "Japanese" },

  // ── 16. random_web (fills the ≥50% random requirement) ────────────────────
  { id: "rand-httpbin-status", url: "https://httpbingo.org/status/200", bucket: "random_web", category: "random", notes: "bare 200" },
  { id: "rand-httpbin-json", url: "https://httpbingo.org/json", bucket: "random_web", category: "random", notes: "JSON payload (non-HTML)" },
  { id: "rand-mdn", url: "https://developer.mozilla.org/en-US/", bucket: "random_web", category: "random", goldId: "g-mdn" },
  { id: "rand-python-docs", url: "https://docs.python.org/3/", bucket: "random_web", category: "random", goldId: "g-python-docs" },
  { id: "rand-nodejs", url: "https://nodejs.org/en", bucket: "random_web", category: "random" },
  { id: "rand-golang", url: "https://go.dev/", bucket: "random_web", category: "random" },
  { id: "rand-rust", url: "https://www.rust-lang.org/", bucket: "random_web", category: "random" },
  { id: "rand-postgres", url: "https://www.postgresql.org/", bucket: "random_web", category: "random" },
  { id: "rand-nginx", url: "https://nginx.org/en/", bucket: "random_web", category: "random" },
  { id: "rand-apache", url: "https://httpd.apache.org/", bucket: "random_web", category: "random" },
  { id: "rand-wikipedia-main", url: "https://en.wikipedia.org/wiki/Main_Page", bucket: "random_web", category: "random", goldId: "g-wiki-main" },
  { id: "rand-archive", url: "https://archive.org/", bucket: "random_web", category: "random" },
  { id: "rand-gutenberg", url: "https://www.gutenberg.org/", bucket: "random_web", category: "random" },
  { id: "rand-openlibrary", url: "https://openlibrary.org/", bucket: "random_web", category: "random" },
  { id: "rand-wikidata", url: "https://www.wikidata.org/wiki/Wikidata:Main_Page", bucket: "random_web", category: "random" },
  { id: "rand-mit-ocw", url: "https://ocw.mit.edu/", bucket: "random_web", category: "random" },
  { id: "rand-stanford", url: "https://www.stanford.edu/", bucket: "random_web", category: "random" },
  { id: "rand-nature", url: "https://www.nature.com/", bucket: "random_web", category: "random" },
  { id: "rand-arxiv", url: "https://arxiv.org/", bucket: "random_web", category: "random" },
  { id: "rand-who", url: "https://www.who.int/", bucket: "random_web", category: "random" },
  { id: "rand-imdb", url: "https://www.imdb.com/chart/top/", bucket: "random_web", category: "random", notes: "list + heavy JS" },
  { id: "rand-weather", url: "https://weather.com/", bucket: "random_web", category: "random" },
  { id: "rand-npm", url: "https://www.npmjs.com/package/express", bucket: "random_web", category: "random" },
  { id: "rand-pypi", url: "https://pypi.org/project/requests/", bucket: "random_web", category: "random" },
  { id: "rand-github-repo", url: "https://github.com/firecrawl/firecrawl", bucket: "random_web", category: "random" },
  { id: "rand-gitlab", url: "https://about.gitlab.com/", bucket: "random_web", category: "random" },
  { id: "rand-hn-front", url: "https://news.ycombinator.com/", bucket: "random_web", category: "random" },
  { id: "rand-lobste", url: "https://lobste.rs/", bucket: "random_web", category: "random" },
  { id: "rand-craigslist", url: "https://sfbay.craigslist.org/", bucket: "random_web", category: "random", notes: "old-school HTML list" },
  { id: "rand-espn", url: "https://www.espn.com/", bucket: "random_web", category: "random" },
  { id: "rand-amazon-book", url: "https://www.amazon.com/dp/1491985577", bucket: "random_web", category: "random", notes: "product page, heavy JS + possible bot friction" },
  { id: "rand-ebay-search", url: "https://www.ebay.com/sch/i.html?_nkw=laptop", bucket: "random_web", category: "random" },
  { id: "rand-etsy", url: "https://www.etsy.com/", bucket: "random_web", category: "random" },
  { id: "rand-medium", url: "https://medium.com/", bucket: "random_web", category: "random" },
  { id: "rand-substack", url: "https://substack.com/", bucket: "random_web", category: "random" },
  { id: "rand-producthunt", url: "https://www.producthunt.com/", bucket: "random_web", category: "random" },
];
/* eslint-enable max-len */

/** Phase-1 validation subset — 10 URLs spanning the hardest/most-informative buckets. */
export const PHASE1_IDS = [
  "static-example",
  "jsshell-quotes",
  "tables-wiki-gdp",
  "pdf-sample-text",
  "docx-calibre-demo",
  "gulf-bahrain-public",
  "gulf-adgpg-human",
  "chal-etimad",
  "ml-bbc-arabic",
  "news-wikipedia-article",
] as const;

export function corpusById(id: string): CorpusEntry | undefined {
  return CORPUS.find(e => e.id === id);
}

export function phase1Corpus(): CorpusEntry[] {
  return PHASE1_IDS.map(id => {
    const e = corpusById(id);
    if (!e) throw new Error(`PHASE1_IDS references unknown corpus id: ${id}`);
    return e;
  });
}
