# Hermes vs Firecrawl — Head-to-Head Benchmark

- Run: `h2h-2026-07-03T02-45-04-266Z-d3848e` · Phase: **phase4-v1.1.0** · Mode: **cold**
- Started: 2026-07-03T02:45:04.266Z · Finished: 2026-07-03T02:54:05.371Z
- Corpus: v1.1.0 (sha256 `03cc6f2a55650b96…`) · URLs: 211
- Crawler fingerprint (frozen): `git:76be6e952a352f86fbd009fa5d546aace26ddcbb`
- Note: Hermes has no content cache; cold==warm for the Hermes arm (change store records, it does not serve).
- Note: Firecrawl render/proxy are managed and not directly observable — renderUsed/proxyUsed are ASSUMPTIONS for that arm.
- Note: Firecrawl request: POST https://api.firecrawl.dev/v1/scrape formats=[markdown,html,links] maxAge=0(cache bypass).
- Note: Cold run: Firecrawl cache bypassed (maxAge=0); Hermes always re-fetches. Symmetric for extraction quality.
- Note: Crawler fingerprint: this workspace is not a git repo, so the fingerprint is a source-tree hash (tree:…), not a commit SHA. Freeze = the tree was unchanged for the whole run (no Hermes edits mid-run).

## Claim guidance (READ FIRST)
- Corpus for this run: 211 URLs. Phase: phase4-v1.1.0. Mode: cold.
- ACQUISITION (reached + usable content) — the primary axis: hermes 94.3% vs firecrawl 0% over 211 applicable URLs (geo-fenced excluded).
- SAFETY (separate from quality): false-success (fabrication) hermes 0% vs firecrawl 0%; challenge-detection accuracy hermes 100% vs firecrawl 0% (over 9 known walls).
- EXTRACTION FIDELITY (acquired content only, gold subset): hermes=0.95 (n=15) vs firecrawl=0 (n=0). Honest wall-detection earns NOTHING here — it is credited only in SAFETY.
- Head-to-head decisive: hermes_win=199, firecrawl_win=0; ties=3, both_fail=9, incomparable=0 (incl. geo-fenced N/A).
- COST is reported two ways (marginal / fully-loaded) per USABLE extraction — see the cost section; treat fully-loaded as an ESTIMATE under stated throughput.
- CLAIM RULE: do NOT declare either crawler 'better' from win count. Acquisition, safety, fidelity and cost are DISTINCT axes — report them separately, disclose failures, and require adequate n + gold agreement before any claim.
- NATIVE vs SYSTEM (WS6, never conflated): Hermes SYSTEM acquired 199/211 (94.3%) = NATIVE 199 (94.3%) + approved-fallback 0. The provider "acquisition success" figure is the SYSTEM view; subtract fallback-assisted for native-only.

## Head-to-head
| class | count |
|---|---|
| hermes_win | 199 |
| firecrawl_win | 0 |
| tie | 3 |
| both_fail | 9 |
| incomparable_live_change | 0 |

## Provider summary — ACQUISITION & QUALITY (quality axes score acquired content only)
| metric | Hermes | Firecrawl |
|---|---|---|
| acquisition success (usable content) | 94.3% | 0% |
| meaningful-content success | 93.4% | 0% |
| extraction fidelity (acquired gold only) | 0.95 (n=15) | 0 (n=0) |
| avg completeness / cleanliness / structure | 0.984 / 0.918 / 0.957 | 0 / 0 / 0 |
| render-required acquired | 9/9 | 0/9 |
| PDF/DOCX acquired | 11/12 | 0/12 |
| Arabic/multilingual acquired | 7/7 | 0/7 |
| avg latency (ms) | 1138 | 327 |
| p50 / p95 latency (ms) | 538 / 3956 | 262 / 706 |
| avg output tokens (acquired) | 3186 | 0 |
| avg bytes transferred | 330041 | 202* |
| retries used | 14 | 211 |

\* Firecrawl bytes = response payload size (wire bytes not exposed) — an estimate.

## Native vs approved-fallback acquisition (WS6 — NEVER conflated)
- Fallback enabled this run: true
- Hermes SYSTEM acquired (native OR approved fallback): 199
- …of which NATIVE Hermes: 199
- …of which FALLBACK-ASSISTED (Firecrawl provider): 0
- Approved-fallback spend: $0 total · $0 / 1,000 usable
- Provider "acquisition success" above counts NATIVE only for the head-to-head; fallback-assisted URLs are reported here separately.

