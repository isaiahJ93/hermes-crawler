# Phase-3 Recall Evaluation

`scripts/leads-eval3.ts` (`npm run leads:eval3`). Compares candidate-generation
routes on a known-relevant ground-truth set (deterministic, offline):
- A company-first (Phase-2) · B opportunity-first · C project-chain ·
  D buyer-ecosystem · E combined.

Result: opportunity-first reaches ≥ company-first; project-chain recovers
off-register companies; combined = 100% known-relevant recall at 100% direct-
capability precision; a no-relevant-capability company (catering) never enters
the opportunity-first funnel. All bars PASS. Live-corpus recall at scale remains
deferred (operator-ratified gold expansion).
