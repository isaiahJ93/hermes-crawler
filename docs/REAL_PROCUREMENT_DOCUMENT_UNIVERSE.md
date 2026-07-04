# Real Procurement-Document Universe (Move 5)
`src/leads/ranking/distinctExecution.ts` (freezeDocumentUniverse). Builds a FROZEN
public procurement-document candidate set before ranking (award/bidder/tender-result/
prequal/plan/framework/contractor/supplier/category/appointment/amendment/…). Dedups
mirrors by URL; preserves referring-page + anchor + authority; DOCUMENT_TARGET=100;
reports source-limited honestly if fewer valid public documents exist; no guessed
winner/bidder status before extraction.
