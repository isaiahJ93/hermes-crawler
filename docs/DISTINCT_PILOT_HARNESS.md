# Distinct Pilot Harness (Move 8)
`scripts/leads-pilot8_1.ts` + `src/leads/ranking/distinctExecution.ts`. Separate
commands `leads:pilot8_1 -- news_index_recovery|document_yield|powered_commercial_proof`,
each with a distinct mission type, execution ID, artifact schema, output file and code
path. assertPilotsDistinct FAILS on shared execution-id or byte-identical artifacts;
assertPoweredArmsPresent FAILS if required arms missing. Regression tests + the Move-16
decisive-run eval enforce identical-pilot-artifacts=0 by code, not documentation.
