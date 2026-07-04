# Power & Sample-Size Gate (Move 9)
`src/leads/ranking/powerGate.ts`. Makes it MECHANICALLY impossible to call an
underpowered run decisive. 5 verdicts: adequately_powered / underpowered_source_limited
/ underpowered_resource_limited / invalid_arm_overlap / invalid_protocol_deviation.
Targets ≥100 article fetches/arm, ≥50 documents/arm. No post-hoc target reduction (99<100
fails); a missing required arm → invalid_protocol_deviation (no completion claim); arm
overlap → invalid_arm_overlap. decisiveClaimAllowed=false unless adequately_powered.
Source-limited is a VALID honest verdict.
