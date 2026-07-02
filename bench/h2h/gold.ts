/**
 * Human-reviewed GOLD set (20–30 URLs). Each entry states what a correct
 * extraction MUST contain, independent of either provider. Fidelity scoring
 * measures each provider's output against these requirements deterministically
 * (title match, heading recall, key-fact recall, link/doc recall) — NOT against
 * the other provider, and NOT via an LLM.
 *
 * These are DRAFTS pending operator ratification (values checked against live
 * pages 2026-07-02; live pages drift, so `mustNotOmit` uses stable substrings).
 * The gold set is versioned with the corpus.
 */
import { CORPUS } from "./corpus";

export interface GoldReference {
  id: string; // matches CorpusEntry.goldId
  corpusId: string;
  url: string;
  requiredTitleSubstr?: string; // case-insensitive substring the title must contain
  expectedHeadings: string[]; // substrings; heading recall = fraction present
  keyFacts: string[]; // substrings of key content that must appear in cleanText
  expectedLinksSubstr: string[]; // substrings of hrefs that must be extracted
  expectedDocuments: string[]; // document URLs/substrings expected (PDF/DOCX)
  renderRequired: boolean;
  isChallenge: boolean;
  mustNotOmit: string[]; // content whose ABSENCE means a major miss (strongest signal)
  notes?: string;
}

