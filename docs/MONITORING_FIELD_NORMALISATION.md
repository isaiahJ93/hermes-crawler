# Monitoring Field Normalisation (Move 12)
`src/leads/live/monitoringNormalize.ts`. FIXES the Phase-6 Pilot-C false-material rate
(dynamic landing pages classified material). Strips timestamps, update stamps, view/
social counters, session/request ids, cookie banners, ad slots, trending/latest
blocks, random ids — then applies the base meaningful-diff. Prefers 12 STRUCTURED
commercial fields (tenderStatus/deadline/awardee/buyer/projectStage/category/lot/
documentVersion/registrationStatus/prequalificationStatus/awardValue/amendmentNumber).
Dynamic-only change = COSMETIC; a real field change (e.g. deadline) stays MATERIAL —
recall preserved, no suppression of real commercial changes.
