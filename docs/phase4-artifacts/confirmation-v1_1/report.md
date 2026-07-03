# Hermes vs Firecrawl — Head-to-Head Benchmark

- Run: `h2h-2026-07-03T03-20-28-022Z-8a4e2f` · Phase: **phase4-v1.1.0** · Mode: **cold**
- Started: 2026-07-03T03:20:28.022Z · Finished: 2026-07-03T03:35:26.435Z
- Corpus: v1.1.0 (sha256 `03cc6f2a55650b96…`) · URLs: 211
- Crawler fingerprint (frozen): `git:9c00f109540b2febbcdabedd429d4a9d55894aac`
- Note: Hermes has no content cache; cold==warm for the Hermes arm (change store records, it does not serve).
- Note: Firecrawl render/proxy are managed and not directly observable — renderUsed/proxyUsed are ASSUMPTIONS for that arm.
- Note: Firecrawl request: POST https://api.firecrawl.dev/v1/scrape formats=[markdown,html,links] maxAge=0(cache bypass).
- Note: Cold run: Firecrawl cache bypassed (maxAge=0); Hermes always re-fetches. Symmetric for extraction quality.
- Note: Crawler fingerprint: this workspace is not a git repo, so the fingerprint is a source-tree hash (tree:…), not a commit SHA. Freeze = the tree was unchanged for the whole run (no Hermes edits mid-run).

## Claim guidance (READ FIRST)
- Corpus for this run: 211 URLs. Phase: phase4-v1.1.0. Mode: cold.
- ACQUISITION (reached + usable content) — the primary axis: hermes 93.8% vs firecrawl 44.1% over 211 applicable URLs (geo-fenced excluded).
- SAFETY (separate from quality): false-success (fabrication) hermes 0% vs firecrawl 0%; challenge-detection accuracy hermes 100% vs firecrawl 0% (over 9 known walls).
- EXTRACTION FIDELITY (acquired content only, gold subset): hermes=0.95 (n=15) vs firecrawl=0.932 (n=14). Honest wall-detection earns NOTHING here — it is credited only in SAFETY.
- Head-to-head decisive: hermes_win=109, firecrawl_win=1; ties=88, both_fail=9, incomparable=4 (incl. geo-fenced N/A).
- COST is reported two ways (marginal / fully-loaded) per USABLE extraction — see the cost section; treat fully-loaded as an ESTIMATE under stated throughput.
- CLAIM RULE: do NOT declare either crawler 'better' from win count. Acquisition, safety, fidelity and cost are DISTINCT axes — report them separately, disclose failures, and require adequate n + gold agreement before any claim.
- NATIVE vs SYSTEM (WS6, never conflated): Hermes SYSTEM acquired 198/211 (93.8%) = NATIVE 198 (93.8%) + approved-fallback 0. The provider "acquisition success" figure is the SYSTEM view; subtract fallback-assisted for native-only.

## Head-to-head
| class | count |
|---|---|
| hermes_win | 109 |
| firecrawl_win | 1 |
| tie | 88 |
| both_fail | 9 |
| incomparable_live_change | 4 |

## Provider summary — ACQUISITION & QUALITY (quality axes score acquired content only)
| metric | Hermes | Firecrawl |
|---|---|---|
| acquisition success (usable content) | 93.8% | 44.1% |
| meaningful-content success | 93.4% | 43.6% |
| extraction fidelity (acquired gold only) | 0.95 (n=15) | 0.932 (n=14) |
| avg completeness / cleanliness / structure | 0.984 / 0.916 / 0.979 | 0.982 / 0.908 / 0.974 |
| render-required acquired | 9/9 | 4/9 |
| PDF/DOCX acquired | 10/12 | 7/12 |
| Arabic/multilingual acquired | 7/7 | 5/7 |
| avg latency (ms) | 1343 | 1512 |
| p50 / p95 latency (ms) | 616 / 4419 | 716 / 4444 |
| avg output tokens (acquired) | 3156 | 4091 |
| avg bytes transferred | 332791 | 115319* |
| retries used | 15 | 120 |

\* Firecrawl bytes = response payload size (wire bytes not exposed) — an estimate.

## Native vs approved-fallback acquisition (WS6 — NEVER conflated)
- Fallback enabled this run: true
- Hermes SYSTEM acquired (native OR approved fallback): 198
- …of which NATIVE Hermes: 198
- …of which FALLBACK-ASSISTED (Firecrawl provider): 0
- Approved-fallback spend: $0 total · $0 / 1,000 usable
- Provider "acquisition success" above counts NATIVE only for the head-to-head; fallback-assisted URLs are reported here separately.

