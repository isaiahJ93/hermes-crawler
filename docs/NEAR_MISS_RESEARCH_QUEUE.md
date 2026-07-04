# Near-Miss Research Queue (Move 8)

`src/leads/engines/nearMiss.ts`. A promising candidate is not discarded for one
missing dimension. 12-reason taxonomy (missing_trigger, missing_direct_capability,
missing_buyer_relationship, missing_project_relationship, missing_contact_route,
stale_evidence, thin_company_site, blocked_source, category_ambiguity,
entity_ambiguity, insufficient_source_authority, unknown_registration_status).
AT MOST one bounded follow-up per reason class (fetch budget), never re-queues an
attempted reason, candidate cap, dedupe, drops exhausted candidates. blocked_source
and entity_ambiguity carry zero-fetch human-queue follow-ups. A research candidate
is NOT a promoted lead.
