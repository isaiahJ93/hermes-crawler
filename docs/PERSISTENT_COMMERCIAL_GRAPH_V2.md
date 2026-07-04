# Persistent Commercial Graph v2 (Move 4)
`src/leads/graph/graphV2.ts` (Postgres `leads_edges_v2`). Relationship status
(direct/inferred/disputed/stale/superseded/unresolved/operator_confirmed); full
version history per mutation (prev+new status, source, reason, timestamp,
mission, module, operator); operator_confirmed always wins; contradictions
preserved + flagged, never deleted; stale marking keeps edges visible but not
current; targeted recompute-scope (endpoints only, never global); 11 query
helpers (company→buyers, project→participants, award→winner, capability→
opportunities, stale/conflict review).
