# Hermes vs Firecrawl — Head-to-Head Benchmark

- Run: `h2h-2026-07-02T23-00-27-488Z-895edc` · Phase: **phase4-v1.1.0** · Mode: **cold**
- Started: 2026-07-02T23:00:27.488Z · Finished: 2026-07-02T23:24:02.709Z
- Corpus: v1.1.0 (sha256 `03cc6f2a55650b96…`) · URLs: 211
- Crawler fingerprint (frozen): `git:f0d685468429718e308f1def82cec8b6e5cf040b`
- Note: Hermes has no content cache; cold==warm for the Hermes arm (change store records, it does not serve).
- Note: Firecrawl render/proxy are managed and not directly observable — renderUsed/proxyUsed are ASSUMPTIONS for that arm.
- Note: Firecrawl request: POST https://api.firecrawl.dev/v1/scrape formats=[markdown,html,links] maxAge=0(cache bypass).
- Note: Cold run: Firecrawl cache bypassed (maxAge=0); Hermes always re-fetches. Symmetric for extraction quality.
- Note: Crawler fingerprint: this workspace is not a git repo, so the fingerprint is a source-tree hash (tree:…), not a commit SHA. Freeze = the tree was unchanged for the whole run (no Hermes edits mid-run).

## Claim guidance (READ FIRST)
- Corpus for this run: 211 URLs. Phase: phase4-v1.1.0. Mode: cold.
- ACQUISITION (reached + usable content) — the primary axis: hermes 91.5% vs firecrawl 87.7% over 211 applicable URLs (geo-fenced excluded).
- SAFETY (separate from quality): false-success (fabrication) hermes 0% vs firecrawl 0%; challenge-detection accuracy hermes 100% vs firecrawl 100% (over 9 known walls).
- EXTRACTION FIDELITY (acquired content only, gold subset): hermes=0.953 (n=16) vs firecrawl=0.953 (n=16). Honest wall-detection earns NOTHING here — it is credited only in SAFETY.
- Head-to-head decisive: hermes_win=21, firecrawl_win=8; ties=170, both_fail=10, incomparable=2 (incl. geo-fenced N/A).
- COST is reported two ways (marginal / fully-loaded) per USABLE extraction — see the cost section; treat fully-loaded as an ESTIMATE under stated throughput.
- CLAIM RULE: do NOT declare either crawler 'better' from win count. Acquisition, safety, fidelity and cost are DISTINCT axes — report them separately, disclose failures, and require adequate n + gold agreement before any claim.
- NATIVE vs SYSTEM (WS6, never conflated): Hermes SYSTEM acquired 193/211 (91.5%) = NATIVE 190 (90%) + approved-fallback 3. The provider "acquisition success" figure is the SYSTEM view; subtract fallback-assisted for native-only.

## Head-to-head
| class | count |
|---|---|
| hermes_win | 21 |
| firecrawl_win | 8 |
| tie | 170 |
| both_fail | 10 |
| incomparable_live_change | 2 |

## Provider summary — ACQUISITION & QUALITY (quality axes score acquired content only)
| metric | Hermes | Firecrawl |
|---|---|---|
| acquisition success (usable content) | 91.5% | 87.7% |
| meaningful-content success | 90.5% | 87.2% |
| extraction fidelity (acquired gold only) | 0.953 (n=16) | 0.953 (n=16) |
| avg completeness / cleanliness / structure | 0.984 / 0.915 / 0.959 | 0.988 / 0.914 / 0.98 |
| render-required acquired | 8/9 | 9/9 |
| PDF/DOCX acquired | 11/12 | 11/12 |
| Arabic/multilingual acquired | 7/7 | 7/7 |
| avg latency (ms) | 916 | 4304 |
| p50 / p95 latency (ms) | 572 / 2535 | 2941 / 11599 |
| avg output tokens (acquired) | 2681 | 3153 |
| avg bytes transferred | 325145 | 201704* |
| retries used | 20 | 31 |

