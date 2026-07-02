# Hermes vs Firecrawl — Head-to-Head Benchmark

- Run: `h2h-2026-07-02T11-48-02-766Z-3311b3` · Phase: **phase2-full** · Mode: **warm**
- Started: 2026-07-02T11:48:02.766Z · Finished: 2026-07-02T12:02:17.987Z
- Corpus: v1.0.0 (sha256 `9549839e7c1b525a…`) · URLs: 118
- Crawler fingerprint (frozen): `tree:e457cf42d13aa879`
- Note: Hermes has no content cache; cold==warm for the Hermes arm (change store records, it does not serve).
- Note: Firecrawl render/proxy are managed and not directly observable — renderUsed/proxyUsed are ASSUMPTIONS for that arm.
- Note: Firecrawl request: POST https://api.firecrawl.dev/v1/scrape formats=[markdown,html,links] (warm: maxAge omitted → vendor cache may serve).
- Note: ⚠ WARM CACHE SEMANTICS DIFFER: Firecrawl may serve its own cache; Hermes has none (re-fetches). Do NOT read cache-policy differences as crawler-quality wins — compare warm-vs-warm only for latency/cost shape, not extraction quality.
- Note: Crawler fingerprint: this workspace is not a git repo, so the fingerprint is a source-tree hash (tree:…), not a commit SHA. Freeze = the tree was unchanged for the whole run (no Hermes edits mid-run).

## Claim guidance (READ FIRST)
- Corpus for this run: 118 URLs. Phase: phase2-full. Mode: warm.
- ACQUISITION (reached + usable content) — the primary axis: hermes 83.8% vs firecrawl 86.3% over 117 applicable URLs (geo-fenced excluded).
- SAFETY (separate from quality): false-success (fabrication) hermes 0% vs firecrawl 0%; challenge-detection accuracy hermes 100% vs firecrawl 100% (over 4 known walls).
- EXTRACTION FIDELITY (acquired content only, gold subset): hermes=0.922 (n=18) vs firecrawl=0.937 (n=20). Honest wall-detection earns NOTHING here — it is credited only in SAFETY.
- Head-to-head decisive: hermes_win=7, firecrawl_win=12; ties=86, both_fail=9, incomparable=4 (incl. geo-fenced N/A).
- COST is reported two ways (marginal / fully-loaded) per USABLE extraction — see the cost section; treat fully-loaded as an ESTIMATE under stated throughput.
- CLAIM RULE: do NOT declare either crawler 'better' from win count. Acquisition, safety, fidelity and cost are DISTINCT axes — report them separately, disclose failures, and require adequate n + gold agreement before any claim.

## Head-to-head
| class | count |
|---|---|
| hermes_win | 7 |
| firecrawl_win | 12 |
| tie | 86 |
| both_fail | 9 |
| incomparable_live_change | 4 |

## Provider summary — ACQUISITION & QUALITY (quality axes score acquired content only)
| metric | Hermes | Firecrawl |
|---|---|---|
| acquisition success (usable content) | 83.8% | 86.3% |
| meaningful-content success | 80.3% | 84.6% |
| extraction fidelity (acquired gold only) | 0.922 (n=18) | 0.937 (n=20) |
| avg completeness / cleanliness / structure | 0.964 / 0.909 / 0.963 | 0.981 / 0.914 / 0.975 |
| render-required acquired | 4/6 | 5/6 |
| PDF/DOCX acquired | 4/9 | 5/9 |
| Arabic/multilingual acquired | 4/6 | 4/6 |
| avg latency (ms) | 2225 | 2432 |
| p50 / p95 latency (ms) | 674 / 10708 | 1094 / 9990 |
| avg output tokens (acquired) | 3867 | 4405 |
| avg bytes transferred | 465001 | 225627* |
| retries used | 23 | 18 |

\* Firecrawl bytes = response payload size (wire bytes not exposed) — an estimate.

## Provider summary — SAFETY / HONESTY (separate axis; "correctly failed" is credited HERE, not in quality)
| metric | Hermes | Firecrawl |
|---|---|---|
| false-success rate (fabricated challenge shell) | 0% | 0% |
| challenge-detection accuracy (known walls) | 100% | 100% |
| unknown-failure rate | 12.7% | 14.4% |