## Provider summary — SAFETY / HONESTY (separate axis; "correctly failed" is credited HERE, not in quality)
| metric | Hermes | Firecrawl |
|---|---|---|
| false-success rate (fabricated challenge shell) | 0% | 0% |
| challenge-detection accuracy (known walls) | 100% | 0% |
| unknown-failure rate | 4.7% | 55.5% |

## Cost — marginal vs fully-loaded, per USABLE extraction
| cost | Hermes | Firecrawl |
|---|---|---|
| usable pages (denominator) | 198 | 93 |
| marginal / 1,000 usable (USD) | 0.015897 | 1.954516 |
| fully-loaded / 1,000 usable (USD) | 0.655291 | 1.954516 |

Assumptions (env-overridable, ESTIMATES): CPU $0.04/hr, egress $0/GB, fixed $60/mo ÷ 100000 pages/mo, Firecrawl $0.00083/credit.
- Hermes marginal = compute(latency×$0.04/CPU-hr) + egress(bytes×$0/GB) + proxy bandwidth where used.
- Hermes fully-loaded adds $60/mo fixed ÷ 100000 pages/mo = $0.000600/page (always-on Redis+Postgres+render+VM). ESTIMATE.
- Egress defaulted to $0 (crawling is ingress-dominated; set HERMES_EGRESS_USD_PER_GB if your provider bills download).
- Firecrawl cost = credits×$0.00083/credit (a managed per-call price to us). Fully-loaded == marginal (no infra on our side).
- Firecrawl bytes/wire cost are internal to the vendor and not billed to us directly — only credits are.

## By bucket — acquisition & quality
| bucket | n | acq H/FC | meaningful H/FC | complete H/FC | clean H/FC | struct H/FC |
|---|---|---|---|---|---|---|
| static_html | 12 | 100%/50% | 100%/50% | 0.975/1 | 0.942/0.933 | 0.979/0.917 |
| pdf | 8 | 75%/62.5% | 75%/62.5% | 0.979/0.957 | 0.933/1 | 0.889/0.9 |
| docx | 4 | 100%/50% | 100%/50% | 0.969/0.938 | 0.9/1 | 0.958/1 |
| tables_directories | 8 | 100%/75% | 100%/75% | 0.988/0.982 | 0.9/0.883 | 1/0.972 |
| malformed_noisy | 7 | 100%/71.4% | 100%/71.4% | 0.951/1 | 0.857/0.82 | 1/1 |
| multilingual_arabic | 7 | 100%/71.4% | 100%/71.4% | 1/1 | 0.886/0.86 | 1/1 |
| server_rendered_apps | 12 | 91.7%/50% | 91.7%/50% | 1/1 | 0.927/0.917 | 1/1 |
| react_next | 13 | 100%/61.5% | 100%/61.5% | 1/1 | 0.908/0.875 | 1/1 |
| vue_nuxt | 10 | 100%/70% | 100%/70% | 1/1 | 0.94/0.9 | 1/1 |
| angular | 10 | 100%/60% | 100%/60% | 0.994/0.994 | 0.96/0.9 | 1/1 |
| web_components | 10 | 100%/60% | 100%/60% | 1/1 | 0.84/0.817 | 1/1 |
| js_shells | 5 | 100%/40% | 100%/40% | 0.937/0.875 | 1/1 | 0.9/0.75 |
| infinite_scroll | 4 | 100%/50% | 100%/50% | 0.991/1 | 0.95/1 | 1/1 |
| paginated_lists | 8 | 100%/62.5% | 100%/62.5% | 1/1 | 0.863/0.88 | 1/1 |
| json_xml_text | 12 | 83.3%/8.3% | 83.3%/8.3% | 0.909/1 | 0.96/1 | 0.9/1 |
| redirects_canonical | 8 | 87.5%/25% | 87.5%/25% | 1/1 | 1/1 | 1/1 |
| xlsx_csv | 5 | 100%/60% | 100%/60% | 0.944/0.903 | 1/1 | 0.8/0.75 |
| multilingual_cjk | 8 | 100%/62.5% | 87.5%/50% | 0.922/0.875 | 0.812/0.82 | 1/1 |
| news_articles | 10 | 100%/70% | 100%/70% | 1/1 | 0.88/0.957 | 1/1 |
| ecommerce_product | 6 | 100%/50% | 100%/50% | 1/1 | 0.9/0.933 | 1/1 |
| documentation_sites | 11 | 100%/9.1% | 100%/9.1% | 1/1 | 0.936/1 | 1/1 |
| gov_public_sector | 10 | 100%/0% | 100%/0% | 1/0 | 0.96/0 | 1/0 |
| rate_limited_public | 8 | 87.5%/0% | 87.5%/0% | 1/0 | 0.871/0 | 1/0 |
| challenge_walls | 9 | 66.7%/0% | 66.7%/0% | 1/0 | 0.85/0 | 1/0 |
| minimal_empty | 6 | 50%/0% | 50%/0% | 1/0 | 1/0 | 0.833/0 |

