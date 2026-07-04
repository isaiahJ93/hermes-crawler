# Live Source Execution (Move 1)
`src/leads/live/sourceExecution.ts`. Per-source `SourceExecutionProfile`
(fetch/change/failure policy). Retries + bounded backoff; source concurrency;
every attempt recorded; partial successes preserved. **HTTP 200 is NOT success**
— a source succeeds only when acquired content is meaningful+relevant (injected
relevance assessor). Honest failure classes: unreachable/blocked/malformed/
empty/stale/no_relevant_content/parse_failure/source_changed. Health metrics
(acquisition/meaningful/entity/opportunity yield, latency, consecutive failures)
drive disable + operator-review after threshold. No silent skipping.
