# Phase-3 Failure Manifest + Wall Root-Cause Report

Every Hermes non-acquisition from the **frozen Phase-2 cold run** (corpus v1.0.0,
`bench/results/…cc3226`), live-verified 2026-07-03. Baseline commit `9bf0372`,
Phase-3 commit `1ac3687`.

**Headline finding:** most disclosed "PDF/DOCX/Arabic weaknesses" are **dead URLs
(corpus rot)** — a `.pdf`/`.docx`/article URL that now serves a 404 HTML page —
*not* native parser or decode bugs. The genuine native gaps are: web-component
(shadow-DOM) SPAs, and bot walls (addressed via the approved fallback). The
parsers and Arabic decode are proven correct on live files/fixtures.

| # | URL | bucket | Phase-2 errorClass | Firecrawl (P2) | live status (2026-07-03) | root cause | attribution | acquisition route | compliance |
|---|---|---|---|---|---|---|---|---|---|
| 1 | un.org …MigrationStock2019…pdf | pdf | pdf_extraction_failed | empty(200) | **HTTP 404 → HTML** | dead link; `.pdf` served 404 HTML | target-side | none (dead); now classified `document_http_error` | none |
| 2 | nasa.gov …fy23-agency…report.pdf | pdf | pdf_extraction_failed | empty(200) | **HTTP 404**, 0 bytes | dead link | target-side | none; `document_http_error` | none |
| 3 | moj.gov.sa/ar/Documents/booklet.pdf | pdf | pdf_extraction_failed | acquired | **302 → filenotfoundpage.aspx** | moved/dead (Arabic) | target-side | none; `content_type_mismatch` | none |
| 4 | w3.org …dummy.pdf | pdf | pdf (partial) | fail | valid `%PDF`, ~1 line | legitimately minimal/near-empty PDF | target-side | correctly `scanned_ocr_required`/minimal | none |
| 5 | file-examples.com …file-sample_100kB.docx | docx | docx_extraction_failed | empty(200) | **HTTP 404 → HTML** | dead link; `.docx` served 404 HTML | target-side | none; `document_http_error` | none |
| 6 | u.ae/ar-ae | multilingual_arabic | playwright empty | empty(200) | **HTTP 404** (Arabic body) | wrong/rotted path (real path ≠ /ar-ae) | target-side | corpus URL fix (not frozen) | none |
| 7 | zh.wikipedia …網頁擷取 | multilingual_arabic | playwright empty | empty(200) | **HTTP 404** | rotted/percent-encoded title | target-side | corpus URL fix | none |
| 8 | archive.org | random_web | empty_content | acquired | 200, `<app-root>` **closed shadow DOM** | web-component SPA; closed shadow roots unreadable by page.content()/innerText | ours (hard limit) | shadow-DOM text fallback added (helps OPEN shadow); closed remains unavailable | none |
| 9 | imdb.com/chart/top | random_web | empty_content | acquired | **HTTP 202** (soft bot-block) | Amazon/IMDb throttles suspected bots | target-side | honest unavailable (not a challenge shell) | none |
| 10 | httpbingo.org/status/200 | random_web | empty_content | 500 | 200, **empty body by design** | endpoint returns no content | target-side | correctly not-acquired (nothing exists) | none |
| 11 | gnu.org/philosophy/free-sw.en.html | static_html | fetch_and_render_failed | acquired | **curl also times out (25s)** from this env | slow/throttled from our network path | target-side/env | retry/backoff; not a client-correctness bug | none |
| 12 | scrapingclub …infinite_scroll | js_shell_render | playwright empty | empty(200) | JS infinite-scroll list | needs scroll interaction; both arms thin | ours (partial) | scroll action (future); low priority | none |
| 13 | web.archive.org/2000/google | malformed_noisy | playwright empty | acquired | archived 2000 snapshot | heavy archival wrapper; render thin | ours (partial) | low priority | none |
| 14 | httpbingo.org/redirect-to?…example.com | redirect_canonical | playwright | fail | **200 → example.com (125 chars)** | followed redirect; example.com tiny | resolved | now `partial` (works); target is small | none |
| 15 | tenders.etimad.sa/…Visitor | challenge_botwall | honestly_detected_wall | acquired | **HTTP 200 Imperva `/TSPD/`** | genuine Imperva bot wall | target-side (wall) | **approved fallback** (Stage E); Imperva bypass intermittent | public; allowed |
| 16 | g2.com | challenge_botwall | honestly_detected_wall | acquired | **HTTP 403 Cloudflare `challenge-platform`** | genuine Cloudflare wall | target-side (wall) | **approved fallback** → acquired ✓ | public; allowed |
| 17 | similarweb.com | challenge_botwall | (acquired both) | acquired | **HTTP 200, 926KB, NO wall markers** | NOT actually walled from a clean client | resolved | native accessible; corpus mislabel | none |
| 18 | nseindia.com | challenge_botwall | (acquired both) | acquired | **HTTP 403** custom block | aggressive bot defense (403) | target-side (wall) | approved fallback if allowlisted | public |
| 19 | etsy.com | random_web | honestly_detected_wall | acquired | bot wall | genuine wall | target-side (wall) | approved fallback (allowlisted) | public |
| 20 | producthunt.com | random_web | honestly_detected_wall/playwright | acquired | bot wall | genuine wall | target-side (wall) | approved fallback (allowlisted) | public |
| 21 | reuters.com/technology | article_news | empty_content (wall) | acquired | bot wall | genuine wall | target-side (wall) | approved fallback (allowlisted) | public |

## Attribution summary

- **Target-side dead URLs (corpus rot):** #1, #2, #3, #5, #6, #7 — 6 of the "PDF/DOCX/Arabic" failures. Native cannot acquire content that no longer exists; the fix is honest classification (done) + a corpus refresh (v1.1.0, kept OUT of the frozen before/after).
- **Target-side walls:** #15, #16, #18, #19, #20, #21 — addressed via the approved, budget-capped Firecrawl fallback (Stage E), reported separately from native.
- **Ours (hard render limit):** #8 archive.org (closed shadow DOM) — shadow-DOM fallback added for the common OPEN-shadow case; closed shadow roots remain honestly unavailable.
- **Ours (partial / low priority):** #12 infinite-scroll, #13 archived wrapper.
- **Legitimately minimal / by design:** #4 near-empty PDF, #10 empty-body endpoint.
- **Resolved / mislabeled:** #14 redirect works, #17 similarweb accessible.

## Wall root-cause (Stage A — client-correctness, confirmed NOT our bug)

Controlled diff testing with a clean browser-like client (full headers, HTTP/2,
compression, no empty Cookie) still hits the walls: etimad → HTTP 200 with F5/
Imperva `/TSPD/`; g2 → HTTP 403 Cloudflare `challenge-platform`. These are genuine
managed bot defenses, not a Hermes header/cookie/TLS defect. The one
client-correctness defect in this class — an empty `Cookie:` header tripping F5 —
was already fixed in Phase 2 (`stripEmptyCookie` in the secure dispatcher).
similarweb is NOT walled from a clean client (served 926KB), so it is a corpus
mislabel, not a wall.
