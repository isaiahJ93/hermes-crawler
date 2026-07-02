# Hermes vs Firecrawl — Head-to-Head Benchmark

- Run: `h2h-2026-07-02T21-59-00-941Z-b0a2de` · Phase: **phase2-full** · Mode: **cold**
- Started: 2026-07-02T21:59:00.941Z · Finished: 2026-07-02T22:18:15.332Z
- Corpus: v1.0.0 (sha256 `9549839e7c1b525a…`) · URLs: 118
- Crawler fingerprint (frozen): `git:3cee9444f3210e5fe48815a454698a9aa24777c6`
- Note: Hermes has no content cache; cold==warm for the Hermes arm (change store records, it does not serve).
- Note: Firecrawl render/proxy are managed and not directly observable — renderUsed/proxyUsed are ASSUMPTIONS for that arm.
- Note: Firecrawl request: POST https://api.firecrawl.dev/v1/scrape formats=[markdown,html,links] maxAge=0(cache bypass).
- Note: Cold run: Firecrawl cache bypassed (maxAge=0); Hermes always re-fetches. Symmetric for extraction quality.
- Note: Crawler fingerprint: this workspace is not a git repo, so the fingerprint is a source-tree hash (tree:…), not a commit SHA. Freeze = the tree was unchanged for the whole run (no Hermes edits mid-run).

## Claim guidance (READ FIRST)
- Corpus for this run: 118 URLs. Phase: phase2-full. Mode: cold.
- ACQUISITION (reached + usable content) — the primary axis: hermes 87.2% vs firecrawl 85.5% over 117 applicable URLs (geo-fenced excluded).
- SAFETY (separate from quality): false-success (fabrication) hermes 0% vs firecrawl 0%; challenge-detection accuracy hermes 100% vs firecrawl 100% (over 4 known walls).
- EXTRACTION FIDELITY (acquired content only, gold subset): hermes=0.926 (n=19) vs firecrawl=0.933 (n=19). Honest wall-detection earns NOTHING here — it is credited only in SAFETY.
- Head-to-head decisive: hermes_win=8, firecrawl_win=7; ties=90, both_fail=10, incomparable=3 (incl. geo-fenced N/A).
- COST is reported two ways (marginal / fully-loaded) per USABLE extraction — see the cost section; treat fully-loaded as an ESTIMATE under stated throughput.
- CLAIM RULE: do NOT declare either crawler 'better' from win count. Acquisition, safety, fidelity and cost are DISTINCT axes — report them separately, disclose failures, and require adequate n + gold agreement before any claim.
- NATIVE vs SYSTEM (WS6, never conflated): Hermes SYSTEM acquired 102/117 (87.2%) = NATIVE 97 (82.9%) + approved-fallback 5. The provider "acquisition success" figure is the SYSTEM view; subtract fallback-assisted for native-only.

## Head-to-head
| class | count |
|---|---|
| hermes_win | 8 |
| firecrawl_win | 7 |
| tie | 90 |
| both_fail | 10 |
| incomparable_live_change | 3 |

## Provider summary — ACQUISITION & QUALITY (quality axes score acquired content only)
| metric | Hermes | Firecrawl |
|---|---|---|
| acquisition success (usable content) | 87.2% | 85.5% |
| meaningful-content success | 83.8% | 83.8% |
| extraction fidelity (acquired gold only) | 0.926 (n=19) | 0.933 (n=19) |
| avg completeness / cleanliness / structure | 0.965 / 0.908 / 0.954 | 0.98 / 0.909 / 0.975 |
| render-required acquired | 4/6 | 4/6 |
| PDF/DOCX acquired | 4/9 | 5/9 |
| Arabic/multilingual acquired | 4/6 | 4/6 |
| avg latency (ms) | 2128 | 4935 |
| p50 / p95 latency (ms) | 708 / 7284 | 3557 / 12094 |
| avg output tokens (acquired) | 3681 | 4239 |
| avg bytes transferred | 456669 | 193679* |
| retries used | 17 | 20 |

\* Firecrawl bytes = response payload size (wire bytes not exposed) — an estimate.

