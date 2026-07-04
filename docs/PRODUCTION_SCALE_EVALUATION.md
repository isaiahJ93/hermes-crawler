# Production-Scale Evaluation (Move 12)
`src/leads/live/scaleEval.ts`. Staged synthetic/fixture load (250/1k/5k) +
duplicate replay + restart recovery + parser failures. Hard bars all held:
duplicate lead creation = 0, duplicate graph-edge creation = 0, lost completed
work after restart = 0, unsupported promotion = 0; dead-letter jobs preserved;
terminal job states never resurrect. No uncontrolled expensive live tests.
