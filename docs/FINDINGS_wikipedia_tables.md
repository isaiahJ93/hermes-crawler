# Investigation: the "wikipedia-tables" benchmark miss

**Question (from review):** the `wikipedia-tables` bench row escalated to render but
no table survived to markdown. Is this Wikipedia-specific, or a general Turndown
table-path weakness? (Tables are on Hermes' keep-list.)

**Answer: neither. It was a dead (404) corpus URL with no tables. No code fix warranted.**

## Evidence
The corpus URL was `https://en.wikipedia.org/wiki/List_of_data_centers`:

| Check | Result |
|---|---|
| HTTP status | **404** — the article does not exist (Wikipedia's "no such article" page) |
| `<table>` in raw HTML | **0** (wikitable 0, sortable 0) |
| tables after `htmlCleanup` (main / all) | 0 / 0 — nothing was stripped; there were none |
| markdown table produced | false — correct, there was no table |
| **CONTROL** — plain `<table>` → markdown | **true** (Turndown GFM converts standard tables) |
| **Real wikitable page** (`List_of_countries_by_GDP_(nominal)`, 200) → markdown | **true**, ~7 tables, 160 KB markdown |

So:
- The crawler behaved correctly: a 404/stub page is thin → it escalated to render →
  render also returned no table (there was none) → "no table in markdown" is the
  *right* answer for that page.
- Turndown's table path is **not** weak: it converts both standard HTML tables
  (w3schools control + isolated snippet) and Wikipedia **wikitable** markup (the GDP
  page yields ~7 markdown tables). No Wikipedia-specific gap either.

## Action taken
Corpus fix only (benchmark-input maintenance, not a speculative code change): the
dead URL was replaced in `bench/corpus.ts` with a confirmed table-heavy page,
`https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)`. The failure mode
("tables lost in extraction") did not reproduce and is not open.

## Note for the real-corpus run
This is a reminder that dead/redirected URLs will surface as `thin`/`no-table` rows.
When the operator's real Hermes seed list lands, expect some URLs to 404/redirect
over time; the bench flags them, and they should be pruned or refreshed rather than
read as extraction failures.