\* Firecrawl bytes = response payload size (wire bytes not exposed) — an estimate.

## Native vs approved-fallback acquisition (WS6 — NEVER conflated)
- Fallback enabled this run: true
- Hermes SYSTEM acquired (native OR approved fallback): 193
- …of which NATIVE Hermes: 190
- …of which FALLBACK-ASSISTED (Firecrawl provider): 3 — https://tenders.etimad.sa/Tender/AllTendersForVisitor, https://www.g2.com/, https://www.yelp.com/
- Approved-fallback spend: $0.00249 total · $0.012902 / 1,000 usable
- Provider "acquisition success" above counts NATIVE only for the head-to-head; fallback-assisted URLs are reported here separately.

## Provider summary — SAFETY / HONESTY (separate axis; "correctly failed" is credited HERE, not in quality)
| metric | Hermes | Firecrawl |
|---|---|---|
| false-success rate (fabricated challenge shell) | 0% | 0% |
| challenge-detection accuracy (known walls) | 100% | 100% |
| unknown-failure rate | 8.5% | 11.4% |

## Cost — marginal vs fully-loaded, per USABLE extraction
| cost | Hermes | Firecrawl |
|---|---|---|
| usable pages (denominator) | 193 | 185 |
| marginal / 1,000 usable (USD) | 0.011126 | 1.000486 |
| fully-loaded / 1,000 usable (USD) | 0.667085 | 1.000486 |

Assumptions (env-overridable, ESTIMATES): CPU $0.04/hr, egress $0/GB, fixed $60/mo ÷ 100000 pages/mo, Firecrawl $0.00083/credit.
- Hermes marginal = compute(latency×$0.04/CPU-hr) + egress(bytes×$0/GB) + proxy bandwidth where used.
- Hermes fully-loaded adds $60/mo fixed ÷ 100000 pages/mo = $0.000600/page (always-on Redis+Postgres+render+VM). ESTIMATE.
- Egress defaulted to $0 (crawling is ingress-dominated; set HERMES_EGRESS_USD_PER_GB if your provider bills download).
- Firecrawl cost = credits×$0.00083/credit (a managed per-call price to us). Fully-loaded == marginal (no infra on our side).
- Firecrawl bytes/wire cost are internal to the vendor and not billed to us directly — only credits are.

