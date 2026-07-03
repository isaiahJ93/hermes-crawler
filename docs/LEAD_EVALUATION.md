# Lead Evaluation (Phase 17)

`bench/leads/gold.ts` (leads-gold-v0.1-seed) + `scripts/leads-eval.ts` (`npm run leads:eval`).

Covers now (offline, deterministic): planner A/B/C comparison (shallow baseline vs compiled vs
exhaustive), discovery recall on the frozen ADGPG/Bahrain fixtures (100% lint-clean transform),
entity-resolution gold (strong-key merge/no-merge rules), trigger detection + decay gold,
evidence-gap phrasing gold (absence vs not-found). Success-bar ledger prints what is measurable
now vs what needs live human-ratified corpora (company identity ≥98% at scale, contact ≥98%,
lead recall/precision, operator-hours-per-accepted-lead) — corpus expansion is deferred,
operator-assisted, and labelled DRAFT until ratified (same discipline as the h2h gold).
