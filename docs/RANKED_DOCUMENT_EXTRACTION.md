# Ranked Document Extraction (Move 8)
`src/leads/ranking/rankedDocFetch.ts`. Pipeline: rank→budget→safe-fetch→MIME-validate→
hash-dedup→table extraction (reusing table-v3)→procurement records. Winner-vs-bidder/
prequalification distinctions are the FROZEN table-v3 rules; ranking only decided order.
Oversized/encrypted docs rejected; type-spoof guarded; records-per-100-documents
measured. No winner/bidder confusion; edges created only where evidence supports them.
