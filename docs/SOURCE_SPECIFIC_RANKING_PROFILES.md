# Source-Specific Ranking Profiles (Move 4)
`src/leads/ranking/ranker.ts` (SourceRankingProfile). Per-source path/title patterns,
preferred/low-value categories, preferred document types, source-specific term
weights, date window, authority + historic-yield weights, exploration rate. Profiles
for Mubadala/EWEC/RCU + verified buyers. Profiles NEVER override hard integrity rules
(careers stays a reject regardless); recommendation-only until approved; contribution
recorded in the rank explanation.
