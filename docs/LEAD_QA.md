# Lead QA (Phase 12)

`src/leads/qa/gates.ts` — the pipeline: producer → deterministic schema/provenance/tier lint →
contradiction scan → auditor (fresh Codex context, evidence-only input) → human review →
publication.

**Deterministic hard failures:** unsupported merges, private-email-pattern guessing, fabricated
timing, unsupported angles, absence-as-fact phrasing, hidden searched coverage, evidence-free or
decay-free triggers, discovery-tier-only support, high-band without official provenance or
why-now, fused scores. **Contradiction scan:** evidenced+not-found conflicts, stale why-now.

**Codex-only policy:** independence via separate executions — `auditorCommand()` refuses
producer==auditor; the auditor sees only the evidence package; NEEDS_MORE_RESEARCH loops back;
no silent rewrites. Rubrics for the 11 spec dimensions live with the auditor prompts.
