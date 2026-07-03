# Research Plan Compiler (Phase 2)

`src/leads/plan/compiler.ts` — code-level planning, not prompt text.

Input `ResearchMissionInput` → output `ResearchPlan` with: 12 lead-dimension questions
(parameterised per mission), disconfirmable hypotheses, the buyer-ecosystem relationship chain
(owners → consultants → EPC → subs → suppliers → registrations → projects), source classes built
from the LIVE registry (blocked/login classes kept as `blocked_recorded` for coverage honesty),
depth-driven mode selection, five workstreams, tasks generated per source class × stage with a
dependency DAG ending at operator review, evidence requirements (identity/buyer-relationship/
trigger/contact/gap/search rules), coverage dimensions, stop conditions (caps, diminishing
returns, coverage-complete, operator) and revision triggers (the Phase-4 adaptation list).

**Planner evals** (`evals.ts`): compiled plans are compared against the canonical shallow
four-task baseline on source diversity, relationship coverage, lead-dimension coverage,
angle-stage coverage and duplicate-task count. Enforced in tests and `npm run leads:eval`.
