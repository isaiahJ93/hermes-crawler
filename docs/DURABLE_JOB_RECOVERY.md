# Durable Job & Recovery (Move 8)
`src/leads/live/jobs.ts` (Postgres `leads_jobs`). EXTENDS crawler PG + kanban —
not a parallel framework. 10 job states; deterministic idempotent keys (dedup);
dependency-aware claim with lock expiry (crashed-worker reclaim); checkpointing +
partial-result preservation; bounded retries → dead-letter; startup recovery;
pure state machine blocks corrupting transitions (terminal states never
resurrect). Budgets/concurrency/branch limits bound cost.