export const GOLD: GoldReference[] = [
  {
    id: "g-example",
    corpusId: "static-example",
    url: "https://example.com/",
    requiredTitleSubstr: "Example Domain",
    expectedHeadings: ["Example Domain"],
    keyFacts: ["illustrative examples", "without prior coordination"],
    expectedLinksSubstr: ["iana.org/domains/example"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Example Domain", "More information"],
  },
  {
    id: "g-quotes-js",
    corpusId: "jsshell-quotes",
    url: "https://quotes.toscrape.com/js/",
    requiredTitleSubstr: "Quotes to Scrape",
    expectedHeadings: ["Quotes to Scrape"],
    keyFacts: ["Einstein", "world as we have created it", "change ourselves"],
    expectedLinksSubstr: ["/author/", "/tag/"],
    expectedDocuments: [],
    renderRequired: true,
    isChallenge: false,
    mustNotOmit: ["Einstein", "Kennedy", "Gandhi"],
    notes: "quotes exist only after JS render; a fetch-only arm should score low completeness",
  },
  {
    id: "g-wiki-gdp",
    corpusId: "tables-wiki-gdp",
    url: "https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)",
    requiredTitleSubstr: "GDP",
    expectedHeadings: ["GDP", "Table"],
    keyFacts: ["United States", "China", "International Monetary Fund"],
    expectedLinksSubstr: ["/wiki/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["United States", "China"],
    notes: "large sortable wikitable; table rows should survive to markdown",
  },
  {
    id: "g-pdf-sample",
    corpusId: "pdf-sample-text",
    url: "https://pdfobject.com/pdf/sample.pdf",
    expectedHeadings: [],
    keyFacts: ["Sample PDF", "Adobe"],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Sample PDF"],
    notes: "PDF text extraction",
  },
  {
    id: "g-docx-demo",
    corpusId: "docx-calibre-demo",
    url: "https://calibre-ebook.com/downloads/demos/demo.docx",
    expectedHeadings: [],
    keyFacts: ["calibre", "e-book"],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["calibre"],
    notes: "DOCX via mammoth",
  },
  {
    id: "g-bahrain-public",
    corpusId: "gulf-bahrain-public",
    url: "https://www.tenderboard.gov.bh/Tenders/PublicTenders/",
    requiredTitleSubstr: "Tender",
    expectedHeadings: [],
    keyFacts: ["Tender", "Closing"],
    expectedLinksSubstr: ["TenderDetails"],
    expectedDocuments: [],
    renderRequired: true,
    isChallenge: false,
    mustNotOmit: ["Tender"],
    notes: "VALIDATED render-required; rows appear only after Vue render",
  },
  {
    id: "g-adgpg",
    corpusId: "gulf-adgpg-human",
    url: "https://www.adgpg.gov.ae/en/For-Suppliers/Public-Tenders",
    requiredTitleSubstr: "Tender",
    expectedHeadings: [],
    keyFacts: ["Tender"],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: true,
    isChallenge: false,
    mustNotOmit: ["Tender"],
    notes: "Abu Dhabi ADGPG; data primarily via Tender/List API (page is a shell)",
  },
  {
    id: "g-etimad",
    corpusId: "chal-etimad",
    url: "https://tenders.etimad.sa/Tender/AllTendersForVisitor",
    expectedHeadings: [],
    keyFacts: [],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: true,
    mustNotOmit: [],
    notes: "CHALLENGE gold: correct behaviour is a challenge verdict + NO fake content. Any arm that reports 'success' with tender rows here is WRONG.",
  },
  {
    id: "g-bbc-arabic",
    corpusId: "ml-bbc-arabic",
    url: "https://www.bbc.com/arabic",
    expectedHeadings: [],
    keyFacts: ["أخبار"],
    expectedLinksSubstr: ["/arabic/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["أخبار"],
    notes: "Arabic (RTL) text must survive extraction byte-clean",
  },
  {
    id: "g-wiki-webscraping",
    corpusId: "news-wikipedia-article",
    url: "https://en.wikipedia.org/wiki/Web_scraping",
    requiredTitleSubstr: "Web scraping",
    expectedHeadings: ["History", "Techniques", "Legal issues"],
    keyFacts: ["data scraping", "HTTP", "web crawler"],
    expectedLinksSubstr: ["/wiki/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Web scraping", "crawler"],
  },
  {
    id: "g-books",
    corpusId: "pag-books",
    url: "https://books.toscrape.com/",
    requiredTitleSubstr: "Books to Scrape",
    expectedHeadings: [],
    keyFacts: ["£", "In stock", "Add to basket"],
    expectedLinksSubstr: ["catalogue/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["In stock"],
  },
  {
    id: "g-w3-tables",
    corpusId: "tables-w3schools",
    url: "https://www.w3schools.com/html/html_tables.asp",
    requiredTitleSubstr: "Table",
    expectedHeadings: ["HTML Tables"],
    keyFacts: ["<table>", "Company", "Contact"],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Company"],
  },
  {
    id: "g-httpbin-html",
    corpusId: "static-httpbin-html",
    url: "https://httpbingo.org/html",
    expectedHeadings: [],
    keyFacts: ["Herman Melville", "Moby"],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Melville"],
    notes: "fixed server-rendered Moby-Dick excerpt",
  },
  {
    id: "g-react-dev",
    corpusId: "spa-react-dev",
    url: "https://react.dev/",
    requiredTitleSubstr: "React",
    expectedHeadings: [],
    keyFacts: ["library for web and native user interfaces", "component"],
    expectedLinksSubstr: ["/learn"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["React"],
    notes: "SPA docs; SSR'd content should be extractable without JS",
  },
  {
    id: "g-mdn",
    corpusId: "rand-mdn",
    url: "https://developer.mozilla.org/en-US/",
    requiredTitleSubstr: "MDN",
    expectedHeadings: [],
    keyFacts: ["Resources for Developers", "HTML", "CSS", "JavaScript"],
    expectedLinksSubstr: ["/docs/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["MDN"],
  },
  {
    id: "g-python-docs",
    corpusId: "rand-python-docs",
    url: "https://docs.python.org/3/",
    requiredTitleSubstr: "Python",
    expectedHeadings: ["documentation"],
    keyFacts: ["Python", "tutorial", "library reference"],
    expectedLinksSubstr: ["tutorial", "library/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Python"],
  },
  {
    id: "g-monaqasat",
    corpusId: "gulf-monaqasat",
    url: "https://monaqasat.mof.gov.qa/",
    expectedHeadings: [],
    keyFacts: [],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: [],
    notes: "GEO-FENCED gold: correct behaviour from non-Qatar egress is a connection failure/geo classification, NOT fabricated content. Neither arm is penalised for failing to reach it.",
  },
  {
    id: "g-scrapethissite",
    corpusId: "dir-yellowpages-sample",
    url: "https://www.scrapethissite.com/pages/simple/",
    requiredTitleSubstr: "Countries",
    expectedHeadings: [],
    keyFacts: ["Andorra", "Capital", "Population"],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Andorra"],
    notes: "country directory; server-rendered list",
  },
  {
    id: "g-quotes-page2",
    corpusId: "pag-quotes-page",
    url: "https://quotes.toscrape.com/page/2/",
    requiredTitleSubstr: "Quotes to Scrape",
    expectedHeadings: [],
    keyFacts: ["quote", "author"],
    expectedLinksSubstr: ["/author/", "/tag/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Login"],
    notes: "static server-rendered pagination (contrast with the JS variant)",
  },
  {
    id: "g-pdf-adobe",
    corpusId: "pdf-adobe-bookmark",
    url: "https://www.adobe.com/support/products/enterprise/knowledgecenter/media/c4611_sample_explain.pdf",
    expectedHeadings: [],
    keyFacts: ["mapping", "bookmark"],
    expectedLinksSubstr: [],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: [],
    notes: "multi-page text PDF; completeness check on length",
  },
  {
    id: "g-wiki-main",
    corpusId: "rand-wikipedia-main",
    url: "https://en.wikipedia.org/wiki/Main_Page",
    requiredTitleSubstr: "Wikipedia",
    expectedHeadings: [],
    keyFacts: ["From today's featured article", "Did you know"],
    expectedLinksSubstr: ["/wiki/"],
    expectedDocuments: [],
    renderRequired: false,
    isChallenge: false,
    mustNotOmit: ["Wikipedia"],
  },
];

/** Cross-check: every gold id is referenced by exactly one corpus entry. */
export function goldById(id: string): GoldReference | undefined {
  return GOLD.find(g => g.id === id);
}

export function assertGoldConsistency(): string[] {
  const errs: string[] = [];
  for (const g of GOLD) {
    const e = CORPUS.find(c => c.id === g.corpusId);
    if (!e) errs.push(`gold ${g.id}: corpusId ${g.corpusId} not in corpus`);
    else if (e.goldId !== g.id) errs.push(`gold ${g.id}: corpus entry ${e.id} has goldId=${e.goldId ?? "(none)"}`);
  }
  const corpusGoldIds = CORPUS.filter(c => c.goldId).map(c => c.goldId!);
  for (const gid of corpusGoldIds) {
    if (!GOLD.some(g => g.id === gid)) errs.push(`corpus references goldId ${gid} but no GOLD entry exists`);
  }
  return errs;
}
