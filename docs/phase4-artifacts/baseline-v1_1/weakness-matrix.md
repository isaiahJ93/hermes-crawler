# Firecrawl-win / Hermes-weakness matrix (Phase 4B)
Source run: `h2h-2026-07-02T23-00-27-488Z-895edc` · cases: 18

## By cause
| cause | count | actionable (native fix) |
|---|---|---|
| genuinely_unavailable | 5 | no (target-side/unavailable) |
| extraction_readability | 3 | yes |
| mime | 3 | yes |
| document_parser | 2 | yes |
| shadow_dom | 1 | yes |
| infinite_scroll_interaction | 1 | yes |
| redirect_canonical | 1 | yes |
| acquisition_routing | 1 | yes |
| encoding | 1 | yes |

By kind: {"native_non_acquisition":18}. Confirmed native-actionable: **13**.

## Cases
| bucket | cause | kind | corpusId | note |
|---|---|---|---|---|
| server_rendered_apps | acquisition_routing | native_non_acquisition | v11-srv-express | native=empty_content mode=fetch render=false http=200; fc=acq |
| xlsx_csv | document_parser | native_non_acquisition | v11-xlsx-filesamples | native=no-content mode=none render=false http=200; fc=acq |
| xlsx_csv | document_parser | native_non_acquisition | v11-xlsx-filesamples-1 | native=no-content mode=none render=false http=200; fc=acq |
| multilingual_cjk | encoding | native_non_acquisition | v11-cjk-yahoojp | native=no-content mode=fetch render=false http=200; fc=acq |
| angular | extraction_readability | native_non_acquisition | v11-ng-material | native=no-content mode=playwright render=true http=200; fc=acq |
| rate_limited_public | extraction_readability | native_non_acquisition | v11-rl-crates | native=empty_content mode=playwright render=true http=200; fc=acq |
| minimal_empty | extraction_readability | native_non_acquisition | v11-min-status200 | native=empty_content mode=playwright render=true http=200; fc=fail |
| pdf | genuinely_unavailable | native_non_acquisition | v11-pdf-africau | native=content_type_mismatch mode=pdf render=false http=202; fc=fail |
| minimal_empty | genuinely_unavailable | native_non_acquisition | v11-min-base64 | native=no-content mode=playwright render=true http=200; fc=fail |
| minimal_empty | genuinely_unavailable | native_non_acquisition | v11-min-uuid | native=no-content mode=playwright render=true http=200; fc=fail |
| static_html | genuinely_unavailable | native_non_acquisition | v11-static-kernel | native=no-content mode=fetch render=false http=200; fc=fail |
| rate_limited_public | genuinely_unavailable | native_non_acquisition | v11-rl-gitlab | native=no-content mode=playwright render=true http=200; fc=fail |
| infinite_scroll | infinite_scroll_interaction | native_non_acquisition | v11-inf-quotes-scroll | native=no-content mode=playwright render=true http=200; fc=acq |
| json_xml_text | mime | native_non_acquisition | v11-text-httpbingo | native=no-content mode=playwright render=true http=200; fc=fail |
| json_xml_text | mime | native_non_acquisition | v11-json-joke | native=no-content mode=playwright render=true http=200; fc=fail |
| json_xml_text | mime | native_non_acquisition | v11-xml-w3schools | native=no-content mode=playwright render=true http=200; fc=fail |
| redirects_canonical | redirect_canonical | native_non_acquisition | v11-red-to | native=no-content mode=playwright render=true http=200; fc=fail |
| web_components | shadow_dom | native_non_acquisition | v11-wc-webcomponents | native=empty_content mode=playwright render=true http=200; fc=acq |