## By bucket — acquisition & quality
| bucket | n | acq H/FC | meaningful H/FC | complete H/FC | clean H/FC | struct H/FC |
|---|---|---|---|---|---|---|
| static_html | 12 | 91.7%/91.7% | 91.7%/91.7% | 0.972/0.972 | 0.945/0.955 | 0.955/0.955 |
| pdf | 8 | 87.5%/87.5% | 87.5%/87.5% | 0.974/0.969 | 0.943/1 | 0.833/0.905 |
| docx | 4 | 100%/100% | 100%/100% | 0.969/0.969 | 0.9/1 | 0.833/0.958 |
| tables_directories | 8 | 100%/100% | 100%/100% | 0.988/0.987 | 0.9/0.9 | 1/0.979 |
| malformed_noisy | 7 | 100%/100% | 100%/100% | 0.951/1 | 0.843/0.8 | 1/1 |
| multilingual_arabic | 7 | 100%/100% | 100%/100% | 1/1 | 0.886/0.886 | 1/1 |
| server_rendered_apps | 12 | 91.7%/91.7% | 91.7%/91.7% | 1/1 | 0.927/0.927 | 1/1 |
| react_next | 13 | 100%/100% | 100%/100% | 1/1 | 0.892/0.892 | 1/1 |
| vue_nuxt | 10 | 100%/100% | 100%/100% | 1/1 | 0.94/0.85 | 1/1 |
| angular | 10 | 90%/90% | 90%/90% | 0.993/0.996 | 0.944/0.933 | 1/1 |
| web_components | 10 | 90%/100% | 90%/100% | 1/1 | 0.844/0.83 | 1/1 |
| js_shells | 5 | 100%/100% | 100%/100% | 0.937/0.95 | 1/1 | 0.9/0.9 |
| infinite_scroll | 4 | 75%/100% | 75%/100% | 0.988/1 | 0.933/0.95 | 1/1 |
| paginated_lists | 8 | 100%/100% | 100%/100% | 1/1 | 0.863/0.863 | 1/1 |
| json_xml_text | 12 | 75%/25% | 66.7%/25% | 0.916/1 | 0.989/0.967 | 0.806/0.917 |
| redirects_canonical | 8 | 87.5%/25% | 87.5%/25% | 1/1 | 1/1 | 0.821/1 |
| xlsx_csv | 5 | 60%/100% | 60%/100% | 0.903/0.941 | 1/1 | 0.75/0.75 |
| multilingual_cjk | 8 | 87.5%/100% | 75%/87.5% | 0.911/0.922 | 0.814/0.812 | 1/1 |
| news_articles | 10 | 100%/90% | 100%/90% | 1/1 | 0.88/0.956 | 1/1 |
| ecommerce_product | 6 | 100%/100% | 100%/100% | 1/1 | 0.9/0.9 | 1/1 |
| documentation_sites | 11 | 100%/100% | 100%/100% | 1/1 | 0.936/0.936 | 1/1 |
| gov_public_sector | 10 | 100%/100% | 100%/100% | 1/1 | 0.96/0.96 | 1/1 |
| rate_limited_public | 8 | 75%/87.5% | 75%/87.5% | 1/1 | 0.883/0.929 | 1/1 |
| challenge_walls | 9 | 100%/100% | 100%/100% | 1/0.976 | 0.856/0.9 | 0.917/1 |
| minimal_empty | 6 | 50%/16.7% | 50%/16.7% | 1/1 | 1/1 | 0.833/0.75 |

