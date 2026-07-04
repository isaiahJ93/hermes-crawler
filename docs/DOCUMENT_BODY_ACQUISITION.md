# Document Body Acquisition (Move 5)
`src/leads/discovery/documentBody.ts`. Fetches linked documents at scale: MIME/
type verification, size caps, type-spoof guard (extension≠served MIME), safe
archive handling (encrypted → classify, never expand), hash dedup, deterministic
idempotency. Feeds document v2 / table v3 for structured extraction with exact
winner/bidder/prequalification semantics. Partial results preserved.