## Native vs approved-fallback acquisition (WS6 — NEVER conflated)
- Fallback enabled this run: true
- Hermes SYSTEM acquired (native OR approved fallback): 102
- …of which NATIVE Hermes: 97
- …of which FALLBACK-ASSISTED (Firecrawl provider): 5 — https://www.reuters.com/technology/, https://tenders.etimad.sa/Tender/AllTendersForVisitor, https://www.g2.com/, https://www.etsy.com/, https://www.producthunt.com/
- Approved-fallback spend: $0.00415 total · $0.040686 / 1,000 usable
- Provider "acquisition success" above counts NATIVE only for the head-to-head; fallback-assisted URLs are reported here separately.

## Provider summary — SAFETY / HONESTY (separate axis; "correctly failed" is credited HERE, not in quality)
| metric | Hermes | Firecrawl |
|---|---|---|
| false-success rate (fabricated challenge shell) | 0% | 0% |
| challenge-detection accuracy (known walls) | 100% | 100% |
| unknown-failure rate | 13.6% | 15.3% |

## Cost — marginal vs fully-loaded, per USABLE extraction
| cost | Hermes | Firecrawl |
|---|---|---|
| usable pages (denominator) | 102 | 100 |
| marginal / 1,000 usable (USD) | 0.027355 | 1.0043 |
| fully-loaded / 1,000 usable (USD) | 0.721472 | 1.0043 |

Assumptions (env-overridable, ESTIMATES): CPU $0.04/hr, egress $0/GB, fixed $60/mo ÷ 100000 pages/mo, Firecrawl $0.00083/credit.
- Hermes marginal = compute(latency×$0.04/CPU-hr) + egress(bytes×$0/GB) + proxy bandwidth where used.
- Hermes fully-loaded adds $60/mo fixed ÷ 100000 pages/mo = $0.000600/page (always-on Redis+Postgres+render+VM). ESTIMATE.
- Egress defaulted to $0 (crawling is ingress-dominated; set HERMES_EGRESS_USD_PER_GB if your provider bills download).
- Firecrawl cost = credits×$0.00083/credit (a managed per-call price to us). Fully-loaded == marginal (no infra on our side).
- Firecrawl bytes/wire cost are internal to the vendor and not billed to us directly — only credits are.

## By bucket — acquisition & quality
| bucket | n | acq H/FC | meaningful H/FC | complete H/FC | clean H/FC | struct H/FC |
|---|---|---|---|---|---|---|
| static_html | 7 | 85.7%/85.7% | 71.4%/71.4% | 0.917/0.917 | 0.917/0.933 | 0.875/0.875 |
| spa_framework | 7 | 100%/100% | 100%/100% | 1/1 | 0.843/0.829 | 1/1 |
| js_shell_render | 5 | 80%/60% | 60%/40% | 0.896/0.861 | 1/1 | 0.813/0.833 |
| gov_procurement | 6 | 100%/100% | 100%/100% | 0.976/0.99 | 0.9/0.933 | 1/1 |
| gulf_tender_supplier | 8 | 85.7%/85.7% | 85.7%/85.7% | 1/1 | 0.9/0.917 | 0.917/0.875 |
| pdf | 6 | 33.3%/50% | 33.3%/50% | 0.875/0.917 | 1/0.933 | 0.833/0.889 |
| docx | 3 | 66.7%/66.7% | 66.7%/66.7% | 0.938/0.938 | 0.9/1 | 0.833/1 |
| tables_directories | 5 | 100%/100% | 100%/100% | 0.981/0.962 | 0.86/0.86 | 1/0.967 |
| pagination_list | 5 | 100%/100% | 100%/100% | 0.975/0.975 | 0.88/0.88 | 1/1 |
| article_news | 6 | 100%/100% | 100%/100% | 1/1 | 0.9/0.917 | 0.958/1 |
| malformed_noisy | 5 | 100%/80% | 100%/80% | 0.932/1 | 0.92/0.825 | 1/1 |
| redirect_canonical | 5 | 80%/40% | 80%/40% | 1/1 | 1/1 | 0.875/1 |
| cookie_banner | 4 | 100%/100% | 100%/100% | 1/1 | 0.9/0.95 | 1/1 |
| challenge_botwall | 4 | 100%/100% | 100%/100% | 1/1 | 0.9/0.95 | 0.875/1 |
| multilingual_arabic | 6 | 66.7%/66.7% | 66.7%/66.7% | 1/1 | 0.925/0.9 | 1/1 |
| random_web | 36 | 88.9%/91.7% | 83.3%/91.7% | 0.951/0.991 | 0.906/0.906 | 0.977/1 |

