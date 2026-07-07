# Australian Hermes — Operator Decisions Required

**Date:** 2026-07-07 · Audit complete; nothing below was executed. Each decision lists the recommendation and what it unblocks.

| # | Decision | Options | Recommendation | Unblocks |
|---|---|---|---|---|
| 1 | Ratify the audit’s primary verdict + separation architecture | accept / amend | Accept: shared core + `vaultrygulfintelligence` + `vaultryaustraliaintelligence`, **no generic profile** | everything |
| 2 | Rename `vaultrycommercialintelligence` → `vaultrygulfintelligence` | rename / keep name | **Rename** (identity is already Gulf; generic name is the hazard). Timing: before the AU profile exists | A1 |
| 3 | Approve the P0 shared-core changes (D1-D6) — all additive, Gulf-eval-byte-identical stop conditions | approve / defer / amend | Approve D1-D3 first (AU enum, fail-closed geography, jurisdiction partitioning); D4 (signal rename) only with the byte-identical guarantee | D-stage |
| 4 | Storage partitioning approach | jurisdiction column + id prefix (recommended) / separate schema / separate DB | Column + prefix + lint — smallest additive change preserving all Phase-8 tooling | D3 |
| 5 | Australian source slice — ratify the initial admission list (AusTender, VIC/QLD/WA/SA portals, ANZIP, ICN, 2-3 utilities/transport, tier-one newsrooms, Supply Nation/NIAA public pages, 2-3 AU feeds) | ratify / edit list | Ratify E1-E5 with AusTender first; buy.nsw depth stays operator-assisted | E-stage |
| 6 | Login-gated AU registries (Indigenous Business Direct, buy.nsw Supplier Hub, VendorPanel-class) | operator-assisted accounts (you supply lawful access + export) / stay public-only | Operator-assisted, same pattern as Dubai eSupply/Bahrain eTendering — never scraped by the agent | E4 depth, Indigenous overlay recall |
| 7 | Indigenous-status claim-class taxonomy (`certified_supply_nation` / `registered_directory` / `self_described` / `unverified_third_party`) + hard non-inference rules as QA gates | ratify wording / amend | Ratify as written in the Indigenous audit — these become gate + lint text | C8 |
| 8 | AU gold corpus v1 ratification protocol | reuse v6 staged→ratify flow | Reuse (staged `ratified:false` until your session) | F3 |
| 9 | Decodo AU egress | keep disabled unless a probe shows geo-fencing / pre-authorise budget | Keep disabled; none of the 8 live checks needed it | E-stage contingency |
| 10 | AUD-value + UNSPSC activation scope (D5, C5) | AusTender-first / all-sources | AusTender-first (its notices carry UNSPSC natively) | C5, D5 |
| 11 | Acceptance-test definition (9 steps in the separation plan) | ratify / amend | Ratify — it is the operational-readiness bar for the AU profile | G1 |
| 12 | Environment note (operational, not architectural): this session ran Postgres from the PG14 cluster on **port 5433** (`DATABASE_URL=postgres://localhost:5433/hermes_crawler`) because PG15 now owns 5432 without the `hermes_crawler` DB. Decide the permanent arrangement (move DB / pin port / brew-services registration) | fix port / migrate DB | Pin the port in `.env` (config already reads `DATABASE_URL`) | day-to-day CLI use |

**Explicit non-decisions (already settled by audit rules):** no credentials/bypasses ever; no schedulers left running; no outreach; snippets never evidence; “not found publicly” ≠ “does not possess”; the power gate’s non-decisive verdicts stand.
