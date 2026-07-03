# Trigger Engine (Phase 7)

`src/leads/engines/triggers.ts` — 22 spec trigger types; deterministic detectors from
commercial events (news, secondary tier, confidence-capped at 0.8) and opportunity packages
(official tier). Every trigger carries entity, type, detected/event dates, evidence, source tier,
confidence, **expiry (decay)**, commercial implication and next validation action.

Decay windows are per-type constants (tender_opening dies at closing; awards 120d; hires 60–90d;
regulatory 365d). `activeTriggers()` filters expired ones; the QA gate `STALE_WHY_NOW` rejects
packages whose why-now cites an expired trigger.
