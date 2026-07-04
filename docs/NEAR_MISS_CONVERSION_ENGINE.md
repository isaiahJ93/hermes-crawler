# Near-Miss Conversion Engine (Move 8)
`src/leads/engines/nearMissConversion.ts`. Converts promising near misses WITHOUT
loosening standards: identify ONE highest-value missing dimension, pick the best
source class, run ONE bounded follow-up, stop on budget/diminishing returns.
Classification upgrades ONLY when evidence genuinely improves; history is
append-only; never chases a non-capable company. Conversion metrics (attempted/
converted-structural/converted-opportunity/unresolved/rejected) + source
attribution + cost.
