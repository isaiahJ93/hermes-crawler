# Opportunity Linkage v3 (Move 8)
`src/leads/engines/opportunityLinkageV3.ts`. Converts ACCEPTED edges into
opportunity-linked leads over 7 path types (public bidder / prequalified /
historic-buyer+current / participant+downstream / supplier-list+active / award-
chain+follow-on / consultant-EPC+upcoming). OpportunityLinkagePath exposes every
edge + source + cap/timing refs + coverage + conflicts + pathStrength (direct/
strong/research_candidate/unsupported) + missingLinks + whyNow. accepted_inferred
never promotes; sector/geography similarity alone is unsupported; structural-fit
retained when the path is incomplete; no hidden inference chain.
