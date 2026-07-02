# Portal Agent — Scoping Paper (SCOPE ONLY — no build authorized)

**Date:** 2026-07-02 · **Status:** open decisions — this is a Vaultry business/compliance
decision, not a crawler engineering reflex. Nothing below is a build plan; it is the set of
questions that must be answered (and by whom) before a Portal Agent line item can even be estimated.

## Why this is on the table now

Profiling of the 8-target Gulf priority list (`npm run access:report`, 2026-07-02):
**login-only / Portal-Agent targets = 37.5%** — equal to the public crawler's entire
self-hostable share (37.5%). The public crawler is not the bottleneck anymore; the biggest
single coverage unlock is authenticated portal access, not more public-crawler work.

| Target | Country | Platform | Signal |
|---|---|---|---|
| `dubai_esupply` | AE | **JAGGAER** (Angular SPA) | `/esop/guest/…/opportunity/current` → 401; viewing opportunities requires registration/login |
| `uae_mof_federal_eproc` | AE | Federal Supplier Register | procurement.gov.ae redirects to `/usr/login` (173 login signals) |
| `bahrain_etendering` | BH | Bahrain eTendering | `/Tenders/publicDash` behind heavy login (195 signals) |

**JAGGAER generalization thesis — TESTED 2026-07-02 (unauthenticated observation only):**

| Target | Platform verdict | Evidence |
|---|---|---|
| `dubai_esupply` | **JAGGAER — confirmed** | SPA at `/esupply/web/index.html`: 11 JAGGAER markers + `esop` paths |
| `uae_mof_federal_eproc` | **NOT JAGGAER** — ASP.NET (`page.aspx/en/usr/login`), vendor unconfirmed | Login = **UAE PASS** federated identity (38 markers) + password + OTP + reCAPTCHA |
| `bahrain_etendering` | **NOT JAGGAER** — bespoke `/Tenders/` app (jQuery/Bootstrap/amCharts) | `publicDash` probed: returns **aggregate stats only** (66 live / 6,275 total tenders, JSON), no row-level tender data unauthenticated → stays portal-agent-dependent |

**Verdict: the thesis does NOT hold within the current priority list** — one JAGGAER adapter
covers exactly one of the three targets. The 37.5% unlock therefore costs ~3 distinct
integrations, not 1. JAGGAER may still generalize *beyond* this list (other Gulf entities run
it), but that is a market question, not a priority-list fact. This changes the Portal Agent
cost/benefit input and should be weighed before Decisions 1–3 are taken.

Additional fingerprint facts for Decision 4: UAE MoF login is UAE PASS-first — sessions bind to
a *person*, strengthening Decision 1-A/B; reCAPTCHA present on the login page (a human
checkpoint we honor, never bypass). Dubai eSupply follows the standard JAGGAER `esop` login
flow. Bahrain eTendering's login shape needs a rendered look (login form not in raw HTML).

## Decision 1 — Who owns and logs into the portal account? *(BLOCKING)*

Portal accounts on these systems are **supplier registrations** — they belong to a legal entity,
carry commercial registration numbers, and are approved by the government buyer. Options:

- **A. The client (supplier) owns the account; Vaultry is granted delegated access.**
  Cleanest ownership story; requires a per-client authorization artifact (signed mandate) and
  per-client credentials handling.
- **B. The client operates the session; Vaultry software runs on their side / in their browser.**
  Lowest legal surface (the account holder is the operator); highest product friction.
- **C. Vaultry registers its own supplier account.**
  Almost certainly misrepresents who the supplier is on a government register — likely
  **not viable** for anything beyond looking at what a logged-in view exposes. Flag with counsel
  before even a pilot.

> Owner: Vaultry (Isaiah + counsel). Engineering cannot pick this.

## Decision 2 — Do portal terms permit automated access and data reuse? *(BLOCKING)*

Per portal, someone must actually read: the portal ToS / registration agreement, any
"acceptable use" page, and robots/legal notices on the authenticated side. Questions to answer
verbatim, per portal: Is automated/scripted access addressed? Is data redistribution or reuse
restricted? Is there an official API or bulk channel for registered suppliers (Tier 0 —
check FIRST, as ratified)? Is delegated/third-party access addressed?

