# Phase-4 Pilot A — Live Project-Chain
`npm run leads:pilot4 -- project_chain` (LIVE, 2026-07-04). UAE+SA data-centre/
energy/utilities project sources. Caps ≤50 projects/250 companies/75 enriched/20
promotable.

**Result (real live run):** 5 project sources attempted →
**2 acquired live** (Mubadala, NEOM newsrooms),
3 honestly classified `blocked` (EWEC, RCU, TAQA —
WAF/render walls). 1 relevant entity surfaced;
0 chain edges from landing pages.

**Honest reading:** the live source-execution layer works — reachable sources
acquire, walled sources are classified, none silently skipped. Zero chain edges is
truthful: newsroom LANDING pages don't carry "main contract awarded to X LLC"
relationship sentences; those live in individual articles, which a bounded
landing-page slice does not deep-crawl. Turning this into chain edges needs
per-article render-crawl of the reachable newsrooms (next step). Codex QA: ACCEPT.
