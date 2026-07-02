/**
 * Benchmark corpus v1.1.0 CANDIDATES (Phase 4A).
 *
 * v1.0.0 (bench/h2h/corpus.ts) is PRESERVED FOREVER and unchanged. This is a
 * larger, stronger corpus for the Firecrawl-beating campaign: 25 buckets, ≥200
 * live URLs after health-validation, ≥70% random web. These are CANDIDATES —
 * `npm run corpus:health` probes them live; the curated, frozen list is what
 * ships. Any URL change bumps the version + sha (frozen by the runner).
 *
 * DO NOT overfit to Gulf sources: the vast majority are general public web.
 */

export const CORPUS_V1_1_VERSION = "1.1.0";

export const BUCKETS_V1_1 = [
  "static_html",
  "server_rendered_apps",
  "react_next",
  "vue_nuxt",
  "angular",
  "web_components",
  "js_shells",
  "infinite_scroll",
  "paginated_lists",
  "tables_directories",
  "json_xml_text",
  "redirects_canonical",
  "pdf",
  "docx",
  "xlsx_csv",
  "multilingual_arabic",
  "multilingual_cjk",
  "malformed_noisy",
  "news_articles",
  "ecommerce_product",
  "documentation_sites",
  "gov_public_sector",
  "rate_limited_public",
  "challenge_walls",
  "minimal_empty",
] as const;

export type BucketV11 = (typeof BUCKETS_V1_1)[number];
export type CategoryV11 = "gulf" | "procurement" | "random";

export interface CorpusEntryV11 {
  id: string;
  url: string;
  bucket: BucketV11;
  category: CategoryV11;
  expect?: {
    rendered?: boolean;
    documentStatus?: string;
    wantTable?: boolean;
    isChallenge?: boolean;
    geoFenced?: boolean;
    minText?: number;
    nonHtml?: boolean;
  };
  goldId?: string;
  notes?: string;
}

