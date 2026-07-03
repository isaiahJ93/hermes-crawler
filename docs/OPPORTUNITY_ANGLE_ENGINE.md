# Opportunity Angle Engine (Phase 10)

`src/leads/engines/angles.ts` — spec's 21 angle types; deterministic detectors currently fire
for: direct_tender (matched open tenders), registration_opening / prequalification_window and
awarded_main_contract_downstream (from triggers), buyer_registration_gap / certification_access_gap /
local_content_opportunity / expansion_readiness_gap (from evidence gaps, negative-space with
searched coverage), cross_border_capability_match (multi-market profiles). Detectors only fire
when their evidence exists — no padding to reach counts.

Every angle: related entity ids, observations, reasoning type, commercial rationale, sourced
timing only, evidence, confidence, uncertainty, disconfirming-evidence slot, next validation
actions. **Validation (`validateAngle`) fails angles with no evidence, empty relationship chains,
invented timing, thin rationale, or discovery-only support — failed angles never reach the
operator (`acceptAngles`).** Remaining angle types activate as their upstream signals
(frameworks, policy, concentration analytics) come online; listed as partial in the pilot report.
