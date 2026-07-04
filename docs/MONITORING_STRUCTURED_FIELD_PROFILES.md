# Monitoring Structured-Field Profiles (Move 13)
`src/leads/live/monitoringNormalize.ts` (classifyStructured). Per-source structured-
field profiles (tracked commercial fields + extra noise patterns). Material ONLY if a
TRACKED field or the meaningful normalized hash changed; banners/timestamps/ref-codes/
page-numbers/counters suppressed as cosmetic. Injected real changes (deadline) stay
detectable (recall preserved, regression-covered). Improves over Phase-7's 9→8 result.
