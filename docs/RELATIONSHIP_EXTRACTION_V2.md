# Relationship Extraction v2 (Move 4)
`src/leads/discovery/relationshipV2.ts`. 25 predicates (OWNS/DEVELOPS/OPERATES/
FINANCES/REGULATES/DESIGNS/MANAGES/CONSULTANT_FOR/EPC_FOR/MAIN_CONTRACTOR_FOR/
SUBCONTRACTOR_FOR/SUPPLIES/AWARDED_CONTRACT_FOR/APPOINTED/JV/PARTNER/WON_LOT/
BID_FOR/SHORTLISTED/PREQUALIFIED/REGISTERED/ANNOUNCED/ISSUED_TENDER/
OPENED_REGISTRATION/OPENED_PREQUALIFICATION). RelationshipEvidence carries
sentence + offsets + method + direct + confidence + authority. Deterministic
lexical rules first; buyer-scope events supported. HARD distinctions enforced:
award-vs-announcement/MOU, bidder-vs-winner, prequalified-vs-awarded, consultant-
vs-EPC, main-vs-sub, mention-vs-participation. Every edge is reconstructable.
