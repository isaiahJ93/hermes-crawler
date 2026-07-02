/**
 * Full-list access profiles for the Gulf priority list v1 (profile-only recon —
 * no adapters, no crawling, no stealth, no Decodo). Feeds accessReport() to answer
 * Rider 1: what fraction of the priority list is actually public-crawlable, and how
 * does the rest split across the (now five) walls + login/Portal-Agent scope.
 *
 * Evidence for each is in `notes` (one probe per target, 2026-07-02).
 */
import { bahrainTenderBoardAdapter } from "../src/adapters/bahrain-tenderboard";
import { abuDhabiAdgpgAdapter } from "../src/adapters/abudhabi-adgpg";
import type { SourceAccessProfile } from "../src/adapters/types";

export const GULF_PROFILES: SourceAccessProfile[] = [
  // #1 — built adapter; authoritative profile lives on the adapter
  bahrainTenderBoardAdapter.profile(),

  // #2 Qatar Monaqasat — GEO-FENCED
  {
    source: "qatar_monaqasat",
    country: "QA",
    wallClass: "geo_fenced",
    paths: {},
    officialChannel: { available: false, note: "data.gov.qa open-data API returns 0 tender datasets; no reachable public feed" },
    proxyNeeded: false,
    botChallenge: false,
    firecrawlDependent: false,
    notes: ["monaqasat.mof.gov.qa → 89.211.53.222 (Qatar); TCP :80/:443 silent timeout from a foreign IP = geo-fence. Needs a QATAR-country egress; generic residential/Firecrawl do NOT help unless they egress from Qatar."],
  },

  // #3 Dubai eSupply — network-open but LOGIN-ONLY (JAGGAER)
  {
    source: "dubai_esupply",
    country: "AE",
    wallClass: "open",
    paths: { tender: "portal_agent" },
    officialChannel: { available: false, note: "JAGGAER; viewing opportunities requires registration/login" },
    proxyNeeded: false,
    botChallenge: false,
    firecrawlDependent: false,
    loginRequired: true,
    portalAgentDependent: true,
    notes: ["esupply.dubai.gov.ae = JAGGAER Angular SPA; /esop/guest/.../opportunity/current → 401 → authenticated toolkit. JAGGAER powers many portals → one Portal-Agent adapter could generalize."],
  },

  // #4 Abu Dhabi ADGPG — OPEN, API-FIRST (Adapter #2, built)
  abuDhabiAdgpgAdapter.profile(),

  // #5 UAE MoF Federal e-Procurement / Supplier Register — LOGIN-ONLY
  {
    source: "uae_mof_federal_eproc",
    country: "AE",
    wallClass: "open",
    paths: { tender: "portal_agent" },
    officialChannel: { available: false, note: "procurement.gov.ae → /usr/login; Federal Supplier Register = registration flow" },
    proxyNeeded: false,
    botChallenge: false,
    firecrawlDependent: false,
    loginRequired: true,
    portalAgentDependent: true,
    notes: ["procurement.gov.ae redirects to login (173 login signals). Supplier-readiness/registration target → Portal Agent."],
  },

  // #6 Saudi Etimad — FINGERPRINT_BOT (Tier-1 candidate; Tier-0 pending)
  {
    source: "saudi_etimad",
    country: "SA",
    wallClass: "fingerprint_bot",
    paths: { tender: "firecrawl_fallback" },
    officialChannel: { available: false, note: "Saudi Tier-0 official channel NOT yet investigated (deferred until Saudi confirmed priority)" },
    proxyNeeded: false,
    botChallenge: true,
    firecrawlDependent: true,
    notes: ["tenders.etimad.sa = Imperva/F5 (bobcmn) JS challenge on all pages incl homepage; headless render does not solve it. Decodo is the WRONG tool (fingerprint, not IP-rep). Firecrawl ONLY after Tier-0 confirmed absent."],
  },

  // #7 Ashghal Qatar — OPEN, render (reachable, NOT geo-fenced)
  {
    source: "ashghal_qatar",
    country: "QA",
    wallClass: "open",
    paths: { tender: "render" },
    officialChannel: { available: false },
    proxyNeeded: false,
    botChallenge: false,
    firecrawlDependent: false,
    notes: ["ashghal.gov.qa reachable (NOT geo-fenced, unlike Monaqasat); ASP.NET WebForms tenders, 44 detail links in fetch, __doPostBack pagination → render. Open public target."],
  },

  // #8 Bahrain eTendering — LOGIN-ONLY (authenticated portal)
  {
    source: "bahrain_etendering",
    country: "BH",
    wallClass: "open",
    paths: { tender: "portal_agent" },
    officialChannel: { available: false },
    proxyNeeded: false,
    botChallenge: false,
    firecrawlDependent: false,
    loginRequired: true,
    portalAgentDependent: true,
    notes: ["etendering.tenderboard.gov.bh → /Tenders/publicDash but heavy login (195 signals). Authenticated portal → Portal Agent (priority-list #8)."],
  },
];