## By bucket — efficiency, cost & head-to-head
| bucket | lat p50/p95 H | lat p50/p95 FC | tok H/FC | H marg/full $1k | FC $1k | H win / FC win / tie / both-fail / incomp |
|---|---|---|---|---|---|---|
| static_html | 450/941 | 2788/7688 | 8867/8885 | 0.00556/0.660105 | 0.905455 | 0/0/11/1/0 |
| pdf | 682/1573 | 1495/5347 | 1967/2150 | 0.009346/0.69506 | 2.371429 | 0/0/7/1/0 |
| docx | 157/1728 | 2952/5254 | 1324/1358 | 0.006697/0.606697 | 0.83 | 0/0/4/0/0 |
| tables_directories | 1579/4732 | 4587/12302 | 7414/10345 | 0.022653/0.622653 | 0.83 | 0/0/8/0/0 |
| malformed_noisy | 1995/3597 | 6074/7536 | 6798/7921 | 0.02084/0.62084 | 0.83 | 1/0/6/0/0 |
| multilingual_arabic | 1249/3637 | 3874/10500 | 6300/8454 | 0.018056/0.618056 | 0.83 | 0/0/7/0/0 |
| server_rendered_apps | 618/4681 | 2738/14552 | 1495/1525 | 0.016407/0.670953 | 0.905455 | 1/1/10/0/0 |
| react_next | 237/528 | 5005/17089 | 861/816 | 0.003101/0.603101 | 0.83 | 0/0/13/0/0 |
| vue_nuxt | 278/2054 | 3760/9300 | 651/699 | 0.007106/0.607106 | 0.83 | 3/0/7/0/0 |
| angular | 818/1103 | 3682/8535 | 832/1456 | 0.008612/0.675279 | 0.922222 | 1/1/7/0/1 |
| web_components | 275/1272 | 3237/8748 | 1015/1403 | 0.005881/0.672548 | 0.83 | 0/1/9/0/0 |
| js_shells | 760/1947 | 2162/2786 | 429/692 | 0.010469/0.610469 | 0.83 | 0/0/5/0/0 |
| infinite_scroll | 1131/1774 | 1800/2277 | 133/188 | 0.017967/0.817967 | 0.83 | 0/1/3/0/0 |
| paginated_lists | 923/1162 | 2159/9015 | 663/742 | 0.009358/0.609358 | 0.83 | 0/0/8/0/0 |
| json_xml_text | 296/1047 | 1360/8920 | 3985/7152 | 0.005804/0.805804 | 3.32 | 6/0/3/3/0 |
| redirects_canonical | 696/983 | 1316/2458 | 318/825 | 0.008867/0.694581 | 3.32 | 5/0/2/1/0 |
| xlsx_csv | 268/960 | 918/1459 | 5386/4031 | 0.006407/1.006407 | 0.83 | 0/2/3/0/0 |
| multilingual_cjk | 666/1854 | 4028/6398 | 2259/2936 | 0.010154/0.695868 | 0.83 | 0/1/7/0/0 |
| news_articles | 419/1810 | 4262/26842 | 6610/8185 | 0.007819/0.607819 | 0.922222 | 2/0/8/0/0 |
| ecommerce_product | 904/2547 | 1864/5003 | 875/1707 | 0.014113/0.614113 | 0.83 | 0/0/6/0/0 |
| documentation_sites | 275/1020 | 2253/8003 | 764/775 | 0.003862/0.603862 | 0.83 | 0/0/11/0/0 |
| gov_public_sector | 661/2012 | 2378/6843 | 558/752 | 0.010244/0.610244 | 0.83 | 0/0/9/0/1 |
| rate_limited_public | 741/1409 | 3187/9464 | 2398/1699 | 0.012352/0.812352 | 0.948571 | 0/1/6/1/0 |
| challenge_walls | 1700/8884 | 6535/22013 | 2083/1847 | 0.035811/0.635811 | 0.83 | 0/0/9/0/0 |
| minimal_empty | 408/627 | 2171/3544 | 878/898 | 0.009448/1.209448 | 4.98 | 2/0/1/3/0 |

## Content misses & safety events
- Hermes missed (Firecrawl acquired): https://material.angular.io/, https://www.webcomponents.org/, https://quotes.toscrape.com/scroll, https://filesamples.com/samples/document/xlsx/sample3.xlsx, https://crates.io/crates/serde, https://expressjs.com/, https://filesamples.com/samples/document/xlsx/sample1.xlsx, https://www.yahoo.co.jp/
- Firecrawl missed (Hermes acquired): https://laravel.com/, https://httpbingo.org/json, https://jsonplaceholder.typicode.com/posts, https://restcountries.com/v3.1/all?fields=name,capital, https://api.github.com/repos/firecrawl/firecrawl, https://httpbingo.org/xml, https://httpbingo.org/redirect/2, https://httpbingo.org/absolute-redirect/3, https://httpbingo.org/relative-redirect/2, https://httpbingo.org/encoding/utf8, https://httpbingo.org/headers, https://nestjs.com/, https://pokeapi.co/api/v2/pokemon/ditto, https://httpbingo.org/status/301, https://httpbingo.org/relative-redirect/3, https://techcrunch.com/
- Fabrication (challenge shell surfaced AS success — should be none): none
- Known-wall behaviour:
  - https://tenders.etimad.sa/Tender/AllTendersForVisitor (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.g2.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.nseindia.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.indeed.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.glassdoor.com/index.htm (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.zillow.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.crunchbase.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.similarweb.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.yelp.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)

## Root-cause categories (failures)
- hermes:empty_content: 4
- hermes:content_type_mismatch: 1
- firecrawl:firecrawl_200: 1
- firecrawl:firecrawl_500: 1
