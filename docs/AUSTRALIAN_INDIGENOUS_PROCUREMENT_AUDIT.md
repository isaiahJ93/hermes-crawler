# Australian Indigenous Procurement Audit (first-class requirement)

**Date:** 2026-07-07 · **Verdict: MISSING** — zero support anywhere in the intelligence pipeline.

## Current state (evidence)

- Term sweep: `Supply Nation`, `Indigenous`, `IPP` (as Indigenous Procurement Policy), `Aboriginal`, `Torres Strait` = **0 occurrences** in `src/`, `test/`, `bench/`, `docs/` of this repo. (The single `IPP` src hit is “Independent Power Producer” in the EWEC registry entry, `seed.ts:787`.)
- No source family: Supply Nation, Indigenous Business Direct, state Indigenous business directories, IPP policy pages — none registered.
- No entity fields: `CompanyKeys`/graph entities carry no ownership-status concept at all, let alone a verified-Indigenous-status one.
- No classification/lead signals; no gold cases; no confusion bars mentioning Indigenous status.
- Nearest guardrails that DO exist and transfer: “Registration is never inferred” (SOUL L57-58 + QA gates), company-controlled-evidence 0.6 confidence cap, evidence-gap “not found publicly” phrasing, edge-acceptance human-review states.

## Live check

`supplynation.org.au` fetches cleanly (fetch engine, 3,101 chars, title-bearing — see source audit row 6). **Indigenous Business Direct search is login-gated** → the registry-of-record is `operator_assisted` by this system’s own access rules; public pages support policy/context sourcing only. State directories and IPP/Commonwealth policy pages (public) were not probed this audit.

## Required overlay (design finding, not implemented)

1. **Sources (family `indigenous_procurement`):** Supply Nation public pages (policy/context; directory operator-assisted), NIAA IPP pages, state Aboriginal procurement policy pages, public Indigenous business directories where genuinely public. Each admitted through the standard probe→verify→admit ledger.
2. **Entity classification fields** — a typed, provenance-carrying status, never a boolean inferred from anything:
   `indigenousStatus: { claimClass: "certified_supply_nation" | "registered_directory" | "self_described" | "unverified_third_party"; source: string; recordedAt: string; registrationDate?: string }` — company-level public facts only.
3. **Hard rules (encode as QA-gate hard failures + lint, mirroring `winner_bidder_distinction`):**
   - never infer Indigenous ownership (from name, branding, imagery, language, region, or sector);
   - never infer Supply Nation registration or IPP eligibility;
   - certified ≠ registered ≠ self-described ≠ unverified — never collapsed;
   - retain registration source + date where available; absence = “no public registration evidence found”, never “not Indigenous-owned”;
   - **no sensitive personal data** — company-level procurement facts only; individual identity/heritage is out of scope entirely;
   - Supply Nation registration ≠ procurement award; IPP eligibility ≠ buyer registration (join the confusion-bar set).
4. **Buyer-side semantics:** IPP targets, state policies, tier-one Indigenous-participation plans, project participation requirements — as *opportunity/requirement context* on buyers/opportunities (e.g. an ATM flagged with Indigenous set-aside is a discovery signal), never as supplier-status inference.
5. **Lead signal:** “Indigenous procurement eligibility” contributes only when status is `certified_supply_nation`/`registered_directory` with provenance; otherwise it is an operator research question.
6. **Gold cases (required before any live AU classification):** certified-with-provenance accepted; self-described stays self-described; branding-only → unverified + never inferred; set-aside ATM → opportunity context without supplier-status claims; Supply-Nation-registered + no award → no award edge.

## Decision required

A dedicated Australian source + classification overlay **is required** (it cannot ride on any existing Gulf concept — ICV/local-content is a different instrument with different non-inference risks). Operator decisions on directory access (operator-assisted usage of Indigenous Business Direct) and on the exact claim-class taxonomy are queued in `AUSTRALIAN_HERMES_OPERATOR_DECISIONS.md`.
