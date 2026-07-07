# Australian Hermes Intelligence — Gap Analysis (Master Audit)

**Date:** 2026-07-07 · **Repo:** `/Users/isaiah/hermes-crawler` · **Branch:** `feature/super-saiyan-decisive-commercial-run` @ `e398a5e` · **Tree:** clean at audit start · **Mode:** AUDIT ONLY — no profile created/renamed, no core changed, no schedulers, no credentials, nothing pushed (no remote configured).

Companion documents: `AUSTRALIAN_SOURCE_COVERAGE_AUDIT.md` · `AUSTRALIAN_PROCUREMENT_SEMANTICS_AUDIT.md` · `AUSTRALIAN_ENTITY_AND_CAPABILITY_AUDIT.md` · `AUSTRALIAN_BUYER_OPPORTUNITY_AUDIT.md` · `AUSTRALIAN_INDIGENOUS_PROCUREMENT_AUDIT.md` · `AUSTRALIAN_TEST_AND_GOLD_CORPUS_AUDIT.md` · `HERMES_JURISDICTION_PROFILE_SEPARATION_PLAN.md` · `AUSTRALIAN_HERMES_IMPLEMENTATION_PLAN.md` · `AUSTRALIAN_HERMES_OPERATOR_DECISIONS.md` · machine-readable matrix: `artifacts/australia-hermes-gap-matrix.json`.

## Primary verdict

**AUSTRALIA_MOSTLY_GULF_REUSE_WITH_MAJOR_GAPS.**

The Phase 1–8.1 deterministic machinery is substantially jurisdiction-neutral **by construction** and can be reused for Australia without re-architecture. But every layer that carries *content* — jurisdiction enums, geography derivation, the source registry, ranking vocabulary, evidence-gap vocabulary, currency capture, cross-border reasoning, lead-scoring signals, gold corpus — is Gulf-only or Gulf-biased, and Australia is **categorically absent** from `src/` (0 occurrences of Australia/Australian/ABN/ACN/ANZSIC/AusTender/Supply Nation/WHS/Modern Slavery in source code). No Australian intelligence profile exists in any form. An Australian mission attempted today would not fail — it would **silently run against the Gulf source universe** (the worst outcome; see Risk 1).

## Subsystem verdicts

| Subsystem | Verdict | One-line evidence |
|---|---|---|
| Core machinery (scrape/render/PDF/DOCX, entity resolution, relationship confusion bars, edge acceptance, QA gates, power gate, durable jobs, budget+diversity floor, operator-time, monitoring change machinery) | **GENERIC_AND_REUSABLE** | `src/scrape/*`, `src/intel/company/resolve.ts` (strong keys generic), `relationshipExtraction.ts:6` (bidder≠winner), `edgeAcceptance.ts`, `qa/gates.ts`, `powerGate.ts`, `live/jobs.ts` — no jurisdiction binding; live-proven through Phase 8.1 |
| Australian sources | **MISSING** (several families additionally BLOCKED_BY_SOURCE_ACCESS at depth) | Registry = 48 Gulf sources + 1 disabled search source, 0 AU (`src/leads/registry/seed.ts`; `leads sources list` verified live) |
| Australian procurement semantics | **MISSING** (mechanism GENERIC_AND_REUSABLE, lexicon absent) | ATM/RFT/EOI/standing offer/panel vocabulary absent from `ranking/vocabulary.ts` (EN+Arabic, AED example L46); confusion-bar *mechanism* is language-based and neutral |
| Australian entity resolution | **PARTIALLY_SUPPORTED** | `resolve.ts` strong keys (domain/generic registrationNumber/LinkedIn/phone) work unchanged for AU; no ABN/ACN validation/normalisation, no trust/JV/GBE modelling |
| Australian opportunity discovery | **MISSING** | No AU source, no ATM-id concept, AUD excluded by `CURRENCY_RE` (`procurementTableV3.ts:37`), no AEST/AEDT closing-date convention |
| Australian buyer ecosystems | **MISSING** (traversal machinery GENERIC_AND_REUSABLE) | Ecosystem roles neutral (`ecosystemDeep.ts:14`); zero AU buyers/portals registered |
| Indigenous procurement | **MISSING** | 0 occurrences of Supply Nation / IPP / Indigenous anywhere in repo; no classification fields; see dedicated audit |
| Evidence-gap logic | **GULF_ONLY** | `engines/gaps.ts:41` local-content = ICV/in-country-value; HSE = OSHAD/OHSAS; no ABN/WHS/workers-comp/PL/PI/Modern-Slavery aspects |
| Ranking | **GULF_BIASED** | Engine + bands neutral (`ranker.ts`); vocabulary EN+AR with AED (`vocabulary.ts:46-49`); per-source profiles exist only for Mubadala/EWEC/RCU/NEOM (`newsRankingProfiles.ts:18-52`) |
| Monitoring | **GENERIC_AND_REUSABLE** (content missing) | `MaterialChangeType` covers amendments/deadline/cancellation/award/prequal/framework (`live/monitoring.ts:11-17`) — AU change types map cleanly; per-source profiles keyed to Gulf sources only |
| Tests / evals / gold corpus | **GULF_ONLY** | gold v0.1–v5.0 ratified, all Gulf-framed (`bench/leads/gold*.ts`; goldV5 `rk09` `buyer.adnoc`); v6 staged unratified; **0 Australian fixtures/cases** |
| Profile wiring | **GULF_BIASED** | SOUL identity: “for Gulf … markets”, “Think like a Gulf procurement insider”, ICV/iktva (SOUL L5-7, L99, L102); the six mission skills are thin, near-neutral CLI routers (single Gulf token: ICV/iktva in `vaultry-supplier-prospecting` L77); no AU profile exists |
| Audit readiness | **GENERIC_AND_REUSABLE** | Lanes are profile-name-keyed, model-family-based (`scripts/team-model-lint.ts`: producer `vaultrycommercialintelligence`/OpenAI ↔ auditor `claude-code-audit`/Anthropic); adding a second producer lane is registration work; independence machinery (`output/auditIndependence.ts`) is jurisdiction-blind |

