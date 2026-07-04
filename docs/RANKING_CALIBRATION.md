# Ranking Calibration (Move 11)
`src/leads/ranking/calibration.ts`. Compares predicted rank band with ACTUAL body +
edge yield: per-band precision, over-predicted sources (high band, 0 edges), under-
predicted sources (exploration lane yielded edges). Proposes term-weight/source-
profile/path/document-priority/budget/exploration changes. Workflow: observed → report
→ proposal → offline replay → gold regression → operator approval → versioned
activation. No autonomous weight updates (autonomousActivation=false).