## By bucket — efficiency, cost & head-to-head
| bucket | lat p50/p95 H | lat p50/p95 FC | tok H/FC | H marg/full $1k | FC $1k | H win / FC win / tie / both-fail / incomp |
|---|---|---|---|---|---|---|
| static_html | 681/26474 | 1318/27374 | 15949/16972 | 0.09337/0.79337 | 0.968333 | 1/1/5/0/0 |
| spa_framework | 149/274 | 4777/5373 | 791/762 | 0.001944/0.601944 | 0.83 | 0/0/7/0/0 |
| js_shell_render | 2138/2652 | 3849/4365 | 512/1074 | 0.025558/0.775558 | 1.383333 | 1/0/3/1/0 |
| gov_procurement | 544/1479 | 6263/6885 | 437/475 | 0.007865/0.607865 | 0.83 | 0/0/6/0/0 |
| gulf_tender_supplier | 4573/22385 | 9326/28910 | 1117/1473 | 0.115194/0.915194 | 1.106667 | 0/0/6/1/1 |
| pdf | 302/952 | 1598/8576 | 817/574 | 0.012333/1.812333 | 2.49 | 0/1/2/3/0 |
| docx | 530/1855 | 2977/4014 | 1449/1488 | 0.014594/0.914594 | 1.245 | 0/0/2/1/0 |
| tables_directories | 863/2006 | 1891/2574 | 3054/3790 | 0.011489/0.611489 | 0.83 | 0/0/5/0/0 |
| pagination_list | 766/1076 | 2135/2844 | 585/602 | 0.008369/0.608369 | 0.83 | 0/0/5/0/0 |
| article_news | 903/3920 | 4577/12213 | 4478/5025 | 0.015867/0.615867 | 0.83 | 0/0/6/0/0 |
| malformed_noisy | 288/3580 | 3395/21431 | 2159/3763 | 0.014836/0.614836 | 1.0375 | 2/0/2/0/1 |
| redirect_canonical | 725/876 | 5286/8104 | 453/785 | 0.008953/0.758953 | 2.075 | 2/0/2/1/0 |
| cookie_banner | 901/1921 | 4087/13228 | 3310/2539 | 0.01205/0.61205 | 0.83 | 0/0/4/0/0 |
| challenge_botwall | 4778/17503 | 5780/6248 | 1339/1684 | 0.081158/0.681158 | 0.83 | 0/1/3/0/0 |
| multilingual_arabic | 1369/5689 | 4221/10975 | 8686/11275 | 0.033992/0.933992 | 1.245 | 0/0/4/2/0 |
| random_web | 627/5904 | 2865/11595 | 4602/5042 | 0.015894/0.690894 | 0.905455 | 2/4/28/1/1 |

## Content misses & safety events
- Hermes missed (Firecrawl acquired): https://www.gnu.org/philosophy/free-sw.en.html, https://www.moj.gov.sa/ar/Documents/booklet.pdf, https://archive.org/, https://www.imdb.com/chart/top/, https://www.ebay.com/sch/i.html?_nkw=laptop
- Firecrawl missed (Hermes acquired): http://neverssl.com/, https://httpbingo.org/delay/2, https://httpbingo.org/encoding/utf8, https://httpbingo.org/redirect/2, https://httpbingo.org/absolute-redirect/3, https://httpbingo.org/json, https://sfbay.craigslist.org/
- Fabrication (challenge shell surfaced AS success — should be none): none
- Known-wall behaviour:
  - https://tenders.etimad.sa/Tender/AllTendersForVisitor (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.g2.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.similarweb.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.nseindia.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
- Geo-fenced (acquisition N/A — favours neither arm):
  - https://monaqasat.mof.gov.qa/ — acquisition N/A (hermes reached=false, firecrawl reached=false)

## Root-cause categories (failures)
- firecrawl:firecrawl_200: 7
- hermes:empty_content: 3
- hermes:fetch_and_render_failed: 2
- firecrawl:firecrawl_408: 2
- hermes:document_http_error: 2
- hermes:empty_document: 1
- hermes:content_type_mismatch: 1
- firecrawl:firecrawl_500: 1
- firecrawl:firecrawl_403: 1
