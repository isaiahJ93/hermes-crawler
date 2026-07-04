# Project-Chain Discovery (Move 3)

`src/leads/discovery/projectChain.ts`. Traverses owner→developer→consultant→PM→
EPC→subcontractor→supplier→downstream, reaching companies absent from registers
and tender-result pages. 12 relationship types (owns/develops/designs/manages/
main_contracts/epc_for/subcontracts/supplies/consults/operates/finances/
regulates). Every edge: source, evidence span, date, confidence, direct-vs-
inferred, firstSeen/lastConfirmed. Only explicit statements produce `direct`
edges. Bounded BFS: branch depth, relevance threshold, duplicate suppression,
company budget, diminishing-returns stop — no unbounded expansion.
