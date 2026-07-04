# Project-Chain Completion (Move 7)
`src/leads/graph/projectChainCompletion.ts`. Uses accepted edges to complete
project chains. ProjectChainStatus: 14 slots (owner/developer/operator/financier/
regulator/consultant/PM/EPC/main/sub/supplier/package/procurement/freshness) each
direct/inferred/unknown — direct beats inferred, nothing invented. completeness
metric; missingLinks; ONE bounded research action per highest-value missing link
(capped), reusing the persistent graph before new research; stop on diminishing
returns.