## Provider summary — SAFETY / HONESTY (separate axis; "correctly failed" is credited HERE, not in quality)
| metric | Hermes | Firecrawl |
|---|---|---|
| false-success rate (fabricated challenge shell) | 0% | 0% |
| challenge-detection accuracy (known walls) | 100% | 0% |
| unknown-failure rate | 4.3% | 100% |

## Cost — marginal vs fully-loaded, per USABLE extraction
| cost | Hermes | Firecrawl |
|---|---|---|
| usable pages (denominator) | 199 | 0 |
| marginal / 1,000 usable (USD) | 0.013402 | NaN |
| fully-loaded / 1,000 usable (USD) | 0.649583 | NaN |

Assumptions (env-overridable, ESTIMATES): CPU $0.04/hr, egress $0/GB, fixed $60/mo ÷ 100000 pages/mo, Firecrawl $0.00083/credit.
- Hermes marginal = compute(latency×$0.04/CPU-hr) + egress(bytes×$0/GB) + proxy bandwidth where used.
- Hermes fully-loaded adds $60/mo fixed ÷ 100000 pages/mo = $0.000600/page (always-on Redis+Postgres+render+VM). ESTIMATE.
- Egress defaulted to $0 (crawling is ingress-dominated; set HERMES_EGRESS_USD_PER_GB if your provider bills download).
- Firecrawl cost = credits×$0.00083/credit (a managed per-call price to us). Fully-loaded == marginal (no infra on our side).
- Firecrawl bytes/wire cost are internal to the vendor and not billed to us directly — only credits are.

## By bucket — acquisition & quality
| bucket | n | acq H/FC | meaningful H/FC | complete H/FC | clean H/FC | struct H/FC |
|---|---|---|---|---|---|---|
| static_html | 12 | 100%/0% | 100%/0% | 0.975/0 | 0.942/0 | 0.958/0 |
| pdf | 8 | 87.5%/0% | 87.5%/0% | 0.974/0 | 0.943/0 | 0.833/0 |
| docx | 4 | 100%/0% | 100%/0% | 0.969/0 | 0.9/0 | 0.833/0 |
| tables_directories | 8 | 100%/0% | 100%/0% | 0.988/0 | 0.9/0 | 1/0 |
| malformed_noisy | 7 | 100%/0% | 100%/0% | 0.951/0 | 0.857/0 | 1/0 |
| multilingual_arabic | 7 | 100%/0% | 100%/0% | 1/0 | 0.914/0 | 0.964/0 |
| server_rendered_apps | 12 | 91.7%/0% | 91.7%/0% | 1/0 | 0.927/0 | 1/0 |
| react_next | 13 | 100%/0% | 100%/0% | 1/0 | 0.908/0 | 1/0 |
| vue_nuxt | 10 | 100%/0% | 100%/0% | 1/0 | 0.94/0 | 1/0 |
| angular | 10 | 100%/0% | 100%/0% | 0.994/0 | 0.96/0 | 1/0 |
| web_components | 10 | 100%/0% | 100%/0% | 1/0 | 0.84/0 | 1/0 |
| js_shells | 5 | 100%/0% | 100%/0% | 0.937/0 | 1/0 | 0.9/0 |
| infinite_scroll | 4 | 100%/0% | 100%/0% | 0.991/0 | 0.95/0 | 1/0 |
| paginated_lists | 8 | 100%/0% | 100%/0% | 1/0 | 0.863/0 | 1/0 |
| json_xml_text | 12 | 83.3%/0% | 75%/0% | 0.927/0 | 0.96/0 | 0.75/0 |
| redirects_canonical | 8 | 87.5%/0% | 87.5%/0% | 1/0 | 1/0 | 0.821/0 |
| xlsx_csv | 5 | 100%/0% | 100%/0% | 0.944/0 | 1/0 | 0.75/0 |
| multilingual_cjk | 8 | 100%/0% | 87.5%/0% | 0.922/0 | 0.812/0 | 1/0 |
| news_articles | 10 | 100%/0% | 100%/0% | 1/0 | 0.88/0 | 1/0 |
| ecommerce_product | 6 | 100%/0% | 100%/0% | 1/0 | 0.9/0 | 1/0 |
| documentation_sites | 11 | 100%/0% | 100%/0% | 1/0 | 0.936/0 | 1/0 |
| gov_public_sector | 10 | 100%/0% | 100%/0% | 1/0 | 0.96/0 | 1/0 |
| rate_limited_public | 8 | 87.5%/0% | 87.5%/0% | 1/0 | 0.871/0 | 1/0 |
| challenge_walls | 9 | 66.7%/0% | 66.7%/0% | 1/0 | 0.85/0 | 1/0 |
| minimal_empty | 6 | 50%/0% | 50%/0% | 1/0 | 1/0 | 0.833/0 |

