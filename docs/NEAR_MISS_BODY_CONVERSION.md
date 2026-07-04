# Near-Miss Body Conversion (Move 9)
`src/leads/engines/nearMissBodyConversion.ts`. Converts research candidates by
filling ONE missing evidence dimension via a bounded article/document/search
follow-up, updating the graph, and RE-EVALUATING linkage through the same v3
gate. The outcome is READ from the re-evaluated path, never forced. One active
attempt per missing link; no loops; source attribution + cost tracked; no
precision regression.
