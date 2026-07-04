# Project/Award/Appointment Relationship Extraction (Move 2)
`src/leads/discovery/relationshipExtraction.ts`. 13 predicates (OWNS/DEVELOPS/
DESIGNS/MANAGES/AWARDED_MAIN_CONTRACT_FOR/EPC_FOR/APPOINTED_TO/SUBCONTRACTOR_FOR/
SUPPLIES/JOINT_VENTURE_PARTNER_ON/WON_LOT/BID_FOR/PREQUALIFIED_FOR), 14 roles.
Deterministic phrase rules first. Each edge carries subject/predicate/object/
role/direct-vs-inferred/source/date/evidence-span/confidence/authority/first-seen/
last-confirmed/mission/method. HARD RULES enforced: working-on/supporting/
partnering/MOU/intent ≠ award; bidder≠winner; prequalified≠awarded; mention≠
participation; consultant appointment≠EPC award.
