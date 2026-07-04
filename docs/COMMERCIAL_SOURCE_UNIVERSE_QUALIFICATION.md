# Commercial Source-Universe Qualification (Move 2)
`src/leads/ranking/newsIndexRecovery.ts` (qualifyUniverse). Determines whether a
recovered index has enough commercial material for the powered run. Samples +
classifies into 13 classes (award/appointment/tender/procurement/bidder/milestone/
supplier/corporate/CSR/careers/brand/irrelevant/unknown). PRE-REGISTERED criteria
(fixed BEFORE inspection): commercial-signal≥0.3, corporate-noise≤0.6, title≥0.5,
≥5 items. Rejects high-volume-low-signal indexes; prefers source diversity over a
single dominant sitemap; honest small-sample rejection.
