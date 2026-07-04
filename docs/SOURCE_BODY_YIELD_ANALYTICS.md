# Source Body Yield Analytics (Move 12)
`src/leads/engines/bodyYieldAnalytics.ts`. Measures which routes create useful
relationships/leads: index endpoint → discovered URL → fetched body → accepted
edge → opportunity path. Answers the 7 questions (best feeds, edge-producing
sources, lead-supporting predicates, render-worth-it methods, noise sources).
Every conclusion exposes sample size + uncertainty. Recommendations (deprioritise
noise / render worth it / prefer feed) are proposal-only, autonomousActivation=
false.
