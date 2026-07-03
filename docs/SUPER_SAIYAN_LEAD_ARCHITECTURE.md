# Super Saiyan Hermes — Lead Intelligence Architecture

**Branch:** `feature/super-saiyan-lead-intelligence` · Built 2026-07-04 on the ratified Agent Teams
architecture (M0) and the M1–M4 substrate. Spec: `SUPER_SAIYAN_HERMES_SPEC.md` (operator, 2026-07-04).

## Separation of responsibilities (non-negotiable)
- **Hermes Crawler** (this repo, `src/` outside `src/leads/`): acquisition, rendering, documents,
  feeds, adapters, semantic/evidence extraction, change detection, dedup. Unchanged by this build.
- **Vaultry extension layer** (`src/leads/`): planning, modes, mission graph, commercial graph,
  discovery orchestration, triggers, gaps, assessment, angles, coverage, QA, lead output.
- **Vaultry platform** (tenderready app): clients, vault, readiness, approvals. Hermes reaches it
  ONLY via the propose-only OCDS boundary (`src/leads/output/vaultryClient.ts`).

## Data flow
registry (P1) → plan compiler (P2) + modes (P3) → mission graph (P4) → discovery pipelines (P6)
→ intelligence graph (P5) → triggers (P7) / gaps (P8) → assessment (P9) / angles (P10)
→ coverage (P11) → QA gates (P12) → VaultryLeadPackage (P15) → operator review; propose-only API.

## Model & profile policy (spec)
Codex-family profiles only for enrolled team roles. Cross-model-family independence is REPLACED by:
separate producer/auditor executions, fresh auditor context, evidence-only review input,
deterministic lint, no self-approval (`auditorCommand` throws), no silent rewrites, operator review.
Qwen/DeepSeek profiles are not enrolled and were not repaired (DashScope arrears documented in
M1_M4_PILOT_REPORT.md).

## Hard rules inherited
Zero fabrication; UNKNOWN stays unknown; both provenance axes; no fused scores; blocked is a
first-class output; no evasion; no Firecrawl; search engines are discovery-only; no private-email
guessing; no authenticated LinkedIn automation; propose-only at the Vaultry boundary.

## Durable state (extends crawler Postgres — D3)
`leads_sources`, `leads_missions`, `leads_mission_events`, `leads_entities`,
`leads_relationships`, `leads_source_outcomes` (`src/leads/db.ts`). kanban.db remains the
operator-facing work ledger from M3.
