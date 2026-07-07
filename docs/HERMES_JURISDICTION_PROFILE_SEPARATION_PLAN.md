# Hermes Jurisdiction Profile-Separation Plan

**Date:** 2026-07-07 · Audit-stage plan — **nothing here was executed**. Evidence base: `AUSTRALIAN_HERMES_INTELLIGENCE_GAP_ANALYSIS.md` + profile-wiring inspection of `~/.hermes`.

## Target architecture (recommended)

```
hermes-crawler (this repo) — the shared deterministic Vaultry intelligence core
│   src/* engines, contracts, gates, jobs, graph, ranking machinery (shared, unchanged semantics)
│   + a small jurisdiction layer: enum/ISO/geo tokens, jurisdiction scope on missions/sources,
│     jurisdiction stamps on graph rows, per-jurisdiction overlays (vocab, gaps, ranking profiles,
│     cross-border adjacency, currency), per-jurisdiction registry slices + gold corpora
│
~/.hermes/profiles/
├── vaultrygulfintelligence        (renamed from vaultrycommercialintelligence)
│     SOUL.md (shared invariants + Gulf expertise §) · config.yaml (cwd=repo; jurisdiction=gulf)
│     six Gulf-wired mission skills · Gulf mission templates · Gulf source defaults (registry slice ref)
└── vaultryaustraliaintelligence   (new)
      SOUL.md (shared invariants + AU expertise §) · config.yaml (jurisdiction=australia)
      six Australia-wired mission skills · AU mission templates · AU source defaults (registry slice ref)
```

No implementation code is copied into profile folders (today’s skills are already thin CLI routers — keep that shape).

## The ten explicit answers

**1. Rename `vaultrycommercialintelligence` → `vaultrygulfintelligence`? YES.** Its SOUL identity, profile description, wiring doc and seeded universe are already explicitly Gulf; the generic name is the misleading part. Mechanics: copy profile dir → new name, update `scripts/team-model-lint.ts` lane registration + `VAULTRY_PROFILE_WIRING.md` + smoke script, retire the old name after one green smoke. Risk: low — the name appears in the lane registration, wiring docs and operator launch commands only (state.db/session history stays with the directory).

**2. Create `vaultryaustraliaintelligence`? YES** — after (not before) the P0 core-boundary work in the implementation plan (D1–D3), so the profile cannot silently touch Gulf sources on day one.

**3. A generic profile too? NO — unsafe ambiguity.** Concretely evidenced: `deriveGeographies` returns empty for unrecognised geographies (`compiler.ts:88-97`) and `matchGeo` treats empty as match-all (`compiler.ts:53-56`) — a “generic” profile is exactly the configuration in which an Australian objective silently researches Gulf sources. The existing `regulatory-market-intelligence` skill already needed an explicit “never answer Gulf with Australia” guardrail — jurisdiction ambiguity is a known failure mode in this installation. If a third market ever arrives, add a third profile, not a generic one.

**4. Files that remain shared (in-repo):** everything under `src/` (scrape/render engines, contracts, plan compiler, budget, registry machinery, graph/entity resolution, extraction/acceptance, ranking engine + vocabulary framework, gaps engine, lead typing, monitoring, jobs, QA/power gates, output/audit machinery); `scripts/*`; test/eval harnesses; gold-corpus framework. Jurisdiction *overlays* (AU vocabulary set, AU adjacency, AU gap aspects, AU ranking profiles, AU registry slice, AU gold corpus) also live in-repo as data modules — versioned and testable next to the Gulf ones, selected by jurisdiction, never by profile-folder file copies.

**5. Files that are profile-local:** SOUL.md; profile.yaml/config.yaml (model lane, `terminal.cwd`, jurisdiction pin); the six mission skills (parameterised per jurisdiction: wording, example prompts, default jurisdiction argument); mission templates; profile smoke script; wiring doc.

**6. Source-registry filtering:** one registry, sliced by jurisdiction. Sources already carry `geographies[]`; add a top-level `jurisdiction` scope (`gulf` | `australia`) on each source record and a mandatory `jurisdiction` on missions. Plan compilation filters to the mission’s jurisdiction slice and **fails closed**: unknown/empty geography or a source set intersecting another jurisdiction is a compile error, never a fallback (kills the `matchGeo` empty-pass for scoped missions). `leads sources list --jurisdiction …` for operator visibility. Gulf slice = current 48; AU slice starts empty and grows through the admission ledger.

**7. Graph/output partitioning:** add a `jurisdiction` column to `leads_missions`, `leads_entities`, `leads_relationships`, `leads_sources`, `leads_source_outcomes`, `leads_jobs` (additive migration; existing rows backfilled `gulf` — they are all Gulf by construction). Entity IDs gain a jurisdiction prefix for new rows (`au:acme-pty-ltd`); cross-jurisdiction edges are a lint error. `.data/` artifacts move under run labels that embed jurisdiction (`.data/au/...` for new AU runs); lead stores/review queues/monitoring baselines filter by jurisdiction; caches key on URL (already safe). Backfill nothing destructive; Gulf rows never rewritten beyond the default-value column add.