## Status distribution (gap matrix, 44 rows — see `artifacts/australia-hermes-gap-matrix.json`)

| Status | Count | % |
|---|---|---|
| GENERIC_AND_REUSABLE | 16 | 36% |
| MISSING | 13 | 30% |
| GULF_BIASED | 4 | 9% |
| GULF_ONLY | 4 | 9% |
| PARTIALLY_SUPPORTED | 4 | 9% |
| PRESENT_BUT_NOT_WIRED | 1 | 2% |
| BLOCKED_BY_SOURCE_ACCESS | 1 | 2% |
| OPERATOR_DECISION_REQUIRED | 1 | 2% |
| AUSTRALIA_READY | 0 | 0% |

Nothing scored AUSTRALIA_READY: not one capability has Australian content **and** Australian wiring **and** Australian test evidence. The single PRESENT_BUT_NOT_WIRED item is the dormant UNSPSC `exact_structured_code` tier (`match/categories.ts:51-55`) — real code, empty mapping table, and AusTender publishes UNSPSC on every notice, making it the cheapest category win. The Australian material that exists elsewhere (the tenderready application’s AU source registry/requirements; the `defencecapture` and `tenderreadyevidence` profiles) is **application/profile material, not intelligence-pipeline code**, and per the audit rule it is not counted as Hermes readiness (see the test-corpus audit §“Application ≠ intelligence parity”).

## The Gulf-bias register (file:line evidence — all spot-verified)

| # | Gulf-hardcoded artifact | Location | Australian consequence |
|---|---|---|---|
| 1 | `Jurisdiction = "UAE"\|"KSA"\|"QA"\|"BH"\|"OM"\|"KW"\|"GLOBAL"` | `src/contracts/enums.ts:106` | Australia cannot be represented; AU collapses to `GLOBAL` |
| 2 | `JURISDICTION_BY_ISO2` maps only the 6 GCC codes; “Unlisted countries are GLOBAL (never guessed)” | `src/contracts/transform/opportunity.ts:16-24` | AU → GLOBAL, unlabelled |
| 3 | `deriveGeographies` recognises only uae/abu dhabi/dubai/emirati/saudi/ksa/qatar/bahrain/oman/kuwait | `src/leads/plan/compiler.ts:88-97` | “Australia”/“NSW” → **empty** geography list |
| 4 | `matchGeo`: empty geography list matches **every** source | `src/leads/plan/compiler.ts:53-56` | An AU-objective mission silently compiles over the full Gulf registry — **Risk 1** |
| 5 | Source registry: 48 Gulf sources + 1 disabled search source; 0 AU | `src/leads/registry/seed.ts` | No AusTender/state portals/ICN/Supply Nation/utilities/defence |
| 6 | Cross-border model = `GulfMarket` 6 codes + Gulf-only adjacency | `src/leads/engines/crossBorder.ts:11,15-22` | AU inexpressible as home or target market; interstate expansion inexpressible |
| 7 | `CURRENCY_RE = /(AED\|SAR\|QAR\|BHD\|USD\|OMR\|KWD)/` | `src/leads/discovery/procurementTableV3.ts:37` | AUD award values never captured from tables |
| 8 | `gulfOperationsEvidenced` boolean feeds structural fit (+0.1) | `src/leads/engines/leadType.ts:32,94` | Australian companies structurally penalised by name |
| 9 | Evidence-gap vocab: ICV/in-country-value local content; OSHAD/OHSAS HSE | `src/leads/engines/gaps.ts:37-41` | No AU evidence concept (ABN, WHS, workers comp, PL/PI, Modern Slavery, AIP, OFSC) |
| 10 | Ranking vocabulary EN+Arabic incl. `award value of AED` | `src/leads/ranking/vocabulary.ts:46-49` | No AU procurement lexicon (ATM/RFT/standing offer/panel) |
| 11 | Per-source ranking profiles: Mubadala/EWEC/RCU/NEOM only | `src/leads/ranking/newsRankingProfiles.ts:18-52` | No AU source profiles |
| 12 | Capability synonym corpus headed “common Gulf trade phrasings” | `src/leads/enrich/taxonomy.ts:3` | AU trade phrasings unmapped; UNSPSC dormant (`match/categories.ts:51-55`), ANZSIC absent |
| 13 | `gulfmap` transform asserts `country === "UAE"` and hard-codes UAE jurisdiction | `src/contracts/transform/gulfmap.ts:231,249-251` | Evidence-map transform unusable for AU (correctly so — it is Gulf tooling) |
| 14 | Contracts lint P4: ICV⇒UAE, iktva⇒KSA | `src/contracts/lint.ts:122-145` | Right discipline, no AU analogues (AIP/IPP/state schemes) |
| 15 | Storage: flat global keys — no jurisdiction column/namespace in `leads_entities`/`leads_relationships`/`leads_missions`/`leads_jobs`/`.data/` | `src/leads/db.ts:19-79`, `src/storage.ts:19-26` | AU + Gulf graph data would co-mingle; dedup/adjacency could cross jurisdictions — **Risk 2** |
| 16 | SOUL identity + profile description are Gulf-specific | profile `SOUL.md` L5-7/L99/L102; `profile.yaml` | The one production profile is Gulf by identity |

