# Lead Outcome Learning (Move 11)

`src/leads/engines/feedback.ts` (Postgres `leads_outcomes`, `leads_rule_proposals`).
Captures 14 operator outcome labels and attributes positive/negative results to
source families, trigger types, lead types, geographies, sectors, capability
matches and angle types. Proposes candidate rule changes (prioritise/deprioritise
a source family) but NEVER auto-activates: every proposal is
`autonomousActivation:false`, `requiresOfflineEval/RegressionTest/OperatorApproval:true`
and persists as status 'proposed'. Loop: outcome → proposal → offline eval →
regression test → operator approval → versioned activation (the last two steps
are gated, external, and human-controlled).
