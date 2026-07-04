# Opportunity-First Discovery (Move 2)

`src/leads/discovery/opportunityFirst.ts`. Reverses company-first: a live
opportunity is decomposed into work packages (owner/buyer/project/geography/
sector/category/stage/deadline/registration/prequal), required capabilities are
derived, and directly-capable suppliers are generated as candidates.

Package evidence basis is explicit: direct_package_evidence /
structured_category_evidence / repeated_project_pattern / supported_inference /
weak_hypothesis. Inferred/pattern packages are DISCLOSED and flagged
humanReviewRequired — hidden packages are never invented. A candidate qualifies
only on a DIRECT capability match (Phase-2 precision rule preserved). Downstream
subcontract implications from awards are disclosed inference, not asserted work.
