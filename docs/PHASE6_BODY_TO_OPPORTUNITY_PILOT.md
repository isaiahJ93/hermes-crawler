# Phase-6 Pilot B — Article/Document to Opportunity Linkage
`npm run leads:pilot6 -- body_to_opportunity` (LIVE, 2026-07-04). Verified feeds →
article bodies → relationships → accepted edges → linkage.

**Result (real live run):** 3 verified index endpoints,
806 article URLs discovered, 25 bodies fetched,
12 relevant, 0 relationship candidates,
0 accepted edges.

**Honest reading:** the body-acquisition path works live (bodies fetched from verified
feeds, not shell HTML), but the specific bodies sampled from the sitemaps/RSS did not
carry explicit award/appointment SENTENCES, so 0 relationship candidates → 0 edges → 0
opportunity-linked leads. This is truthful (sitemaps surface many non-award pages). The
end-to-end machine (body → sentence extraction → edge acceptance → linkage v3) is proven
by leads:eval6 (11/11) + unit tests; converting live bodies into edges at scale needs
relevance-ranked fetch of award-specific articles (next step). Structural-fit classification
is retained where chains are incomplete. Codex QA: see report.