/* eslint-disable max-len */
export const CORPUS_V1_1_CANDIDATES: CorpusEntryV11[] = [
  // 1. static_html
  { id: "v11-static-example", url: "https://example.com/", bucket: "static_html", category: "random", expect: { rendered: false, minText: 20 } },
  { id: "v11-static-example-org", url: "https://example.org/", bucket: "static_html", category: "random", expect: { minText: 20 } },
  { id: "v11-static-cern", url: "https://info.cern.ch/hypertext/WWW/TheProject.html", bucket: "static_html", category: "random" },
  { id: "v11-static-mfw", url: "https://motherfuckingwebsite.com/", bucket: "static_html", category: "random" },
  { id: "v11-static-rfc", url: "https://www.rfc-editor.org/rfc/rfc2616.txt", bucket: "static_html", category: "random", expect: { nonHtml: true } },
  { id: "v11-static-iana", url: "https://www.iana.org/help/example-domains", bucket: "static_html", category: "random" },

  // 2. server_rendered_apps
  { id: "v11-srv-wiki-scraping", url: "https://en.wikipedia.org/wiki/Web_scraping", bucket: "server_rendered_apps", category: "random", goldId: "v11g-wiki-scraping" },
  { id: "v11-srv-hn", url: "https://news.ycombinator.com/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-lobsters", url: "https://lobste.rs/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-django", url: "https://www.djangoproject.com/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-rails", url: "https://rubyonrails.org/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-spring", url: "https://spring.io/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-laravel", url: "https://laravel.com/", bucket: "server_rendered_apps", category: "random" },

  // 3. react_next
  { id: "v11-react-dev", url: "https://react.dev/", bucket: "react_next", category: "random", goldId: "v11g-react" },
  { id: "v11-react-next", url: "https://nextjs.org/", bucket: "react_next", category: "random" },
  { id: "v11-react-vercel", url: "https://vercel.com/", bucket: "react_next", category: "random" },
  { id: "v11-react-remix", url: "https://remix.run/", bucket: "react_next", category: "random" },
  { id: "v11-react-gatsby", url: "https://www.gatsbyjs.com/", bucket: "react_next", category: "random" },
  { id: "v11-react-redux", url: "https://redux.js.org/", bucket: "react_next", category: "random" },
  { id: "v11-react-tailwind", url: "https://tailwindcss.com/", bucket: "react_next", category: "random" },
  { id: "v11-react-hookform", url: "https://react-hook-form.com/", bucket: "react_next", category: "random" },

  // 4. vue_nuxt
  { id: "v11-vue-js", url: "https://vuejs.org/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-nuxt", url: "https://nuxt.com/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-vite", url: "https://vitejs.dev/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-pinia", url: "https://pinia.vuejs.org/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-vuetify", url: "https://vuetifyjs.com/en/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-quasar", url: "https://quasar.dev/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-router", url: "https://router.vuejs.org/", bucket: "vue_nuxt", category: "random" },

  // 5. angular
  { id: "v11-ng-dev", url: "https://angular.dev/", bucket: "angular", category: "random" },
  { id: "v11-ng-io", url: "https://angular.io/", bucket: "angular", category: "random" },
  { id: "v11-ng-material", url: "https://material.angular.io/", bucket: "angular", category: "random" },
  { id: "v11-ng-rxjs", url: "https://rxjs.dev/", bucket: "angular", category: "random" },
  { id: "v11-ng-ngrx", url: "https://ngrx.io/", bucket: "angular", category: "random" },
  { id: "v11-ng-primeng", url: "https://primeng.org/", bucket: "angular", category: "random" },

  // 6. web_components
  { id: "v11-wc-lit", url: "https://lit.dev/", bucket: "web_components", category: "random" },
  { id: "v11-wc-stencil", url: "https://stenciljs.com/", bucket: "web_components", category: "random" },
  { id: "v11-wc-openwc", url: "https://open-wc.org/", bucket: "web_components", category: "random" },
  { id: "v11-wc-shoelace", url: "https://shoelace.style/", bucket: "web_components", category: "random" },
  { id: "v11-wc-webcomponents", url: "https://www.webcomponents.org/", bucket: "web_components", category: "random" },
  { id: "v11-wc-fast", url: "https://www.fast.design/", bucket: "web_components", category: "random" },

  // 7. js_shells
  { id: "v11-jss-quotes-js", url: "https://quotes.toscrape.com/js/", bucket: "js_shells", category: "random", expect: { rendered: true, minText: 500 }, goldId: "v11g-quotes-js" },
  { id: "v11-jss-datatables-ajax", url: "https://datatables.net/examples/data_sources/ajax.html", bucket: "js_shells", category: "random", expect: { rendered: true, wantTable: true } },

  // 8. infinite_scroll
  { id: "v11-inf-webscraper", url: "https://webscraper.io/test-sites/e-commerce/scroll", bucket: "infinite_scroll", category: "random", expect: { rendered: true } },
  { id: "v11-inf-quotes-scroll", url: "https://quotes.toscrape.com/scroll", bucket: "infinite_scroll", category: "random", expect: { rendered: true } },

  // 9. paginated_lists
  { id: "v11-pag-books", url: "https://books.toscrape.com/", bucket: "paginated_lists", category: "random", goldId: "v11g-books" },
  { id: "v11-pag-books-p2", url: "https://books.toscrape.com/catalogue/page-2.html", bucket: "paginated_lists", category: "random" },
  { id: "v11-pag-quotes-p2", url: "https://quotes.toscrape.com/page/2/", bucket: "paginated_lists", category: "random" },
  { id: "v11-pag-hn-p2", url: "https://news.ycombinator.com/news?p=2", bucket: "paginated_lists", category: "random" },
  { id: "v11-pag-scrapethis", url: "https://www.scrapethissite.com/pages/forms/?page_num=2", bucket: "paginated_lists", category: "random" },

  // 10. tables_directories
  { id: "v11-tab-wiki-gdp", url: "https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)", bucket: "tables_directories", category: "random", expect: { wantTable: true }, goldId: "v11g-wiki-gdp" },
  { id: "v11-tab-wiki-companies", url: "https://en.wikipedia.org/wiki/List_of_largest_companies_by_revenue", bucket: "tables_directories", category: "random", expect: { wantTable: true } },
  { id: "v11-tab-w3schools", url: "https://www.w3schools.com/html/html_tables.asp", bucket: "tables_directories", category: "random", expect: { wantTable: true } },
  { id: "v11-tab-webscraper", url: "https://webscraper.io/test-sites/tables", bucket: "tables_directories", category: "random", expect: { wantTable: true } },
  { id: "v11-tab-scrapethis", url: "https://www.scrapethissite.com/pages/simple/", bucket: "tables_directories", category: "random", goldId: "v11g-scrapethis" },
  { id: "v11-tab-worldometers", url: "https://www.worldometers.info/world-population/population-by-country/", bucket: "tables_directories", category: "random", expect: { wantTable: true } },

  // 11. json_xml_text
  { id: "v11-json-httpbingo", url: "https://httpbingo.org/json", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-json-jsonplaceholder", url: "https://jsonplaceholder.typicode.com/posts", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-json-restcountries", url: "https://restcountries.com/v3.1/all?fields=name,capital", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-json-github-api", url: "https://api.github.com/repos/firecrawl/firecrawl", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-xml-httpbingo", url: "https://httpbingo.org/xml", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-rss-nasa", url: "https://www.nasa.gov/feed/", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-text-httpbingo", url: "https://httpbingo.org/robots.txt", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },

  // 12. redirects_canonical
  { id: "v11-red-2hop", url: "https://httpbingo.org/redirect/2", bucket: "redirects_canonical", category: "random" },
  { id: "v11-red-abs3", url: "https://httpbingo.org/absolute-redirect/3", bucket: "redirects_canonical", category: "random" },
  { id: "v11-red-to", url: "https://httpbingo.org/redirect-to?url=https%3A%2F%2Fexample.com%2F&status_code=302", bucket: "redirects_canonical", category: "random" },
  { id: "v11-red-http-github", url: "http://github.com/", bucket: "redirects_canonical", category: "random", notes: "http→https + host canonical" },
  { id: "v11-red-wikipedia-portal", url: "https://wikipedia.org/", bucket: "redirects_canonical", category: "random" },
  { id: "v11-red-httpbin-abs", url: "https://httpbingo.org/relative-redirect/2", bucket: "redirects_canonical", category: "random" },

  // 13. pdf (validated live)
  { id: "v11-pdf-pdfobject", url: "https://pdfobject.com/pdf/sample.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted", minText: 200 }, goldId: "v11g-pdf-sample" },
  { id: "v11-pdf-africau", url: "https://africau.edu/images/default/sample.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted", minText: 200 } },
  { id: "v11-pdf-orimi", url: "https://www.orimi.com/pdf-test.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted" } },
  { id: "v11-pdf-adobe", url: "https://www.adobe.com/support/products/enterprise/knowledgecenter/media/c4611_sample_explain.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted", minText: 500 } },
  { id: "v11-pdf-unec", url: "https://unec.edu.az/application/uploads/2014/12/pdf-sample.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted" } },
  { id: "v11-pdf-irs-w9", url: "https://www.irs.gov/pub/irs-pdf/fw9.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted", minText: 500 } },

  // 14. docx (validated live)
  { id: "v11-docx-calibre", url: "https://calibre-ebook.com/downloads/demos/demo.docx", bucket: "docx", category: "random", expect: { documentStatus: "text_extracted", minText: 500 }, goldId: "v11g-docx" },
  { id: "v11-docx-filesamples", url: "https://filesamples.com/samples/document/docx/sample3.docx", bucket: "docx", category: "random", expect: { documentStatus: "text_extracted" } },

  // 15. xlsx_csv (validated live; may be unsupported → classified honestly)
  { id: "v11-xlsx-filesamples", url: "https://filesamples.com/samples/document/xlsx/sample3.xlsx", bucket: "xlsx_csv", category: "random", expect: { nonHtml: true } },
  { id: "v11-csv-datahub", url: "https://raw.githubusercontent.com/datasets/country-list/master/data.csv", bucket: "xlsx_csv", category: "random", expect: { nonHtml: true } },
  { id: "v11-csv-w3c", url: "https://people.sc.fsu.edu/~jburkardt/data/csv/airtravel.csv", bucket: "xlsx_csv", category: "random", expect: { nonHtml: true } },

  // 16. multilingual_arabic
  { id: "v11-ar-bbc", url: "https://www.bbc.com/arabic", bucket: "multilingual_arabic", category: "random", goldId: "v11g-bbc-arabic" },
  { id: "v11-ar-aljazeera", url: "https://www.aljazeera.net/", bucket: "multilingual_arabic", category: "random" },
  { id: "v11-ar-wikipedia", url: "https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D8%B0%D9%83%D8%A7%D8%A1_%D8%A7%D9%84%D8%A7%D8%B5%D8%B7%D9%86%D8%A7%D8%B9%D9%8A", bucket: "multilingual_arabic", category: "random", goldId: "v11g-ar-wiki" },
  { id: "v11-ar-uae", url: "https://u.ae/ar", bucket: "multilingual_arabic", category: "gulf", notes: "corrected path (v1.0.0 used dead /ar-ae)" },
  { id: "v11-ar-aawsat", url: "https://aawsat.com/", bucket: "multilingual_arabic", category: "random" },

  // 17. multilingual_cjk
  { id: "v11-cjk-zh-wiki", url: "https://zh.wikipedia.org/wiki/%E7%B6%B2%E9%A0%81%E6%8A%93%E5%8F%96", bucket: "multilingual_cjk", category: "random", goldId: "v11g-zh-wiki", notes: "corrected zh title (v1.0.0 used dead one)" },
  { id: "v11-cjk-ja-wiki", url: "https://ja.wikipedia.org/wiki/%E3%82%A6%E3%82%A7%E3%83%96%E3%82%B9%E3%82%AF%E3%83%AC%E3%82%A4%E3%83%94%E3%83%B3%E3%82%B0", bucket: "multilingual_cjk", category: "random" },
  { id: "v11-cjk-japan-go", url: "https://www.japan.go.jp/", bucket: "multilingual_cjk", category: "random" },
  { id: "v11-cjk-ko-wiki", url: "https://ko.wikipedia.org/wiki/%EC%9C%84%ED%82%A4%EB%B0%B1%EA%B3%BC", bucket: "multilingual_cjk", category: "random" },
  { id: "v11-cjk-asahi", url: "https://www.asahi.com/", bucket: "multilingual_cjk", category: "random" },

  // 18. malformed_noisy
  { id: "v11-noisy-forbes", url: "https://www.forbes.com/", bucket: "malformed_noisy", category: "random" },
  { id: "v11-noisy-spiegel", url: "https://www.spiegel.de/", bucket: "malformed_noisy", category: "random" },
  { id: "v11-noisy-cnn", url: "https://edition.cnn.com/", bucket: "malformed_noisy", category: "random" },
  { id: "v11-noisy-dailymail", url: "https://www.dailymail.co.uk/home/index.html", bucket: "malformed_noisy", category: "random" },
  { id: "v11-noisy-archive-old", url: "https://web.archive.org/web/20000815052826/http://www.google.com/", bucket: "malformed_noisy", category: "random" },

  // 19. news_articles
  { id: "v11-news-bbc", url: "https://www.bbc.com/news", bucket: "news_articles", category: "random" },
  { id: "v11-news-guardian", url: "https://www.theguardian.com/international", bucket: "news_articles", category: "random" },
  { id: "v11-news-apnews", url: "https://apnews.com/", bucket: "news_articles", category: "random" },
  { id: "v11-news-arstechnica", url: "https://arstechnica.com/", bucket: "news_articles", category: "random" },
  { id: "v11-news-npr", url: "https://www.npr.org/", bucket: "news_articles", category: "random" },
  { id: "v11-news-wiki-article", url: "https://en.wikipedia.org/wiki/Internet", bucket: "news_articles", category: "random", goldId: "v11g-wiki-internet" },
  { id: "v11-news-aljazeera-en", url: "https://www.aljazeera.com/news/", bucket: "news_articles", category: "random" },

  // 20. ecommerce_product
  { id: "v11-ec-books-detail", url: "https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html", bucket: "ecommerce_product", category: "random", goldId: "v11g-book-detail" },
  { id: "v11-ec-webscraper-allinone", url: "https://webscraper.io/test-sites/e-commerce/allinone", bucket: "ecommerce_product", category: "random" },
  { id: "v11-ec-amazon", url: "https://www.amazon.com/dp/1491985577", bucket: "ecommerce_product", category: "random", notes: "heavy JS + bot friction" },

  // 21. documentation_sites
  { id: "v11-doc-mdn", url: "https://developer.mozilla.org/en-US/", bucket: "documentation_sites", category: "random", goldId: "v11g-mdn" },
  { id: "v11-doc-python", url: "https://docs.python.org/3/", bucket: "documentation_sites", category: "random", goldId: "v11g-python" },
  { id: "v11-doc-node", url: "https://nodejs.org/en/docs", bucket: "documentation_sites", category: "random" },
  { id: "v11-doc-go", url: "https://go.dev/doc/", bucket: "documentation_sites", category: "random" },
  { id: "v11-doc-postgres", url: "https://www.postgresql.org/docs/", bucket: "documentation_sites", category: "random" },
  { id: "v11-doc-k8s", url: "https://kubernetes.io/docs/home/", bucket: "documentation_sites", category: "random" },
  { id: "v11-doc-docker", url: "https://docs.docker.com/", bucket: "documentation_sites", category: "random" },
  { id: "v11-doc-rust", url: "https://doc.rust-lang.org/book/", bucket: "documentation_sites", category: "random" },

  // 22. gov_public_sector
  { id: "v11-gov-uk", url: "https://www.gov.uk/", bucket: "gov_public_sector", category: "random" },
  { id: "v11-gov-usa", url: "https://www.usa.gov/", bucket: "gov_public_sector", category: "random" },
  { id: "v11-gov-europa", url: "https://european-union.europa.eu/index_en", bucket: "gov_public_sector", category: "random" },
  { id: "v11-gov-datagov", url: "https://data.gov/", bucket: "gov_public_sector", category: "random" },
  { id: "v11-gov-ted", url: "https://ted.europa.eu/en/", bucket: "gov_public_sector", category: "procurement" },
  { id: "v11-gov-sam", url: "https://sam.gov/", bucket: "gov_public_sector", category: "procurement" },

  // 23. rate_limited_public
  { id: "v11-rl-pypi-requests", url: "https://pypi.org/project/requests/", bucket: "rate_limited_public", category: "random" },
  { id: "v11-rl-crates", url: "https://crates.io/crates/serde", bucket: "rate_limited_public", category: "random" },
  { id: "v11-rl-so", url: "https://stackoverflow.com/questions", bucket: "rate_limited_public", category: "random" },
  { id: "v11-rl-github-repo", url: "https://github.com/firecrawl/firecrawl", bucket: "rate_limited_public", category: "random" },
  { id: "v11-rl-hn-item", url: "https://news.ycombinator.com/item?id=1", bucket: "rate_limited_public", category: "random" },

  // 24. challenge_walls (challenge is the EXPECTED, correct outcome for detection)
  { id: "v11-wall-etimad", url: "https://tenders.etimad.sa/Tender/AllTendersForVisitor", bucket: "challenge_walls", category: "gulf", expect: { isChallenge: true }, goldId: "v11g-etimad" },
  { id: "v11-wall-g2", url: "https://www.g2.com/", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },
  { id: "v11-wall-nseindia", url: "https://www.nseindia.com/", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },
  { id: "v11-wall-indeed", url: "https://www.indeed.com/", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },
  { id: "v11-wall-glassdoor", url: "https://www.glassdoor.com/index.htm", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },
  { id: "v11-wall-zillow", url: "https://www.zillow.com/", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },
  { id: "v11-wall-crunchbase", url: "https://www.crunchbase.com/", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },

  // 25. minimal_empty
  { id: "v11-min-status200", url: "https://httpbingo.org/status/200", bucket: "minimal_empty", category: "random", expect: { minText: 0 } },
  { id: "v11-min-html", url: "https://httpbingo.org/html", bucket: "minimal_empty", category: "random" },
  { id: "v11-min-base64", url: "https://httpbingo.org/base64/SGVsbG8gSGVybWVz", bucket: "minimal_empty", category: "random", expect: { nonHtml: true }, notes: "decodes to a short plaintext string" },
  { id: "v11-min-utf8", url: "https://httpbingo.org/encoding/utf8", bucket: "minimal_empty", category: "random" },
  { id: "v11-min-uuid", url: "https://httpbingo.org/uuid", bucket: "minimal_empty", category: "random", expect: { nonHtml: true } },
  { id: "v11-min-headers", url: "https://httpbingo.org/headers", bucket: "minimal_empty", category: "random", expect: { nonHtml: true } },

  // ── expansion batch (to clear ≥200 usable after health attrition) ──
  // static_html
  { id: "v11-static-sqlite", url: "https://www.sqlite.org/index.html", bucket: "static_html", category: "random" },
  { id: "v11-static-curl", url: "https://curl.se/", bucket: "static_html", category: "random" },
  { id: "v11-static-openssl", url: "https://www.openssl.org/", bucket: "static_html", category: "random" },
  { id: "v11-static-kernel", url: "https://www.kernel.org/", bucket: "static_html", category: "random" },
  { id: "v11-static-nginx", url: "https://nginx.org/en/", bucket: "static_html", category: "random" },
  { id: "v11-static-apache", url: "https://httpd.apache.org/", bucket: "static_html", category: "random" },
  // server_rendered_apps
  { id: "v11-srv-flask", url: "https://flask.palletsprojects.com/en/stable/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-express", url: "https://expressjs.com/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-wordpress", url: "https://wordpress.org/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-drupal", url: "https://www.drupal.org/", bucket: "server_rendered_apps", category: "random" },
  { id: "v11-srv-gutenberg", url: "https://www.gutenberg.org/", bucket: "server_rendered_apps", category: "random" },
  // react_next
  { id: "v11-react-router", url: "https://reactrouter.com/", bucket: "react_next", category: "random" },
  { id: "v11-react-mui", url: "https://mui.com/", bucket: "react_next", category: "random" },
  { id: "v11-react-chakra", url: "https://chakra-ui.com/", bucket: "react_next", category: "random" },
  { id: "v11-react-storybook", url: "https://storybook.js.org/", bucket: "react_next", category: "random" },
  { id: "v11-react-ant", url: "https://ant.design/", bucket: "react_next", category: "random" },
  // vue_nuxt
  { id: "v11-vue-vueuse", url: "https://vueuse.org/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-primevue", url: "https://primevue.org/", bucket: "vue_nuxt", category: "random" },
  { id: "v11-vue-element", url: "https://element-plus.org/en-US/", bucket: "vue_nuxt", category: "random" },
  // angular
  { id: "v11-ng-nest", url: "https://nestjs.com/", bucket: "angular", category: "random" },
  { id: "v11-ng-ionic", url: "https://ionicframework.com/", bucket: "angular", category: "random" },
  { id: "v11-ng-nx", url: "https://nx.dev/", bucket: "angular", category: "random" },
  { id: "v11-ng-analog", url: "https://analogjs.org/", bucket: "angular", category: "random" },
  // web_components
  { id: "v11-wc-vaadin", url: "https://vaadin.com/", bucket: "web_components", category: "random" },
  { id: "v11-wc-mdn-wc", url: "https://developer.mozilla.org/en-US/docs/Web/API/Web_components", bucket: "web_components", category: "random" },
  { id: "v11-wc-ionic-io", url: "https://ionic.io/", bucket: "web_components", category: "random" },
  { id: "v11-wc-microsoft-fast", url: "https://microsoft.github.io/fast/", bucket: "web_components", category: "random" },
  // js_shells
  { id: "v11-jss-excalidraw", url: "https://excalidraw.com/", bucket: "js_shells", category: "random", expect: { rendered: true } },
  { id: "v11-jss-webscraper-ajax", url: "https://webscraper.io/test-sites/e-commerce/ajax", bucket: "js_shells", category: "random", expect: { rendered: true } },
  { id: "v11-jss-scrapethis-ajax", url: "https://www.scrapethissite.com/pages/ajax-javascript/", bucket: "js_shells", category: "random", expect: { rendered: true } },
  // infinite_scroll
  { id: "v11-inf-scrapingcourse", url: "https://www.scrapingcourse.com/infinite-scrolling", bucket: "infinite_scroll", category: "random", expect: { rendered: true } },
  { id: "v11-inf-webscraper-more", url: "https://webscraper.io/test-sites/e-commerce/more", bucket: "infinite_scroll", category: "random", expect: { rendered: true } },
  // paginated_lists
  { id: "v11-pag-scrapethis-pages", url: "https://www.scrapethissite.com/pages/", bucket: "paginated_lists", category: "random" },
  { id: "v11-pag-books-p3", url: "https://books.toscrape.com/catalogue/page-3.html", bucket: "paginated_lists", category: "random" },
  { id: "v11-pag-wiki-allpages", url: "https://en.wikipedia.org/wiki/Special:AllPages", bucket: "paginated_lists", category: "random" },
  // tables_directories
  { id: "v11-tab-wiki-states", url: "https://en.wikipedia.org/wiki/List_of_sovereign_states", bucket: "tables_directories", category: "random", expect: { wantTable: true } },
  { id: "v11-tab-wiki-browsers", url: "https://en.wikipedia.org/wiki/Comparison_of_web_browsers", bucket: "tables_directories", category: "random", expect: { wantTable: true } },
  // json_xml_text
  { id: "v11-json-pokeapi", url: "https://pokeapi.co/api/v2/pokemon/ditto", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-json-joke", url: "https://official-joke-api.appspot.com/random_joke", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-xml-w3schools", url: "https://www.w3schools.com/xml/note.xml", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-rss-hnrss", url: "https://hnrss.org/frontpage", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  { id: "v11-rss-bbc", url: "https://feeds.bbci.co.uk/news/rss.xml", bucket: "json_xml_text", category: "random", expect: { nonHtml: true } },
  // redirects_canonical
  { id: "v11-red-301", url: "https://httpbingo.org/status/301", bucket: "redirects_canonical", category: "random" },
  { id: "v11-red-relative", url: "https://httpbingo.org/relative-redirect/3", bucket: "redirects_canonical", category: "random" },
  // pdf (curl-verified live)
  { id: "v11-pdf-css4-somato", url: "https://css4.pub/2015/textbook/somatosensory.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted", minText: 500 } },
  { id: "v11-pdf-antenna", url: "https://www.antennahouse.com/hubfs/xsl-fo-sample/pdf/basic-link-1.pdf", bucket: "pdf", category: "random", expect: { documentStatus: "text_extracted" } },
  // docx (curl-verified live)
  { id: "v11-docx-filesamples-1", url: "https://filesamples.com/samples/document/docx/sample1.docx", bucket: "docx", category: "random", expect: { documentStatus: "text_extracted" } },
  { id: "v11-docx-filesamples-2", url: "https://filesamples.com/samples/document/docx/sample2.docx", bucket: "docx", category: "random", expect: { documentStatus: "text_extracted" } },
  // xlsx_csv (curl-verified live)
  { id: "v11-csv-titanic", url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/titanic.csv", bucket: "xlsx_csv", category: "random", expect: { nonHtml: true } },
  { id: "v11-xlsx-filesamples-1", url: "https://filesamples.com/samples/document/xlsx/sample1.xlsx", bucket: "xlsx_csv", category: "random", expect: { nonHtml: true } },
  // multilingual_arabic
  { id: "v11-ar-skynews", url: "https://www.skynewsarabia.com/", bucket: "multilingual_arabic", category: "random" },
  { id: "v11-ar-cnn", url: "https://arabic.cnn.com/", bucket: "multilingual_arabic", category: "random" },
  // multilingual_cjk
  { id: "v11-cjk-peoplecn", url: "https://www.people.com.cn/", bucket: "multilingual_cjk", category: "random" },
  { id: "v11-cjk-yahoojp", url: "https://www.yahoo.co.jp/", bucket: "multilingual_cjk", category: "random" },
  { id: "v11-cjk-naver", url: "https://www.naver.com/", bucket: "multilingual_cjk", category: "random" },
  // malformed_noisy
  { id: "v11-noisy-nypost", url: "https://nypost.com/", bucket: "malformed_noisy", category: "random" },
  { id: "v11-noisy-bild", url: "https://www.bild.de/", bucket: "malformed_noisy", category: "random" },
  // news_articles
  { id: "v11-news-verge", url: "https://www.theverge.com/", bucket: "news_articles", category: "random" },
  { id: "v11-news-techcrunch", url: "https://techcrunch.com/", bucket: "news_articles", category: "random" },
  { id: "v11-news-bbc-uk", url: "https://www.bbc.co.uk/news", bucket: "news_articles", category: "random" },
  // ecommerce_product
  { id: "v11-ec-webscraper-static", url: "https://webscraper.io/test-sites/e-commerce/static", bucket: "ecommerce_product", category: "random" },
  { id: "v11-ec-scrapeme", url: "https://scrapeme.live/shop/", bucket: "ecommerce_product", category: "random" },
  { id: "v11-ec-scrapingcourse", url: "https://www.scrapingcourse.com/ecommerce/", bucket: "ecommerce_product", category: "random" },
  // documentation_sites
  { id: "v11-doc-ts", url: "https://www.typescriptlang.org/docs/", bucket: "documentation_sites", category: "random" },
  { id: "v11-doc-webpack", url: "https://webpack.js.org/concepts/", bucket: "documentation_sites", category: "random" },
  { id: "v11-doc-reactnative", url: "https://reactnative.dev/", bucket: "documentation_sites", category: "random" },
  // gov_public_sector
  { id: "v11-gov-whitehouse", url: "https://www.whitehouse.gov/", bucket: "gov_public_sector", category: "random" },
  { id: "v11-gov-govinfo", url: "https://www.govinfo.gov/", bucket: "gov_public_sector", category: "random" },
  { id: "v11-gov-europa-home", url: "https://europa.eu/european-union/index_en", bucket: "gov_public_sector", category: "random" },
  { id: "v11-gov-ecfr", url: "https://www.ecfr.gov/", bucket: "gov_public_sector", category: "random" },
  // rate_limited_public
  { id: "v11-rl-gitlab", url: "https://gitlab.com/explore", bucket: "rate_limited_public", category: "random" },
  { id: "v11-rl-readthedocs", url: "https://readthedocs.org/", bucket: "rate_limited_public", category: "random" },
  { id: "v11-rl-dockerhub", url: "https://hub.docker.com/", bucket: "rate_limited_public", category: "random" },
  // challenge_walls
  { id: "v11-wall-similarweb", url: "https://www.similarweb.com/", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },
  { id: "v11-wall-yelp", url: "https://www.yelp.com/", bucket: "challenge_walls", category: "random", expect: { isChallenge: true } },
];
/* eslint-enable max-len */

/**
 * The curated v1.1.0 corpus as the h2h runner's CorpusEntry shape. Structurally
 * compatible (bucket is a string at runtime; `nonHtml` is an extra hint the
 * scorer ignores). This IS the frozen v1.1.0 list — bump the version on any edit.
 */
export function corpusV11Entries(): Array<{ id: string; url: string; bucket: string; category: CategoryV11; expect?: CorpusEntryV11["expect"]; goldId?: string; notes?: string }> {
  return CORPUS_V1_1_CANDIDATES;
}

export function candidateStats() {
  const byBucket: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  for (const e of CORPUS_V1_1_CANDIDATES) {
    byBucket[e.bucket] = (byBucket[e.bucket] ?? 0) + 1;
    byCategory[e.category] = (byCategory[e.category] ?? 0) + 1;
  }
  return { total: CORPUS_V1_1_CANDIDATES.length, byBucket, byCategory };
}
