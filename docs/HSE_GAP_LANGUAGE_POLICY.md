# HSE / Certification Gap Language Policy (D5, ratified 2026-07-04)

Both pilot auditor escalations are ratified as standing policy.

**No HSE-gap or certification-gap language may be used in outreach without
operator confirmation.** Every gap finding is INTERNAL by default:
`EvidenceGapSignal.externalUse = "operator_confirmation_required"` (engine-set;
only an operator flips it to "operator_confirmed").

Allowed internal wording:
- "No current public evidence of [item] was found across the reviewed sources."
- "Public evidence coverage is incomplete."
- "Operator confirmation required before external use."

Prohibited external wording without confirmation (and prohibited internally as
absence-as-fact — QA rule ABSENCE_PHRASING):
- "The company lacks HSE systems." / "does not have ISO 45001." /
  "is non-compliant." / "is not qualified." / any equivalent absence claim.

Every finding retains: searched source coverage, dateChecked, evidence found,
evidence not found, uncertainty, confidence, human-review status — enforced by
the EvidenceGapSignal type and the COVERAGE_HIDDEN QA gate.
