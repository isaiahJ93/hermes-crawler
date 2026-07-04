# Buyer Ecosystem Deep Population (Move 4)
`src/leads/graph/ecosystemDeep.ts`. 10 non-collapsible status semantics
(registered_supplier/public_award_recipient/historic_contractor/public_bidder/
prequalified_party/project_participant/consultant/epc/likely_relevant_supplier/
unknown). Fields: legal identity, parent authority, onboarding, CPV/UNSPSC,
local-content, doc requirements, contacts, guidance. Registered status NEVER
inferred from participation (validated). 11-dim completeness metrics (coverage
gauge, NOT a promotion score). Merge keeps strongest EVIDENCED status.
