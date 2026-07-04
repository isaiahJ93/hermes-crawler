# News Feed & Trigger Expansion (Move 1)

`src/leads/discovery/feeds.ts` — publisher-specific feed/newsroom discovery that
never relies on guessed paths alone.

## Discovery
For each source: mine `<link rel="alternate" rss/atom>` tags, feed-ish and
newsroom anchors from the base page; mine `Sitemap:` lines from robots.txt;
prepend seeded newsroom `discoveryUrls`. Candidates are deduped (seeds first).

## Probe & classify (8 honest classes)
`classifyCandidate` fetches each candidate and returns one of:
`valid_feed` · `sitemap_news` · `newsroom_crawl` (HTML index with ≥3 dated
article links) · `no_feed_found` · `blocked` (bot challenge / 403) ·
`login_required` (401) · `malformed` (parseable XML, zero items) · `stale`
(newest item older than 120 days). Feed items are parsed by the existing intel
`discoverFromXml`; language (ar/en) and cadence (daily/weekly/monthly) inferred
from item titles and dates. **A guessed path that 404s is classified
`no_feed_found` and never saved as a configured feed.**

## Persistence
`saveDiscoveredFeeds` writes only WORKING urls into `ResearchSource.discoveryUrls`
plus a `feedDiscovery` block (outcome, working list, lastRunAt). The seed refresh
no longer touches `discoveryUrls`, so discovered feeds survive re-seeding.

## Seeds (12 new, real)
Publishers: Arab News, Saudi Gazette, Gulf Times, Times of Oman, Gulf Daily
News, DatacenterDynamics, MEP Middle East, Utilities ME. Buyer/government
newsrooms (OFFICIAL): ADNOC, DEWA, ENEC, Ashghal. baseUrl = the real domain;
feed existence is determined live, never asserted.

## Trigger quality
Every trigger already carries canonical source URL, published + detected dates,
source authority, entity links, decay (per-type windows), commercial
implication, confidence; news-tier confidence capped at 0.8; expired triggers
never count (QA STALE_WHY_NOW). Tests: `test/unit/leads/feeds.test.ts`
(11 cases — mining, classification, stale rejection, malformed, blocked vs
login, newsroom fallback, Arabic, end-to-end, no-feed honesty, D2 budget).

## Status
Discovery engine + classification + persistence proven by fixtures. Live feed
yield depends on each publisher actually exposing a feed/newsroom — measured
honestly in the expanded pilot (docs/EXPANDED_LEAD_PILOT_REPORT.md).
