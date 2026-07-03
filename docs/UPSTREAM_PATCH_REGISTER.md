# Upstream Patch Register

Tracks every modification to Hermes core (NousResearch/hermes-agent) made by the Vaultry work.

| # | Date | Subsystem | Patch | Isolation | Tests | Upstream-contribution candidate |
|---|------|-----------|-------|-----------|-------|--------------------------------|
| — | —    | —         | **NONE — zero core patches to date** | — | — | — |

The installed clone (`~/.hermes/hermes-agent`, pin `81a4f28`) remains byte-clean
(`git status` empty). All Super Saiyan work lives in hermes-crawler's `src/leads/` extension
layer, user-space profiles/skills, and the kanban/cron data dirs. The spec's `hermes leads`
command surface is provided as `npm run leads -- …` (extension-level); a shell alias can map
`hermes leads` onto it without touching upstream. If a future phase genuinely needs a core hook,
it must be recorded here as an isolated, documented, tested patch.
