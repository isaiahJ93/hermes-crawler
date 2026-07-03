# Lead Assessment (Phase 9)

`src/leads/engines/assessment.ts` — 12 spec dimensions (icpFit … freshness), each a
`ScoredDimension` with score, reason, evidence, confidence and missingEvidence. **No fused
score exists**; the priority band (high/medium/watch/reject/human_review) is a deterministic
rule over dimensions, and the NFS QA gate rejects any smuggled score field.

Honesty properties: unprofiled companies cap at reject with missing-evidence entries (never
guessed); news-only triggers cap triggerStrength at 0.5 with a "verify officially" gap; zero
public contacts routes to human lookup instead of email guessing; whyNow lines carry dates and
expiries.