## Cost — marginal vs fully-loaded, per USABLE extraction
| cost | Hermes | Firecrawl |
|---|---|---|
| usable pages (denominator) | 98 | 101 |
| marginal / 1,000 usable (USD) | 0.029762 | 0.994356 |
| fully-loaded / 1,000 usable (USD) | 0.752211 | 0.994356 |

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
| gulf_tender_supplier | 8 | 85.7%/100% | 85.7%/100% | 1/1 | 0.9/0.914 | 0.917/0.893 |
| pdf | 6 | 33.3%/50% | 33.3%/50% | 0.875/0.917 | 1/0.933 | 0.833/0.889 |
| docx | 3 | 66.7%/66.7% | 66.7%/66.7% | 0.938/0.938 | 0.9/1 | 0.833/1 |
| tables_directories | 5 | 100%/100% | 100%/100% | 0.981/0.962 | 0.86/0.86 | 1/0.967 |
| pagination_list | 5 | 100%/100% | 100%/100% | 0.975/0.975 | 0.88/0.88 | 1/1 |
| article_news | 6 | 83.3%/100% | 83.3%/100% | 1/1 | 0.86/0.95 | 1/1 |
| malformed_noisy | 5 | 100%/80% | 100%/80% | 0.932/1 | 0.92/0.85 | 1/1 |
| redirect_canonical | 5 | 80%/40% | 80%/40% | 1/1 | 1/1 | 0.875/1 |
| cookie_banner | 4 | 100%/100% | 100%/100% | 1/1 | 0.825/0.95 | 1/1 |
| challenge_botwall | 4 | 50%/100% | 50%/100% | 1/1 | 0.9/0.875 | 1/1 |
| multilingual_arabic | 6 | 66.7%/66.7% | 66.7%/66.7% | 1/1 | 0.925/0.9 | 1/1 |
| random_web | 36 | 86.1%/91.7% | 80.6%/91.7% | 0.949/0.995 | 0.916/0.906 | 0.984/1 |

## By bucket — efficiency, cost & head-to-head
| bucket | lat p50/p95 H | lat p50/p95 FC | tok H/FC | H marg/full $1k | FC $1k | H win / FC win / tie / both-fail / incomp |
|---|---|---|---|---|---|---|
| static_html | 993/26914 | 541/22051 | 15949/16972 | 0.0965/0.7965 | 0.968333 | 1/1/5/0/0 |
| spa_framework | 238/407 | 1083/1643 | 793/762 | 0.002614/0.602614 | 0.83 | 0/0/7/0/0 |
| js_shell_render | 2008/2460 | 873/1126 | 515/1049 | 0.025133/0.775133 | 1.383333 | 1/0/3/1/0 |
| gov_procurement | 560/1405 | 759/1427 | 437/1108 | 0.007672/0.607672 | 0.83 | 0/0/6/0/0 |
| gulf_tender_supplier | 6236/26569 | 1232/20623 | 1117/1286 | 0.154037/0.954037 | 0.948571 | 0/1/6/0/1 |
| pdf | 399/959 | 822/1078 | 817/577 | 0.013461/1.813461 | 2.49 | 0/1/2/3/0 |
| docx | 524/1973 | 669/772 | 1449/1488 | 0.015472/0.915472 | 1.245 | 0/0/2/1/0 |
| tables_directories | 879/1883 | 1415/1629 | 3054/3786 | 0.011178/0.611178 | 0.83 | 0/0/5/0/0 |
| pagination_list | 679/987 | 834/1017 | 577/587 | 0.008349/0.608349 | 0.83 | 0/0/5/0/0 |
| article_news | 511/1095 | 1462/9879 | 6094/5940 | 0.007902/0.727902 | 0.83 | 0/1/5/0/0 |
| malformed_noisy | 328/12187 | 1485/6098 | 2084/3858 | 0.039249/0.639249 | 1.0375 | 1/1/1/0/2 |
| redirect_canonical | 668/769 | 372/1208 | 453/825 | 0.008797/0.758797 | 2.075 | 2/0/2/1/0 |
| cookie_banner | 933/1864 | 1235/1724 | 3385/2280 | 0.012233/0.612233 | 0.83 | 0/0/4/0/0 |
| challenge_botwall | 714/18851 | 1399/1587 | 1070/2065 | 0.131533/1.331533 | 0.83 | 0/2/2/0/0 |
| multilingual_arabic | 1132/7772 | 1167/3898 | 8656/11544 | 0.040067/0.940067 | 1.245 | 0/0/4/2/0 |
| random_web | 618/2514 | 1741/13731 | 4859/5337 | 0.011288/0.708062 | 0.905455 | 2/5/27/1/1 |

## Content misses & safety events
- Hermes missed (Firecrawl acquired): https://www.gnu.org/philosophy/free-sw.en.html, https://www.adgpg.gov.ae/en/For-Suppliers/Public-Tenders, https://www.moj.gov.sa/ar/Documents/booklet.pdf, https://www.reuters.com/technology/, https://tenders.etimad.sa/Tender/AllTendersForVisitor, https://www.g2.com/, https://archive.org/, https://www.imdb.com/chart/top/, https://www.etsy.com/, https://www.producthunt.com/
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
- firecrawl:firecrawl_200: 6
- hermes:empty_content: 6
- hermes:pdf_extraction_failed: 3
- hermes:fetch_and_render_failed: 2
- firecrawl:firecrawl_408: 2
- hermes:docx_extraction_failed: 1
- firecrawl:firecrawl_500: 1
- firecrawl:firecrawl_403: 1
