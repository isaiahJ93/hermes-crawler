# Distinct Document Execution Path (Move 6)
`src/leads/ranking/distinctExecution.ts` (assertDocumentPilotDistinct). Fixes the
Phase-8 bug where the document pilot silently ran the article-enrichment path. Asserts:
pilotMode=document_yield, documentCandidateCount>0, documentFetchJobs>0,
documentExtractionJobs>0, articleEnrichmentJobs NOT substituted. FAILS if the pilot ran
the article path only, produced no document work, or an artifact identical to Pilot A.
