# Search Body Recovery (Move 11)
`src/leads/discovery/searchTemplates.ts` (recovery section). When an official
article/document BODY is missing (SPA article URL, award PDF, appointment
notice), sanctioned search FINDS the official page — which is then fetched. 9
recovery cases; official-domain-preferring queries. Evidence ONLY after the
official body is fetched (`becameEvidence` requires authoritative host + fetch);
snippet-only prohibited. Live search disabled until a client is configured (D6-
SEARCH); search contribution reported separately.
