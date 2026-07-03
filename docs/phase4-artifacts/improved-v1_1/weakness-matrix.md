# Firecrawl-win / Hermes-weakness matrix (Phase 4B)
Source run: `h2h-2026-07-03T02-45-04-266Z-d3848e` · cases: 12

## By cause
| cause | count | actionable (native fix) |
|---|---|---|
| genuinely_unavailable | 4 | no (target-side/unavailable) |
| target_side_block | 3 | no (target-side/unavailable) |
| mime | 2 | yes |
| redirect_canonical | 1 | yes |
| acquisition_routing | 1 | yes |
| rate_limit_network | 1 | yes |

By kind: {"native_non_acquisition":12}. Confirmed native-actionable: **5**.

## Cases
| bucket | cause | kind | corpusId | note |
|---|---|---|---|---|
| minimal_empty | acquisition_routing | native_non_acquisition | v11-min-status200 | native=empty_content mode=text render=false http=200; fc=fail |
| pdf | genuinely_unavailable | native_non_acquisition | v11-pdf-africau | native=content_type_mismatch mode=pdf render=false http=202; fc=fail |
| rate_limited_public | genuinely_unavailable | native_non_acquisition | v11-rl-crates | native=no-content mode=text render=false http=403; fc=fail |
| minimal_empty | genuinely_unavailable | native_non_acquisition | v11-min-base64 | native=no-content mode=text render=false http=200; fc=fail |
| minimal_empty | genuinely_unavailable | native_non_acquisition | v11-min-uuid | native=no-content mode=json render=false http=200; fc=fail |
| json_xml_text | mime | native_non_acquisition | v11-text-httpbingo | native=no-content mode=text render=false http=200; fc=fail |
| json_xml_text | mime | native_non_acquisition | v11-xml-w3schools | native=no-content mode=xml render=false http=200; fc=fail |
| server_rendered_apps | rate_limit_network | native_non_acquisition | v11-srv-gutenberg | native=fetch_and_render_failed mode=none render=false http=?; fc=fail |
| redirects_canonical | redirect_canonical | native_non_acquisition | v11-red-to | native=no-content mode=playwright render=true http=200; fc=fail |
| challenge_walls | target_side_block | native_non_acquisition | v11-wall-etimad | native=no-content mode=playwright render=true http=200; fc=fail |
| challenge_walls | target_side_block | native_non_acquisition | v11-wall-g2 | native=empty_content mode=playwright render=true http=403; fc=fail |
| challenge_walls | target_side_block | native_non_acquisition | v11-wall-yelp | native=empty_content mode=playwright render=true http=403; fc=fail |
