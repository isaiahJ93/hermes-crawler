# Relationship Edge Acceptance (Move 6)
`src/leads/graph/edgeAcceptance.ts`. Converts supported claims to persistent
edges: entity resolution→role→temporal→source-authority→contradiction→accept.
7 statuses: accepted_direct/accepted_inferred/disputed/stale/superseded/
unresolved/human_review_required. accepted_inferred CANNOT support opportunity-
linked promotion; unresolved identity NEVER silently merges; disputed +
superseded retained (visible, not current). Dedup by edge key; affected-entities-
only recompute (endpoints, never global).
