# Evidence Gap Analysis (Phase 8)

`src/leads/engines/gaps.ts` — Vaultry-specific, phrasing-safe. Assesses what is publicly
evidenced vs NOT FOUND in the reviewed sources across 8 aspects (ISO, buyer registration,
project references, HSE, local content, capability statement, buyer/client evidence, freshness).

Hard rules: absence is NEVER stated as fact ("No current public evidence of X was found across
the reviewed sources"); every finding carries `searchedCoverage` (what was actually reviewed),
evidence found/not found, uncertainty and confidence. The QA gates `ABSENCE_PHRASING` and
`COVERAGE_HIDDEN` enforce this on every outgoing package; the phrasing gold corpus locks it.