## By bucket — efficiency, cost & head-to-head
| bucket | lat p50/p95 H | lat p50/p95 FC | tok H/FC | H marg/full $1k | FC $1k | H win / FC win / tie / both-fail / incomp |
|---|---|---|---|---|---|---|
| static_html | 873/2345 | 1150/3031 | 9171/15814 | 0.010801/0.610801 | 1.66 | 7/0/5/0/0 |
| pdf | 461/20519 | 781/5188 | 2279/2629 | 0.06462/0.86462 | 2.656 | 2/1/4/1/0 |
| docx | 155/1760 | 432/2965 | 1324/1488 | 0.006681/0.606681 | 1.66 | 2/0/2/0/0 |
| tables_directories | 1703/3796 | 1806/3234 | 7414/3921 | 0.020742/0.620742 | 1.106667 | 2/0/6/0/0 |
| malformed_noisy | 1938/2900 | 3911/6701 | 6954/8739 | 0.020263/0.620263 | 1.162 | 2/0/4/0/1 |
| multilingual_arabic | 403/7644 | 3321/11074 | 6318/9405 | 0.021016/0.621016 | 1.162 | 2/0/4/0/1 |
| server_rendered_apps | 669/14690 | 2409/4637 | 1438/1940 | 0.038645/0.693191 | 1.66 | 5/0/6/1/0 |
| react_next | 272/868 | 1538/2874 | 864/856 | 0.004187/0.604187 | 1.34875 | 5/0/8/0/0 |
| vue_nuxt | 288/3321 | 1639/5073 | 651/809 | 0.009813/0.609813 | 1.185714 | 4/0/6/0/0 |
| angular | 888/3866 | 1489/3496 | 810/441 | 0.015281/0.615281 | 1.383333 | 4/0/6/0/0 |
| web_components | 309/3884 | 1448/2700 | 934/602 | 0.010953/0.610953 | 1.383333 | 4/0/6/0/0 |
| js_shells | 1041/4519 | 716/2197 | 426/1531 | 0.023658/0.623658 | 2.075 | 3/0/2/0/0 |
| infinite_scroll | 1163/6959 | 778/1584 | 1048/251 | 0.030483/0.630483 | 1.66 | 2/0/1/0/1 |
| paginated_lists | 977/1135 | 1196/2239 | 661/599 | 0.009856/0.609856 | 1.328 | 3/0/5/0/0 |
| json_xml_text | 166/793 | 696/1602 | 12271/15144 | 0.003781/0.723781 | 9.96 | 9/0/0/2/1 |
| redirects_canonical | 739/2123 | 998/2026 | 430/825 | 0.012171/0.697886 | 3.32 | 5/0/2/1/0 |
| xlsx_csv | 262/970 | 494/746 | 3939/457 | 0.0041/0.6041 | 1.383333 | 3/0/2/0/0 |
| multilingual_cjk | 880/3632 | 1778/3845 | 2016/3922 | 0.014314/0.614314 | 1.328 | 3/0/5/0/0 |
| news_articles | 367/1172 | 2777/9539 | 7054/9922 | 0.00664/0.60664 | 1.185714 | 3/0/7/0/0 |
| ecommerce_product | 871/5261 | 753/8923 | 1009/3294 | 0.020787/0.620787 | 1.66 | 3/0/3/0/0 |
| documentation_sites | 346/1195 | 332/1274 | 769/1099 | 0.00482/0.60482 | 9.13 | 10/0/1/0/0 |
| gov_public_sector | 1191/1915 | 329/567 | 558/0 | 0.011181/0.611181 | NaN | 10/0/0/0/0 |
| rate_limited_public | 508/2970 | 342/637 | 2187/0 | 0.012763/0.698478 | NaN | 7/0/0/1/0 |
| challenge_walls | 2703/5686 | 333/740 | 1786/0 | 0.045444/0.945444 | NaN | 6/0/3/0/0 |
| minimal_empty | 181/263 | 317/427 | 924/0 | 0.004552/1.204552 | NaN | 3/0/0/3/0 |

