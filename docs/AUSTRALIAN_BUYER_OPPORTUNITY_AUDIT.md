# Australian Buyer Ecosystems, Opportunity Discovery & Lead Classification Audit

**Date:** 2026-07-07 · Subsystems: `src/leads/graph/buyerEcosystem.ts` + `ecosystemDeep.ts` + `projectChainCompletion.ts`, `src/leads/discovery/opportunityFirst.ts` + `projectChain.ts`, `src/leads/engines/{leadType,triggers,multiTrigger,crossBorder,gaps}.ts`, `src/leads/live/monitoring.ts`.

## Buyer ecosystems — machinery GENERIC_AND_REUSABLE, Australian content MISSING

Ecosystem roles are neutral English procurement roles (`ecosystemDeep.ts:14,41,103`): registered_supplier, public_award_recipient, historic_contractor, prequalified_party, public_bidder, project_participant, consultant, epc. The traversal handles owner→delivery-authority→head-contractor→package chains structurally (project-chain completion), so the mission’s required hops (agency→head contractor→work package; project owner→delivery authority; alliance partners; JVs; panel suppliers; subcontracting) are expressible **once AU roles/vocabulary anchor them** (see semantics audit) — except:

- **panel supplier** and **project-specific registration** need the panel/scheme concepts (absent);
- **ICN opportunity publishing** needs the ICN source family + the “listing ≠ award” bar;
- Australian buyer TYPES (Commonwealth agencies, state agencies, councils, GOCs/GBEs, transport/water/electricity authorities, renewable developers, tier-ones, defence primes, universities, health infrastructure, data-centre owners, telcos) are representable as generic buyer entities, but **zero are registered** and no per-buyer ranking/monitoring profiles exist (Gulf has Mubadala/EWEC/RCU/NEOM profiles at `newsRankingProfiles.ts:18-52`).

## Opportunity discovery — MISSING for Australia

Opportunity-first discovery + linkage v2/v3 are neutral engines fed by registered sources. For the mission’s AU ingest list (AusTender ATMs, state notices, ICN packages, prequal notices, procurement plans, award notices, panel refreshes, registration openings, major-project announcements, EOI/market sounding, pipeline documents, LG tenders, tier-one subcontracting):

| Concern | Current state |
|---|---|
| Ingest sources | none registered (source audit) |
| ATM/CN identifiers | no concept; linkage keys on URLs/entities |
| Date/closing-date extraction | generic date parsing exists (extraction + monitoring deadline_change); typed closing-date fields on records absent |
| **Timezone handling** | **MISSING** — no TZ model anywhere; AEST/AEDT close times risk off-by-hours interpretation |
| Amendments / notice replacement | `MaterialChangeType.amendment` + supersession in edge acceptance exist (mechanism ✓); AusTender addendum semantics unmapped |
| Cancelled / archived opportunities | `cancellation` change type exists; archive semantics unmapped |
| Award→opportunity linkage | linkage v3 exists (mechanism ✓); CN→ATM linkage needs the identifier concept |
| Document attachments | doc discovery v2 + ranked doc fetch work (CPR PDF live-proven); AusTender attachment flows behind render |

## Lead classification — classes portable; scoring GULF_BIASED

The six classes (`leadType.ts:11-17`: opportunity_linked, structural_vaultry_fit, triggered_prospect, research_candidate, strategic_watch, reject) and the four scored dimensions are jurisdiction-neutral semantics and must not change. Bias findings:

- `StructuralSignals.gulfOperationsEvidenced` (`leadType.ts:32`) adds +0.1 structural fit (`:94`) — a **named Gulf signal in core scoring**. Australian leads lose this weight by definition. Recommendation: generalise to `homeMarketOperationsEvidenced` (jurisdiction-scoped) — one-line semantic-preserving rename with the Gulf profile mapping it identically (regression: Gulf gold evals byte-identical).
- Cross-border machinery (`crossBorder.ts`) rewards **Gulf**-adjacent expansion only; AU equivalents (interstate expansion NSW→VIC…, private→public-sector movement, defence/infrastructure market entry) are inexpressible — needs an AU adjacency overlay (states/territories + Cth), not a core rewrite.
- Gulf-signal inventory in scoring/triggers: `gulfOperationsEvidenced`; ICV/iktva evidence aspects (`gaps.ts:41`); Arabic-source ranking terms; GCC buyer-registration framing. No Gulf trade-licence structures are modelled (term sweep: ~0), so nothing to unlearn there.

**Australian signal set (defined for the overlay — same class semantics, new evidence sources):** active public opportunity (AusTender/state ATM match) → opportunity_linked path; major-project work package (ICN/project portals) → opportunity_linked/triggered; panel or scheme refresh, prequalification gap, government evidence-readiness gap (WHS/insurances/Modern-Slavery gaps vs a live ATM) → triggered_prospect / structural_vaultry_fit; tier-one subcontractor onboarding, project award creating downstream demand → triggered_prospect; interstate expansion, private→public movement, defence/infrastructure entry → strategic_watch/triggered; Indigenous procurement eligibility (verified only — see Indigenous audit) → structural fit context, never inferred; ageing/incomplete public compliance evidence → evidence-gap trigger. All map onto existing trigger/evidence-gap machinery once AU vocabulary + sources exist.

## Evidence-gap aspects — GULF_ONLY today

`GapAspect` (`gaps.ts:11-19`) = iso_certification, buyer_registration, project_references, hse_evidence, local_content_positioning, capability_statement, buyer_client_evidence, evidence_freshness. Patterns: ICV/in-country-value (L41), OSHAD/OHSAS/ISO45001 (L40). The Australian evidence catalogue (ABN/ACN, ASIC, state contractor licences, workers comp, PL/PI/product/motor insurance, WHS/EMS/QMS systems, Modern Slavery statements, Indigenous status [verified only], local content/AIP, security clearances, OFSC/FSC, RIW, chain-of-responsibility, financial capacity, safety metrics, social procurement, gender-equity, cyber/data-sovereignty/DISP) is entirely absent. The **hard rule already holds**: gaps are emitted as “expected evidence NOT FOUND in reviewed sources” with `externalUse` gating (`gaps.ts:32` + `HSE_GAP_LANGUAGE_POLICY.md`) — the AU overlay adds aspects/patterns, not new discipline.

## Monitoring — GENERIC_AND_REUSABLE machinery

`MaterialChangeType` (`monitoring.ts:11-17`) already names: new_tender, amendment, deadline_change, cancellation, award, project_stage_change, consultant/epc appointment, registration_opening, prequalification_opening, framework_renewal, procurement_plan_change, company_expansion, office_opening, capability/leadership/certification change, new_public_contact_path — covering the mission’s AU change list except **panel updates / supplier-list changes / scheme changes / policy updates / insurance-licence expiry** as first-class types (map to framework_renewal/certification_change or need 3-4 additive types). Structured-field monitoring profiles (Phase 8) are per-source and currently Gulf-keyed only; material-vs-cosmetic normalisation is neutral. No Gulf-specific monitoring *rules* were found beyond source keying.

## Verdicts

Buyer ecosystems: **MISSING** (content) on **GENERIC_AND_REUSABLE** machinery · Opportunity discovery: **MISSING** (sources/identifiers/TZ) · Lead classification: classes **GENERIC_AND_REUSABLE**, scoring **GULF_BIASED** (one named signal + cross-border) · Evidence gaps: **GULF_ONLY** · Monitoring: **GENERIC_AND_REUSABLE** (+small additive change types; AU source profiles needed).
