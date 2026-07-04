# Operator-Hour Economics (Move 13)
`src/leads/output/operatorTime.ts` (reused from Phase 8). Tracks ACTIVE operator time
across 9 work types; distinguishes active from queue/wait; never fabricates timing;
reports missing coverage. Computes accepted-edges/leads/opportunity-leads per operator
hour + review-minutes per accepted-edge/rejected-item + operator time saved vs baseline
+ cost per accepted edge/lead. The commercial proof includes operator economics.