## Highest-risk Gulf assumptions (ranked)

1. **Silent geography fall-through** (register #3+#4): unrecognised geographies produce an empty list, and an empty list matches all sources. An operator asking the current profile for Australian prospecting gets a plan over ADNOC/Mubadala/Zawya with no error. This is the single most dangerous behaviour for jurisdiction separation and the strongest argument against a “generic” profile.
2. **Unpartitioned graph/lead stores** (#15): the first AU mission would write entities/edges into the same tables as ratified Gulf intelligence with no way to unmix them later.
3. **Jurisdiction enum + ISO map** (#1+#2): downstream contracts silently degrade AU to GLOBAL, defeating provenance and lint rules.
4. **Semantic capture misses** (#7, #9, #10): AUD values, AU evidence types and AU procurement notice types would be dropped or mis-banded rather than flagged — quiet under-capture, not loud failure.
5. **Scoring bias** (#8): a named Gulf boolean in lead scoring means AU leads are systematically under-scored even after sources exist.

## What is genuinely portable (no changes needed)

Scrape/render/PDF/DOCX engines and the vendored Firecrawl core; SSRF guard + proxy ladder (Decodo already supports `DECODO_COUNTRY=AU` — exercised in `test/unit/decodo.test.ts:9,33,86`); robots discipline; entity-resolution strong keys; relationship extraction’s bidder≠winner / prequalified≠awarded bars; edge acceptance fail-safe states; QA hard-failure gates; power gate; durable jobs; budget allocation + diversity floor; monitoring change-type machinery; operator-time economics; audit-independence classification; the six mission skills’ *shape* (thin deterministic-CLI routers).

## Does an Australian intelligence profile already exist?

**No.** `vaultrycommercialintelligence` is Gulf by identity and by seeded universe. The Australia-flavoured assets elsewhere under `~/.hermes` are different products: `defencecapture` (Sovereign Systems defence BD), `tenderreadyevidence` (dual-jurisdiction evidence requirements agent), `regulatory-market-intelligence` skill (AU regulatory reports — which already carries an explicit “never answer Gulf with Australia” guardrail, the best existing precedent). None wires the leads pipeline. The tenderready application’s Australian source registry/requirement model is Vaultry **application** material and must not be conflated with Hermes intelligence readiness.

## Recommendation in one paragraph

Split by profile, not by fork: rename `vaultrycommercialintelligence` → `vaultrygulfintelligence` (identity is already Gulf); create `vaultryaustraliaintelligence` with its own SOUL (shared invariants + AU expertise section), config, six parameterised mission skills and mission templates; do **not** keep a generic geography-less profile (Risk 1 makes it unsafe). Keep all deterministic code shared in this repo and add a small jurisdiction layer: `AU` in the jurisdiction enum + ISO map, AU tokens in `deriveGeographies` **plus a fail-closed unknown-geography rule**, a `jurisdiction` scope on missions/sources enforced at plan compile, jurisdiction stamps on graph rows, AUD in currency capture, AU overlays for vocabulary/evidence-gap/ranking profiles/cross-border, and an Australian source registry slice + gold corpus. Full sequencing in `AUSTRALIAN_HERMES_IMPLEMENTATION_PLAN.md`; the ten explicit separation answers in `HERMES_JURISDICTION_PROFILE_SEPARATION_PLAN.md`.