**Operator principle applies: the readable primary source (the portal's own terms) overrides
any assumption. If terms are silent, that is a counsel question, not a default-yes.**

> Owner: Vaultry compliance. Deliverable: a 1-page terms summary per portal with quotes + URLs.

## Decision 3 — What is Vaultry's role? *(BLOCKING — determines the whole product shape)*

- **Read-only assistant:** sees what the supplier sees; extracts opportunities/status into
  Hermes. Lowest risk; matches the crawler's existing "evidence-readiness" frame.
- **Client's agent:** acts on the supplier's behalf (downloads docs, updates profile, uploads
  evidence) under explicit mandate. Requires Decision 1-A plus per-action authorization design.
- **The supplier:** Vaultry transacts as the account holder. Effectively Decision 1-C — flagged,
  likely non-viable.

The Vaultry product thesis (readiness, not bidding) suggests **read-only first**, but that is a
business call: it caps the value story at visibility, and leaves submission workflows on the client.

> Owner: Vaultry (product + counsel).

## Decision 4 — How do 2FA / human checkpoints work? *(scoping observation + design constraint)*

Per portal, scoping must record: 2FA type (SMS/email OTP, authenticator, UAE PASS federated
identity?), session lifetime, re-auth triggers, and CAPTCHA placement. Design constraint that is
**not negotiable regardless of the other decisions**: human checkpoints are honored, never
bypassed. If a portal requires an OTP, a human supplies it (checkpoint UX), and the session
proceeds; the agent never solves CAPTCHAs, spoofs fingerprints, or evades bot defenses. This is
the same posture already proven in the job-agent brief and consistent with Hermes's honest
wall-classification ethic — a wall is classified, not defeated.

> Note: UAE PASS (if any AE portal requires it) is a national identity system — that binds the
> session to a *person*, not a company, and materially strengthens the case for Decision 1-A/B.

## Decision 5 — Allowed action ladder *(pick a rung; each rung is a separate authorization)*

1. **View** opportunity lists/detail visible to the logged-in supplier
2. **Download** tender documents attached to visible opportunities
3. **Profile update** (supplier registration data — expiry dates, certificates list)
4. **Evidence upload** (certificates, prequalification docs)
5. **Submission** (bids/responses) — **highest risk; recommend explicitly out of scope for v1
   regardless of other decisions** (an erroneous automated submission on a government portal is
   not a recoverable class of bug)

Each rung above "View" changes state on a government system and needs its own mandate language,
its own audit artifact, and its own kill-switch.

> Owner: Vaultry. Engineering recommendation (only where technical): rungs 1–2 max for any pilot.

## Decision 6 — Audit / provenance requirements *(engineering can draft; Vaultry ratifies)*

Minimum viable audit trail for ANY rung, aligned with Hermes provenance already shipped
(adapter/version/fetchedAt/httpStatus/rendered/proxyMode on every record):

- Per-session: who authorized (client mandate ref), which account, login timestamp, 2FA
  checkpoint actor, session end.
- Per-action: timestamp, action type (rung), target object (tender id / document), outcome,
  **screenshot at each state-changing step** (rungs 3–5) or at list/detail render (rungs 1–2).
- Retention: immutable store, system-of-record = Postgres (consistent with Hermes invariant);
  screenshots in object storage keyed by session id.
- Every extracted record carries `provenance.portalSession` + the mandate reference.

## Decision 7 — Explicitly prohibited actions *(draft list; Vaultry ratifies)*

- No CAPTCHA solving/outsourcing; no fingerprint spoofing; no bot-defense evasion of any kind.
- No credential sharing across clients; no credential storage outside the agreed vault.
- No submission (rung 5) in v1 under any configuration.
- No action without a live, unexpired client mandate; no continued access after mandate revocation.
- No scraping of other suppliers' data incidentally visible (competitor bids, participant lists)
  beyond what the record legitimately requires.
- Never fabricate a mandatory gate outcome — if a portal blocks an action, the block is recorded
  and surfaced, not worked around.

## Scoping deliverables (all safe to produce now, no build)

1. **Platform fingerprint memo** — unauthenticated-only observation of the three targets:
   vendor (JAGGAER?), login flow shape, 2FA type, any Tier-0 supplier API mentioned in docs.
   *(Engineering — ✅ DONE 2026-07-02, table above. Remaining: rendered look at Bahrain login
   form; Tier-0 supplier-API doc sweep per portal.)*
2. **Terms summary per portal** (Decision 2). *(Vaultry compliance.)*
3. **Role + account-ownership decision** (Decisions 1, 3). *(Vaultry + counsel.)*
4. **Ratified action ladder + prohibited list** (Decisions 5, 7). *(Vaultry.)*
5. Only after 1–4: a build estimate, sized against the JAGGAER-generalization result from (1).

## Related decision (same track, ratified 2026-07-02)

**Qatar egress: DEFERRED.** `qatar_monaqasat` is the only geo-fenced platform; `ashghal_qatar`
is reachable, so Qatar as a country is not fully fenced. Revisit country-specific egress only if
**2+ more Qatar targets** return `geo_fenced`.
