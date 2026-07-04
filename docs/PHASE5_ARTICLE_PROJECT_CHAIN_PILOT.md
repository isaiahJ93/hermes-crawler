# Phase-5 Pilot A — Article-to-Project-Chain
`npm run leads:pilot5 -- article_chain` (LIVE, 2026-07-04). Mubadala/NEOM +
project newsrooms. Caps ≤10 sources/250 article URLs/100 articles/50 edges/20 opp-linked.

**Result (real live run):** 5 sources → 2 reachable
(Mubadala, NEOM), 3 blocked (EWEC/RCU/TAQA WAF). 4 article
URLs discovered, 0 relevant, 0 relationship edges.

**Honest reading:** the article-discovery machine ran live (discovered + canonicalised +
relevance-filtered URLs), but Mubadala/NEOM are JS-heavy SPA newsrooms whose article grids
load client-side — few static article links survive in rendered HTML, and none carried
commercial-signal terms in title/URL. Zero edges is truthful. Next step: register these
newsrooms' RSS/news-sitemap feed endpoints (article-discovery already supports those routes)
so the article INDEX is read from the feed, not the SPA shell. Codex QA: ACCEPT.