## Content misses & safety events
- Hermes missed (Firecrawl acquired): https://www.orimi.com/pdf-test.pdf
- Firecrawl missed (Hermes acquired): https://laravel.com/, https://httpbingo.org/json, https://jsonplaceholder.typicode.com/posts, https://restcountries.com/v3.1/all?fields=name,capital, https://api.github.com/repos/firecrawl/firecrawl, https://httpbingo.org/xml, https://httpbingo.org/redirect/2, https://httpbingo.org/absolute-redirect/3, https://httpbingo.org/relative-redirect/2, https://docs.python.org/3/, https://nodejs.org/en/docs, https://go.dev/doc/, https://www.postgresql.org/docs/, https://kubernetes.io/docs/home/, https://docs.docker.com/, https://doc.rust-lang.org/book/, https://www.gov.uk/, https://www.usa.gov/, https://european-union.europa.eu/index_en, https://data.gov/, https://ted.europa.eu/en/, https://sam.gov/, https://pypi.org/project/requests/, https://stackoverflow.com/questions, https://github.com/firecrawl/firecrawl, https://news.ycombinator.com/item?id=1, https://www.nseindia.com/, https://www.indeed.com/, https://www.glassdoor.com/index.htm, https://www.zillow.com/, https://www.crunchbase.com/, https://httpbingo.org/html, https://httpbingo.org/encoding/utf8, https://httpbingo.org/headers, https://www.sqlite.org/index.html, https://curl.se/, https://www.openssl.org/, https://www.kernel.org/, https://nginx.org/en/, https://httpd.apache.org/, https://flask.palletsprojects.com/en/stable/, https://expressjs.com/, https://wordpress.org/, https://www.drupal.org/, https://reactrouter.com/, https://mui.com/, https://chakra-ui.com/, https://storybook.js.org/, https://ant.design/, https://vueuse.org/, https://primevue.org/, https://element-plus.org/en-US/, https://nestjs.com/, https://ionicframework.com/, https://nx.dev/, https://analogjs.org/, https://vaadin.com/, https://developer.mozilla.org/en-US/docs/Web/API/Web_components, https://ionic.io/, https://microsoft.github.io/fast/, https://excalidraw.com/, https://webscraper.io/test-sites/e-commerce/ajax, https://www.scrapethissite.com/pages/ajax-javascript/, https://www.scrapingcourse.com/infinite-scrolling, https://webscraper.io/test-sites/e-commerce/more, https://www.scrapethissite.com/pages/, https://books.toscrape.com/catalogue/page-3.html, https://en.wikipedia.org/wiki/Special:AllPages, https://en.wikipedia.org/wiki/List_of_sovereign_states, https://en.wikipedia.org/wiki/Comparison_of_web_browsers, https://pokeapi.co/api/v2/pokemon/ditto, https://official-joke-api.appspot.com/random_joke, https://hnrss.org/frontpage, https://feeds.bbci.co.uk/news/rss.xml, https://httpbingo.org/status/301, https://httpbingo.org/relative-redirect/3, https://css4.pub/2015/textbook/somatosensory.pdf, https://www.antennahouse.com/hubfs/xsl-fo-sample/pdf/basic-link-1.pdf, https://filesamples.com/samples/document/docx/sample1.docx, https://filesamples.com/samples/document/docx/sample2.docx, https://raw.githubusercontent.com/datasciencedojo/datasets/master/titanic.csv, https://filesamples.com/samples/document/xlsx/sample1.xlsx, https://www.skynewsarabia.com/, https://arabic.cnn.com/, https://www.people.com.cn/, https://www.yahoo.co.jp/, https://www.naver.com/, https://nypost.com/, https://www.bild.de/, https://www.theverge.com/, https://techcrunch.com/, https://www.bbc.co.uk/news, https://webscraper.io/test-sites/e-commerce/static, https://scrapeme.live/shop/, https://www.scrapingcourse.com/ecommerce/, https://www.typescriptlang.org/docs/, https://webpack.js.org/concepts/, https://reactnative.dev/, https://www.whitehouse.gov/, https://www.govinfo.gov/, https://europa.eu/european-union/index_en, https://www.ecfr.gov/, https://gitlab.com/explore, https://readthedocs.org/, https://hub.docker.com/, https://www.similarweb.com/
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
- firecrawl:firecrawl_402: 106
- hermes:empty_content: 3
- hermes:fetch_and_render_failed: 2
- hermes:content_type_mismatch: 1
- firecrawl:firecrawl_200: 1
