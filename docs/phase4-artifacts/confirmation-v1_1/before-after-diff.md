# Before/after diff — baseline `h2h-2026-07-02T23-00-27-488Z-895edc` → improved `h2h-2026-07-03T03-20-28-022Z-8a4e2f`

## Totals (n=211)
| metric | baseline | improved | Δ |
|---|---|---|---|
| native acquisitions | 190 | 198 | +8 |
| system acquisitions | 193 | 198 | +5 |
| fallback-assisted | 3 | 0 | -3 |

## REGRESSIONS (native acquire → fail) — must be zero: **2**
- ⚠ v11-pdf-orimi (pdf) https://www.orimi.com/pdf-test.pdf — base=native → imp=fetch_and_render_failed
- ⚠ v11-srv-gutenberg (server_rendered_apps) https://www.gutenberg.org/ — base=native → imp=fetch_and_render_failed

## Improvements (fail → native acquire): 10
- v11-ng-material (angular) https://material.angular.io/ — base=fail → imp=native/playwright
- v11-wc-webcomponents (web_components) https://www.webcomponents.org/ — base=empty_content → imp=native/playwright
- v11-inf-quotes-scroll (infinite_scroll) https://quotes.toscrape.com/scroll — base=fail → imp=native/playwright
- v11-xlsx-filesamples (xlsx_csv) https://filesamples.com/samples/document/xlsx/sample3.xlsx — base=fail → imp=native/xlsx
- v11-static-kernel (static_html) https://www.kernel.org/ — base=fail → imp=native/fetch
- v11-srv-express (server_rendered_apps) https://expressjs.com/ — base=empty_content → imp=native/fetch
- v11-json-joke (json_xml_text) https://official-joke-api.appspot.com/random_joke — base=fail → imp=native/json
- v11-xlsx-filesamples-1 (xlsx_csv) https://filesamples.com/samples/document/xlsx/sample1.xlsx — base=fail → imp=native/xlsx
- v11-cjk-yahoojp (multilingual_cjk) https://www.yahoo.co.jp/ — base=fail → imp=native/fetch
- v11-rl-gitlab (rate_limited_public) https://gitlab.com/explore — base=fail → imp=native/playwright

## Fallback eliminated by native improvement: 0

## Per-bucket native acquisition Δ
| bucket | n | base native | imp native | Δ |
|---|---|---|---|---|
| pdf | 8 | 7 | 6 | -1 |
| static_html | 12 | 11 | 12 | +1 |
| angular | 10 | 9 | 10 | +1 |
| web_components | 10 | 9 | 10 | +1 |
| infinite_scroll | 4 | 3 | 4 | +1 |
| json_xml_text | 12 | 9 | 10 | +1 |
| multilingual_cjk | 8 | 7 | 8 | +1 |
| rate_limited_public | 8 | 6 | 7 | +1 |
| xlsx_csv | 5 | 3 | 5 | +2 |
