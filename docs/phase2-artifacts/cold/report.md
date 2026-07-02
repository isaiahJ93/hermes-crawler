# Hermes vs Firecrawl — Head-to-Head Benchmark

- Run: `h2h-2026-07-02T11-27-28-615Z-cc3226` · Phase: **phase2-full** · Mode: **cold**
- Started: 2026-07-02T11:27:28.615Z · Finished: 2026-07-02T11:46:41.830Z
- Corpus: v1.0.0 (sha256 `9549839e7c1b525a…`) · URLs: 118
- Crawler fingerprint (frozen): `tree:e457cf42d13aa879`
- Note: Hermes has no content cache; cold==warm for the Hermes arm (change store records, it does not serve).
- Note: Firecrawl render/proxy are managed and not directly observable — renderUsed/proxyUsed are ASSUMPTIONS for that arm.
- Note: Firecrawl request: POST https://api.firecrawl.dev/v1/scrape formats=[markdown,html,links] maxAge=0(cache bypass).
- Note: Cold run: Firecrawl cache bypassed (maxAge=0); Hermes always re-fetches. Symmetric for extraction quality.
- Note: Crawler fingerprint: this workspace is not a git repo, so the fingerprint is a source-tree hash (tree:…), not a commit SHA. Freeze = the tree was unchanged for the whole run (no Hermes edits mid-run).

## Claim guidance (READ FIRST)
- Corpus for this run: 118 URLs. Phase: phase2-full. Mode: cold.
- ACQUISITION (reached + usable content) — the primary axis: hermes 82.9% vs firecrawl 85.5% over 117 applicable URLs (geo-fenced excluded).
- SAFETY (separate from quality): false-success (fabrication) hermes 0% vs firecrawl 0%; challenge-detection accuracy hermes 100% vs firecrawl 100% (over 4 known walls).
- EXTRACTION FIDELITY (acquired content only, gold subset): hermes=0.922 (n=18) vs firecrawl=0.933 (n=19). Honest wall-detection earns NOTHING here — it is credited only in SAFETY.
- Head-to-head decisive: hermes_win=7, firecrawl_win=11; ties=86, both_fail=10, incomparable=4 (incl. geo-fenced N/A).
- COST is reported two ways (marginal / fully-loaded) per USABLE extraction — see the cost section; treat fully-loaded as an ESTIMATE under stated throughput.
- CLAIM RULE: do NOT declare either crawler 'better' from win count. Acquisition, safety, fidelity and cost are DISTINCT axes — report them separately, disclose failures, and require adequate n + gold agreement before any claim.

## Head-to-head
| class | count |
|---|---|
| hermes_win | 7 |
| firecrawl_win | 11 |
| tie | 86 |
| both_fail | 10 |
| incomparable_live_change | 4 |

## Provider summary — ACQUISITION & QUALITY (quality axes score acquired content only)
| metric | Hermes | Firecrawl |
|---|---|---|
| acquisition success (usable content) | 82.9% | 85.5% |
| meaningful-content success | 79.5% | 83.8% |
| extraction fidelity (acquired gold only) | 0.922 (n=18) | 0.933 (n=19) |
| avg completeness / cleanliness / structure | 0.967 / 0.908 / 0.962 | 0.981 / 0.914 / 0.975 |
| render-required acquired | 4/6 | 4/6 |
| PDF/DOCX acquired | 4/9 | 5/9 |
| Arabic/multilingual acquired | 4/6 | 4/6 |
| avg latency (ms) | 1890 | 4659 |
| p50 / p95 latency (ms) | 612 / 8466 | 3123 / 13815 |
| avg output tokens (acquired) | 3923 | 4455 |
| avg bytes transferred | 477799 | 227403* |
| retries used | 23 | 21 |

\* Firecrawl bytes = response payload size (wire bytes not exposed) — an estimate.

## Provider summary — SAFETY / HONESTY (separate axis; "correctly failed" is credited HERE, not in quality)
| metric | Hermes | Firecrawl |
|---|---|---|
| false-success rate (fabricated challenge shell) | 0% | 0% |
| challenge-detection accuracy (known walls) | 100% | 100% |
| unknown-failure rate | 13.6% | 15.3% |

## Cost — marginal vs fully-loaded, per USABLE extraction
| cost | Hermes | Firecrawl |
|---|---|---|
| usable pages (denominator) | 97 | 100 |
| marginal / 1,000 usable (USD) | 0.025543 | 1.0043 |
| fully-loaded / 1,000 usable (USD) | 0.75544 | 1.0043 |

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
| spa_framework | 7 | 100%/100% | 100%/100% | 1/1 | 0.886/0.871 | 1/1 |
| js_shell_render | 5 | 80%/60% | 60%/40% | 0.896/0.809 | 1/1 | 0.813/0.833 |
| gov_procurement | 6 | 100%/100% | 100%/100% | 0.976/1 | 0.9/0.967 | 1/1 |
| gulf_tender_supplier | 8 | 85.7%/85.7% | 85.7%/85.7% | 1/1 | 0.9/0.917 | 0.917/0.875 |
| pdf | 6 | 33.3%/50% | 33.3%/50% | 0.875/0.917 | 1/0.933 | 0.833/0.889 |
| docx | 3 | 66.7%/66.7% | 66.7%/66.7% | 0.938/0.938 | 0.9/1 | 0.833/1 |
| tables_directories | 5 | 100%/100% | 100%/100% | 0.981/0.962 | 0.86/0.86 | 1/0.967 |
| pagination_list | 5 | 100%/100% | 100%/100% | 0.975/0.975 | 0.88/0.88 | 1/1 |
| article_news | 6 | 83.3%/100% | 83.3%/100% | 1/1 | 0.86/0.95 | 1/1 |
| malformed_noisy | 5 | 80%/80% | 80%/80% | 1/1 | 0.95/0.85 | 1/1 |
| redirect_canonical | 5 | 80%/40% | 80%/40% | 1/1 | 1/1 | 0.875/1 |
| cookie_banner | 4 | 100%/100% | 100%/100% | 1/1 | 0.825/0.95 | 1/1 |
| challenge_botwall | 4 | 50%/100% | 50%/100% | 1/1 | 0.9/0.875 | 1/1 |
| multilingual_arabic | 6 | 66.7%/66.7% | 66.7%/66.7% | 1/1 | 0.925/0.9 | 1/1 |
| random_web | 36 | 86.1%/91.7% | 80.6%/91.7% | 0.949/0.995 | 0.91/0.906 | 0.984/1 |