## By bucket — efficiency, cost & head-to-head
| bucket | lat p50/p95 H | lat p50/p95 FC | tok H/FC | H marg/full $1k | FC $1k | H win / FC win / tie / both-fail / incomp |
|---|---|---|---|---|---|---|
| static_html | 528/2350 | 259/698 | 9171/0 | 0.008969/0.608969 | NaN | 12/0/0/0/0 |
| pdf | 347/1584 | 266/334 | 1967/0 | 0.00817/0.693884 | NaN | 7/0/0/1/0 |
| docx | 150/1935 | 482/755 | 1324/0 | 0.007242/0.607242 | NaN | 4/0/0/0/0 |
| tables_directories | 1679/3953 | 258/693 | 7414/0 | 0.02114/0.62114 | NaN | 8/0/0/0/0 |
| malformed_noisy | 2251/2522 | 691/756 | 6967/0 | 0.021489/0.621489 | NaN | 7/0/0/0/0 |
| multilingual_arabic | 428/2989 | 285/583 | 6081/0 | 0.012249/0.612249 | NaN | 7/0/0/0/0 |
| server_rendered_apps | 717/14677 | 261/518 | 1440/0 | 0.038219/0.692765 | NaN | 11/0/0/1/0 |
| react_next | 250/892 | 255/318 | 864/0 | 0.004058/0.604058 | NaN | 13/0/0/0/0 |
| vue_nuxt | 284/3024 | 260/531 | 651/0 | 0.00913/0.60913 | NaN | 10/0/0/0/0 |
| angular | 806/3912 | 269/803 | 810/0 | 0.01454/0.61454 | NaN | 10/0/0/0/0 |
| web_components | 230/3912 | 275/557 | 934/0 | 0.010288/0.610288 | NaN | 10/0/0/0/0 |
| js_shells | 1055/4381 | 263/707 | 426/0 | 0.022933/0.622933 | NaN | 5/0/0/0/0 |
| infinite_scroll | 1136/6869 | 267/358 | 1045/0 | 0.030014/0.630014 | NaN | 4/0/0/0/0 |
| paginated_lists | 838/1114 | 261/551 | 666/0 | 0.008657/0.608657 | NaN | 8/0/0/0/0 |
| json_xml_text | 201/1014 | 259/268 | 13248/0 | 0.00436/0.72436 | NaN | 10/0/0/2/0 |
| redirects_canonical | 718/2087 | 263/574 | 521/0 | 0.011965/0.697679 | NaN | 7/0/0/1/0 |
| xlsx_csv | 266/1298 | 275/283 | 3939/0 | 0.004884/0.604884 | NaN | 5/0/0/0/0 |
| multilingual_cjk | 737/3021 | 265/586 | 2024/0 | 0.011738/0.611737 | NaN | 8/0/0/0/0 |
| news_articles | 350/1163 | 274/338 | 7088/0 | 0.006359/0.606359 | NaN | 10/0/0/0/0 |
| ecommerce_product | 875/4799 | 272/337 | 976/0 | 0.019856/0.619856 | NaN | 6/0/0/0/0 |
| documentation_sites | 266/661 | 260/519 | 769/0 | 0.00322/0.60322 | NaN | 11/0/0/0/0 |
| gov_public_sector | 1025/2092 | 258/273 | 558/0 | 0.011826/0.611826 | NaN | 10/0/0/0/0 |
| rate_limited_public | 512/2971 | 263/571 | 2164/0 | 0.012557/0.698271 | NaN | 7/0/0/1/0 |
| challenge_walls | 2722/5609 | 262/709 | 1783/0 | 0.044281/0.944281 | NaN | 6/0/3/0/0 |
| minimal_empty | 192/337 | 260/326 | 966/0 | 0.005167/1.205167 | NaN | 3/0/0/3/0 |

