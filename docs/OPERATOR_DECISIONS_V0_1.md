# Operator Decisions v0.1 — RATIFIED (Phase-2 spec, 2026-07-04)

| # | Decision | Ruling |
|---|---|---|
| D1 | Gold labels | `leads-gold-v0.1` ratified as PROVISIONAL evaluation baseline. All 28 seed labels marked operator-ratified; changes follow docs/GOLD_LABEL_CHANGELOG.md; model-generated candidates start `ratified: false`. Not a claim the Gulf corpus is complete. |
| D2 | Search discovery | Sanctioned interface approved: discovery-only, snippets never final evidence, follow-to-official mandatory, provenance (query/rank/url/timestamp) preserved, budget+cache+dedupe enforced (`makeBudgetedSearch`). **No sanctioned live client exists in this environment → live search DISABLED**; fixture-tested; config requirement in docs/SEARCH_DISCOVERY_POLICY.md. Did not block other workstreams. |
| D3 | Hermes API | Live proposals approved ONLY with app running + HERMES_API_KEY in local env + verified target URL. Key never printed/committed/pasted. Currently **environment-blocked → dry-run retained** (`proposals.dryrun.json`); exact enable command in docs/EXPANDED_LEAD_PILOT_REPORT.md. Propose-only verbs unchanged. |
| D4 | Portal access | Conservative policy maintained: public routes/APIs/documents approved; login-required → blocked/operator-assisted → HumanReviewQueue; no credentials, no CAPTCHA, no registration/tender submission, no bypass. D4 does not block public-source discovery. |
| D5 | HSE-gap language | Both auditor escalations RATIFIED. Gap findings carry `externalUse: "operator_confirmation_required"` + `dateChecked` (engine-enforced); allowed/prohibited wording in docs/HSE_GAP_LANGUAGE_POLICY.md. |