**8. Audit lanes:** keep the model-family independence design unchanged; register **two producer lanes** — `vaultrygulfintelligence` (OpenAI family) and `vaultryaustraliaintelligence` (OpenAI family) — each `reviewed_by: claude-code-audit` (Anthropic family) in `scripts/team-model-lint.ts`. Lanes stay profile-name-keyed, so audit packets are jurisdiction-separated by construction; `team:model-lint` asserts both pairs. Audit-lane independence is orthogonal to jurisdiction and survives the separation untouched.

**9. Leakage prevention (defence in depth):**
- profile config pins jurisdiction → every mission the profile creates carries it;
- compiler fail-closed rule (answer 6) — out-of-scope or unresolvable geography is an ERROR;
- registry slice — an AU mission physically cannot select `src.buyer.adnoc_supplierhub`;
- jurisdiction stamps on entities/edges + cross-jurisdiction-edge lint (answer 7);
- vocabulary/gap/ranking overlays selected by mission jurisdiction, never mixed (mirror of the ICV⇒UAE / iktva⇒KSA lint P4: add AIP⇒AU, IPP⇒AU, Supply-Nation⇒AU rules);
- SOUL guardrail sentence in both profiles (the `regulatory-market-intelligence` precedent): never answer one jurisdiction’s mission with the other’s sources/vocabulary — stop and say so;
- lead classification: `gulfOperationsEvidenced` generalised to home-market-scoped signal (semantic-preserving; Gulf gold byte-identical);
- separate gold corpora + evals; Gulf evals are a hard regression floor in CI for any overlay change.

**10. Acceptance test that proves the Australian profile is operational** (single scripted pilot + assertions):
1. `vaultryaustraliaintelligence` creates mission `au-accept-1` (“NSW/VIC civil + water infrastructure supplier prospects with active public opportunities”); compiled plan’s source set is **⊆ AU slice** (assert: zero Gulf source ids) and geography resolves to AU (assert: fail-closed did not trigger).
2. Live bounded run admits + fetches AusTender ATM list via browser_render; **≥10 ATM notices** extracted with ATM id, agency, category (UNSPSC), close date (AEST-labelled).
3. One contract-notice table yields a supplier row with **ABN captured as a strong key** and an **AUD** award value.
4. Confusion-bar cases in the run (or injected fixtures): panel/prequalified/shortlisted rows produce NO award edges; an ICN-style listing produces NO participation edge.
5. Evidence-gap report for one AU company uses AU aspects (WHS/insurances/Modern Slavery) phrased “no current public evidence was found”.
6. Every entity/edge/lead row written carries `jurisdiction='australia'`; `leads_relationships` contains zero cross-jurisdiction edges; kanban/audit packet path is the AU lane.
7. QA: Codex gates pass; `claude-code-audit` lane reviews the packet (ACCEPT or findings — either proves the lane).
8. Regression floor: `leads:eval` … `leads:eval8_1` all PASS unchanged; `reverify:gulf` output unchanged; `npm run team:model-lint` PASS with both lanes.
9. Power discipline: the run is labelled non-decisive (it is a pilot; the power gate must say so mechanically).

## Contamination & regression risks (dimension 16 register)

| Risk | Today | Mitigation (above) |
|---|---|---|
| AU mission queries Gulf sources by default | **CONFIRMED** (`matchGeo` empty-pass) | answers 6+9 fail-closed compile |
| Gulf vocabulary/signals reward AU leads wrongly | vocabulary + `gulfOperationsEvidenced` | overlays + signal generalisation |
| AU panels/prequal read as awards | bars exist but AU tokens absent | semantics overlay + AU gold bars |
| Registration/Indigenous status inferred | invariant exists; AU vocab absent | Indigenous overlay hard rules + lint |
| Gulf evidence requirements applied to AU | `gaps.ts` ICV/OSHAD | AU gap aspects; jurisdiction-selected |
| Duplicate entities across jurisdictions / graph corruption | flat stores, no namespace | jurisdiction column + id prefix + edge lint |
| Mixed lead stores / monitoring jobs / outputs / eval corpora | flat run labels | jurisdiction stamps + `.data/<jur>` + separate corpora |
| Incorrect cross-border claims (Gulf↔AU) | `crossBorder.ts` Gulf-only (can’t emit AU claims today — inexpressible) | AU adjacency overlay kept intra-AU; cross-jurisdiction claims remain out of scope |
| Audit-packet mixing | single producer lane | two lanes, name-keyed |
