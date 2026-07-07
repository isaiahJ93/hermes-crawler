# Australian Entity Resolution & Capability/Category Taxonomy Audit

**Date:** 2026-07-07 · Subsystems: `src/intel/company/resolve.ts`, `src/leads/graph/store.ts`, `src/leads/enrich/taxonomy.ts`, `src/leads/match/categories.ts`, `src/leads/discovery/procurementTableV3.ts`.

## Entity resolution — PARTIALLY_SUPPORTED

**What works for Australia unchanged** (`resolve.ts`):
- Strong keys are jurisdiction-agnostic: `domain`, generic `registrationNumber` (opaque string, compared normalised, L31-46), LinkedIn company URL, normalised-name+phone, phone. An ABN or ACN *value* placed in `registrationNumber` would merge correctly.
- Name normalisation strips international suffixes (`ltd/llc/gmbh/pte/…`, L19) — `Pty Ltd` reduces via `ltd`; short names stay unresolved rather than guess-merged (Phase-7 default resolver discipline).
- Unresolved identity **never merges** (edge acceptance); this is the right default for AU duplicate entities across portals.

**What is missing for Australia:**

| Concept | Status | Evidence / gap |
|---|---|---|
| ABN (11-digit, check-digit) / ACN (9-digit) as TYPED keys | MISSING | 0 hits repo-wide; no validation, no `abn:`/`acn:` key kind, no ABR/ASIC source concept |
| ABN↔ACN↔business-name relationships (ABR) | MISSING | no register source; no alias table semantics beyond `tradingNames[]` |
| legal entity vs trading name vs business name | PARTIALLY_SUPPORTED | `legalName` + `tradingNames[]` exist (L7-15); no registered-business-name provenance |
| parent / Australian subsidiary of foreign company | PARTIALLY_SUPPORTED | graph edges can express parent/subsidiary; no ASIC-derived structure source; SOUL bars parent≠subsidiary confusion |
| JV / consortium / alliance members | PARTIALLY_SUPPORTED | `jv_consortium`-style roles absent in AU wording; consortium member ≠ prime not vocabulary-anchored |
| trusts (public-relevant), GBEs, state-based entities | MISSING | no concept; GBE buyers (e.g. water/electricity corporations) only representable as generic buyers |
| Indigenous-owned identifiers | MISSING | see Indigenous audit — must be certified/registered/self-described/unverified, never inferred |
| duplicate entities across portals (AusTender vs state vs ICN) | PARTIALLY_SUPPORTED | strong-key machinery handles it **iff** ABN captured as a key; otherwise name-only → honest non-merge |

**Consequence:** the resolver will not corrupt Australian data (it stays unresolved rather than mis-merging), but recall is crippled: the single highest-value AU strong key (ABN, printed on AusTender contract notices and most award tables) is not extracted, validated, or prioritised.

## Capability taxonomy — GULF_BIASED corpus on a GENERIC frame

`CAPABILITY_TAXONOMY` (17 nodes, `taxonomy.ts:15-34`) covers civil_works, mep, electrical, mechanical, hvac, fire_systems, controls_bms, data_centre, utilities, power, water, oil_gas, industrial_maintenance, fabrication, logistics, specialist_technical, systems_integration, environmental — the **node set maps well** onto AU civil/road-rail/water/energy/renewables/transmission/mining-services/data-centre/electrical/HVAC/fire/telecoms/controls/FM demand, with gaps:

| AU sector need | Fit |
|---|---|
| road & rail (as distinct disciplines), rail systems | folded into civil/utilities — no rail node; RIW-style rail context absent |
| renewables / transmission | `power`/`utilities` exist; renewables/transmission phrasings absent from synonyms |
| mining services | nearest `oil_gas`/`industrial_maintenance`; AU mining vocabulary absent |
| environmental services / remediation | `environmental` node exists |
| defence industry | MISSING as a node/context |
| facilities management / professional engineering services | thin; FM absent |
| Indigenous suppliers / regional suppliers | not a capability — classification overlay (Indigenous audit) |

The synonym corpus is explicitly “common **Gulf** trade phrasings” (`taxonomy.ts:3`); AU phrasings (e.g. “civil works package”, “D&C”, “HV transmission”, “water treatment alliance”) are unmapped → capability extraction under-fires on AU text (honest miss, not mislabel; `GENERIC_TOKENS` guard prevents junk).

## Category / code mappings

| Mapping | Status | Evidence |
|---|---|---|
| UNSPSC | PRESENT_BUT_DORMANT | `match/categories.ts:51-55`: `SOURCE_CATEGORY_MAPPINGS` empty; `exact_structured_code` tier never fires. **AusTender publishes UNSPSC on every notice** — activating this tier is the single cheapest AU category win |
| ANZSIC | MISSING | 0 hits repo-wide |
| agency-specific categories | MISSING | none (Gulf ADGPG detail endpoint “unconfirmed”) |
| ICN work packages | MISSING | no source, no mapping |
| state prequalification categories (e.g. NSW construction scheme classes) | MISSING | none |
| construction accreditation categories (OFSC/FSC) | MISSING | 0 hits |
| professional-service panels | MISSING | none |
| Gulf buyer-category assumptions | none hard-coded | match ladder (`exact_structured_code → curated_taxonomy → strong_semantic → weak_text → unsupported`) is neutral; no Gulf code table exists either |

## Table extraction fields (AU checklist from the mission)

`procurementTableV3.ts` today: recordType (winner/bidder/shortlisted/prequalified/disqualified/category/procurement_plan/award_value), companyRaw/resolved, companyArabic, lot, categoryCode (cpv|unspsc header), amount, **currency (no AUD)**, status, evidence, confidence, reviewRequired.

Missing AU columns: **ABN**, agency, **ATM ID / contract ID (CN…)**, panel ID, supplier role beyond current set, location/**state**, start/end date as typed fields, procurement method (open/limited/panel), work package. These are additive header/record extensions on the existing v3 frame — the winner-vs-bidder frozen rules do not need to change.

## Verdicts

- Entity resolution: **PARTIALLY_SUPPORTED** (safe but ABN/ACN-blind).
- Capability taxonomy: **GULF_BIASED** (frame generic, corpus Gulf; AU synonym overlay + 2-3 nodes needed).
- Category codes: **MISSING** for AU (UNSPSC activation + ANZSIC optional mapping are the path).
- Document tables: **PARTIALLY_SUPPORTED** (frame + roles reusable; AUD + AU columns missing).
