# Document-Led Discovery (Move 7)

`src/leads/discovery/documentLed.ts`. Extracts company entities + roles from
acquired document text (award/tender/bidder/prequal PDFs, contractor registers,
exhibitor catalogues, EN + AR tables): winning_bidder / bidder / awardee /
prequalified / registered_contractor / listed_supplier / exhibitor /
project_participant. Captures legal names, registration numbers, buyer
relationships, evidence spans, dates. This is where the previously-deferred
award-PDF winning-bidder extraction lives. Strong-key resolution; suffix-
ambiguous names go to HumanReviewQueue (no fuzzy merge). Native text only — no
repeated OCR.
