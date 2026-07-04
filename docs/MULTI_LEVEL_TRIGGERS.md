# Multi-Level Triggers (Move 9)

`src/leads/engines/multiTrigger.ts`. Triggers gain a scope: company / project /
buyer_ecosystem / market. A non-company trigger reaches a company ONLY through
an EVIDENCED supported relationship (e.g. an EPC award reaches a company that is
evidenced as subcontracting/supplying that project). Confidence is discounted for
the inference hop and capped by relationship directness. Market-scope triggers
are NEVER attached directly to a company — broad market news never lands on
unrelated companies. Shared decay model with the Phase-2 trigger engine.