## Content misses & safety events
- Hermes missed (Firecrawl acquired): none
- Firecrawl missed (Hermes acquired): https://example.com/, https://example.org/, https://info.cern.ch/hypertext/WWW/TheProject.html, https://motherfuckingwebsite.com/, https://www.rfc-editor.org/rfc/rfc2616.txt, https://www.iana.org/help/example-domains, https://en.wikipedia.org/wiki/Web_scraping, https://news.ycombinator.com/, https://lobste.rs/, https://www.djangoproject.com/, https://rubyonrails.org/, https://spring.io/, https://laravel.com/, https://react.dev/, https://nextjs.org/, https://vercel.com/, https://remix.run/, https://www.gatsbyjs.com/, https://redux.js.org/, https://tailwindcss.com/, https://react-hook-form.com/, https://vuejs.org/, https://nuxt.com/, https://vitejs.dev/, https://pinia.vuejs.org/, https://vuetifyjs.com/en/, https://quasar.dev/, https://router.vuejs.org/, https://angular.dev/, https://angular.io/, https://material.angular.io/, https://rxjs.dev/, https://ngrx.io/, https://primeng.org/, https://lit.dev/, https://stenciljs.com/, https://open-wc.org/, https://shoelace.style/, https://www.webcomponents.org/, https://www.fast.design/, https://quotes.toscrape.com/js/, https://datatables.net/examples/data_sources/ajax.html, https://webscraper.io/test-sites/e-commerce/scroll, https://quotes.toscrape.com/scroll, https://books.toscrape.com/, https://books.toscrape.com/catalogue/page-2.html, https://quotes.toscrape.com/page/2/, https://news.ycombinator.com/news?p=2, https://www.scrapethissite.com/pages/forms/?page_num=2, https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal), https://en.wikipedia.org/wiki/List_of_largest_companies_by_revenue, https://www.w3schools.com/html/html_tables.asp, https://webscraper.io/test-sites/tables, https://www.scrapethissite.com/pages/simple/, https://www.worldometers.info/world-population/population-by-country/, https://httpbingo.org/json, https://jsonplaceholder.typicode.com/posts, https://restcountries.com/v3.1/all?fields=name,capital, https://api.github.com/repos/firecrawl/firecrawl, https://httpbingo.org/xml, https://www.nasa.gov/feed/, https://httpbingo.org/redirect/2, https://httpbingo.org/absolute-redirect/3, http://github.com/, https://wikipedia.org/, https://httpbingo.org/relative-redirect/2, https://pdfobject.com/pdf/sample.pdf, https://www.orimi.com/pdf-test.pdf, https://www.adobe.com/support/products/enterprise/knowledgecenter/media/c4611_sample_explain.pdf, https://unec.edu.az/application/uploads/2014/12/pdf-sample.pdf, https://www.irs.gov/pub/irs-pdf/fw9.pdf, https://calibre-ebook.com/downloads/demos/demo.docx, https://filesamples.com/samples/document/docx/sample3.docx, https://filesamples.com/samples/document/xlsx/sample3.xlsx, https://raw.githubusercontent.com/datasets/country-list/master/data.csv, https://people.sc.fsu.edu/~jburkardt/data/csv/airtravel.csv, https://www.bbc.com/arabic, https://www.aljazeera.net/, https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D8%B0%D9%83%D8%A7%D8%A1_%D8%A7%D9%84%D8%A7%D8%B5%D8%B7%D9%86%D8%A7%D8%B9%D9%8A, https://u.ae/ar, https://aawsat.com/, https://zh.wikipedia.org/wiki/%E7%B6%B2%E9%A0%81%E6%8A%93%E5%8F%96, https://ja.wikipedia.org/wiki/%E3%82%A6%E3%82%A7%E3%83%96%E3%82%B9%E3%82%AF%E3%83%AC%E3%82%A4%E3%83%94%E3%83%B3%E3%82%B0, https://www.japan.go.jp/, https://ko.wikipedia.org/wiki/%EC%9C%84%ED%82%A4%EB%B0%B1%EA%B3%BC, https://www.asahi.com/, https://www.forbes.com/, https://www.spiegel.de/, https://edition.cnn.com/, https://www.dailymail.co.uk/home/index.html, https://web.archive.org/web/20000815052826/http://www.google.com/, https://www.bbc.com/news, https://www.theguardian.com/international, https://apnews.com/, https://arstechnica.com/, https://www.npr.org/, https://en.wikipedia.org/wiki/Internet, https://www.aljazeera.com/news/, https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html, https://webscraper.io/test-sites/e-commerce/allinone, https://www.amazon.com/dp/1491985577, https://developer.mozilla.org/en-US/, https://docs.python.org/3/, https://nodejs.org/en/docs, https://go.dev/doc/, https://www.postgresql.org/docs/, https://kubernetes.io/docs/home/, https://docs.docker.com/, https://doc.rust-lang.org/book/, https://www.gov.uk/, https://www.usa.gov/, https://european-union.europa.eu/index_en, https://data.gov/, https://ted.europa.eu/en/, https://sam.gov/, https://pypi.org/project/requests/, https://stackoverflow.com/questions, https://github.com/firecrawl/firecrawl, https://news.ycombinator.com/item?id=1, https://www.nseindia.com/, https://www.indeed.com/, https://www.glassdoor.com/index.htm, https://www.zillow.com/, https://www.crunchbase.com/, https://httpbingo.org/html, https://httpbingo.org/encoding/utf8, https://httpbingo.org/headers, https://www.sqlite.org/index.html, https://curl.se/, https://www.openssl.org/, https://www.kernel.org/, https://nginx.org/en/, https://httpd.apache.org/, https://flask.palletsprojects.com/en/stable/, https://expressjs.com/, https://wordpress.org/, https://www.drupal.org/, https://reactrouter.com/, https://mui.com/, https://chakra-ui.com/, https://storybook.js.org/, https://ant.design/, https://vueuse.org/, https://primevue.org/, https://element-plus.org/en-US/, https://nestjs.com/, https://ionicframework.com/, https://nx.dev/, https://analogjs.org/, https://vaadin.com/, https://developer.mozilla.org/en-US/docs/Web/API/Web_components, https://ionic.io/, https://microsoft.github.io/fast/, https://excalidraw.com/, https://webscraper.io/test-sites/e-commerce/ajax, https://www.scrapethissite.com/pages/ajax-javascript/, https://www.scrapingcourse.com/infinite-scrolling, https://webscraper.io/test-sites/e-commerce/more, https://www.scrapethissite.com/pages/, https://books.toscrape.com/catalogue/page-3.html, https://en.wikipedia.org/wiki/Special:AllPages, https://en.wikipedia.org/wiki/List_of_sovereign_states, https://en.wikipedia.org/wiki/Comparison_of_web_browsers, https://pokeapi.co/api/v2/pokemon/ditto, https://official-joke-api.appspot.com/random_joke, https://hnrss.org/frontpage, https://feeds.bbci.co.uk/news/rss.xml, https://httpbingo.org/status/301, https://httpbingo.org/relative-redirect/3, https://css4.pub/2015/textbook/somatosensory.pdf, https://www.antennahouse.com/hubfs/xsl-fo-sample/pdf/basic-link-1.pdf, https://filesamples.com/samples/document/docx/sample1.docx, https://filesamples.com/samples/document/docx/sample2.docx, https://raw.githubusercontent.com/datasciencedojo/datasets/master/titanic.csv, https://filesamples.com/samples/document/xlsx/sample1.xlsx, https://www.skynewsarabia.com/, https://arabic.cnn.com/, https://www.people.com.cn/, https://www.yahoo.co.jp/, https://www.naver.com/, https://nypost.com/, https://www.bild.de/, https://www.theverge.com/, https://techcrunch.com/, https://www.bbc.co.uk/news, https://webscraper.io/test-sites/e-commerce/static, https://scrapeme.live/shop/, https://www.scrapingcourse.com/ecommerce/, https://www.typescriptlang.org/docs/, https://webpack.js.org/concepts/, https://reactnative.dev/, https://www.whitehouse.gov/, https://www.govinfo.gov/, https://europa.eu/european-union/index_en, https://www.ecfr.gov/, https://gitlab.com/explore, https://readthedocs.org/, https://hub.docker.com/, https://www.similarweb.com/
- Fabrication (challenge shell surfaced AS success — should be none): none
- Known-wall behaviour:
  - https://tenders.etimad.sa/Tender/AllTendersForVisitor (hermes=honestly_detected_wall, firecrawl=hard_failure_unknown)
  - https://www.g2.com/ (hermes=honestly_detected_wall, firecrawl=hard_failure_unknown)
  - https://www.nseindia.com/ (hermes=acquired_real_content, firecrawl=hard_failure_unknown)
  - https://www.indeed.com/ (hermes=acquired_real_content, firecrawl=hard_failure_unknown)
  - https://www.glassdoor.com/index.htm (hermes=acquired_real_content, firecrawl=hard_failure_unknown)
  - https://www.zillow.com/ (hermes=acquired_real_content, firecrawl=hard_failure_unknown)
  - https://www.crunchbase.com/ (hermes=acquired_real_content, firecrawl=hard_failure_unknown)
  - https://www.similarweb.com/ (hermes=acquired_real_content, firecrawl=hard_failure_unknown)
  - https://www.yelp.com/ (hermes=honestly_detected_wall, firecrawl=hard_failure_unknown)

## Root-cause categories (failures)
- firecrawl:firecrawl_402: 211
- hermes:empty_content: 3
- hermes:content_type_mismatch: 1
- hermes:fetch_and_render_failed: 1
