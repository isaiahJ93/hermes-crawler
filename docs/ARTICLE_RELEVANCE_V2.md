# Article Relevance v2 (Move 3)
`src/leads/discovery/articleBody.ts` (relevance section). Two-stage: index-level
(HIGH RECALL — title/URL/teaser + project context bias so material articles are
never dropped early) then body-level (HIGH PRECISION — named entities + award/
procurement language). Grades: high/medium/research_candidate/irrelevant/
human_review. Careers/ESG/lifestyle/CSR content rejected unless it carries an
explicit commercial event.