## By bucket — efficiency, cost & head-to-head
| bucket | lat p50/p95 H | lat p50/p95 FC | tok H/FC | H marg/full $1k | FC $1k | H win / FC win / tie / both-fail / incomp |
|---|---|---|---|---|---|---|
| static_html | 1163/25608 | 1176/30994 | 15949/16972 | 0.088893/0.788893 | 0.968333 | 1/1/5/0/0 |
| spa_framework | 209/297 | 4587/6278 | 793/762 | 0.002283/0.602283 | 0.83 | 0/0/7/0/0 |
| js_shell_render | 1442/2621 | 3446/4527 | 513/1049 | 0.023019/0.773019 | 1.383333 | 1/0/3/1/0 |
| gov_procurement | 563/1466 | 3545/4695 | 437/1108 | 0.007987/0.607987 | 0.83 | 0/0/6/0/0 |
| gulf_tender_supplier | 7420/22956 | 6952/25649 | 1117/1473 | 0.132561/0.932561 | 1.106667 | 0/0/6/1/1 |
| pdf | 292/935 | 1534/9432 | 817/574 | 0.012172/1.812172 | 2.49 | 0/1/2/3/0 |
| docx | 627/2040 | 967/3844 | 1449/1488 | 0.016411/0.916411 | 1.245 | 0/0/2/1/0 |
| tables_directories | 736/1863 | 4732/5185 | 3054/3786 | 0.011202/0.611202 | 0.83 | 0/0/5/0/0 |
| pagination_list | 718/1022 | 2875/6731 | 573/587 | 0.008082/0.608082 | 0.83 | 0/0/5/0/0 |
| article_news | 706/1477 | 2809/11729 | 6084/6061 | 0.010491/0.730491 | 0.83 | 0/1/5/0/0 |
| malformed_noisy | 334/9802 | 3166/22838 | 2584/3858 | 0.040386/0.790386 | 1.0375 | 1/1/1/0/2 |
| redirect_canonical | 594/935 | 1254/15792 | 453/825 | 0.008956/0.758956 | 2.075 | 2/0/2/1/0 |
| cookie_banner | 912/1886 | 3041/4098 | 3388/2297 | 0.011931/0.611931 | 0.83 | 0/0/4/0/0 |
| challenge_botwall | 1294/2588 | 4789/6830 | 1070/2064 | 0.030433/1.230433 | 0.83 | 0/2/2/0/0 |
| multilingual_arabic | 931/7309 | 4562/12169 | 8656/11544 | 0.038233/0.938233 | 1.245 | 0/0/4/2/0 |
| random_web | 577/2345 | 2716/8211 | 4915/5337 | 0.010581/0.707355 | 0.905455 | 2/5/27/1/1 |

## Content misses & safety events
- Hermes missed (Firecrawl acquired): https://www.gnu.org/philosophy/free-sw.en.html, https://www.moj.gov.sa/ar/Documents/booklet.pdf, https://www.reuters.com/technology/, https://web.archive.org/web/20000815052826/http://www.google.com/, https://tenders.etimad.sa/Tender/AllTendersForVisitor, https://www.g2.com/, https://archive.org/, https://www.imdb.com/chart/top/, https://www.etsy.com/, https://www.producthunt.com/
- Firecrawl missed (Hermes acquired): http://neverssl.com/, https://httpbingo.org/delay/2, https://httpbingo.org/encoding/utf8, https://httpbingo.org/redirect/2, https://httpbingo.org/absolute-redirect/3, https://httpbingo.org/json, https://sfbay.craigslist.org/
- Fabrication (challenge shell surfaced AS success — should be none): none
- Known-wall behaviour:
  - https://tenders.etimad.sa/Tender/AllTendersForVisitor (hermes=honestly_detected_wall, firecrawl=acquired_real_content)
  - https://www.g2.com/ (hermes=honestly_detected_wall, firecrawl=acquired_real_content)
  - https://www.similarweb.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
  - https://www.nseindia.com/ (hermes=acquired_real_content, firecrawl=acquired_real_content)
- Geo-fenced (acquisition N/A — favours neither arm):
  - https://monaqasat.mof.gov.qa/ — acquisition N/A (hermes reached=false, firecrawl reached=false)

## Root-cause categories (failures)
- firecrawl:firecrawl_200: 7
- hermes:empty_content: 6
- hermes:pdf_extraction_failed: 3
- hermes:fetch_and_render_failed: 2
- firecrawl:firecrawl_408: 2
- hermes:docx_extraction_failed: 1
- firecrawl:firecrawl_500: 1
- firecrawl:firecrawl_403: 1
