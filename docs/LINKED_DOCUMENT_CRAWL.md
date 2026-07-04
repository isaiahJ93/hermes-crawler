# Linked Document Crawl & Attachment Graph (Move 5)
`src/leads/discovery/traversalProfiles.ts` (attachment section). Mines linked
PDF/XLSX/CSV/DOCX/ZIP with anchor text + file type; 7 attachment predicates
(LINKS_TO/SUPERSEDES/AMENDS/DESCRIBES/LISTS/NAMES/DEFINES). Hash-dedup mirrors,
amendment supersession by date, retain old versions. Only public links; bounded
size/count; password-protected/oversized archives → HumanReviewQueue (never
auto-extracted).
