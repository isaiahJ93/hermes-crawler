/**
 * Managed-wall corpus CANDIDATES (Phase 4 Track 3). Public, non-authenticated
 * targets suspected to sit behind each major bot-defense vendor, plus clean
 * controls behind the same vendors. `npm run wall:probe` detects the actual
 * vendor + current wall state from response signatures; the curated, frozen wall
 * corpus is built from confirmed detections (any change bumps the version).
 *
 * NO authenticated/private targets. NO evasion — this measures acquisition of
 * PUBLIC pages via standards-compliant methods only.
 */

export const WALL_CORPUS_VERSION = "0.1.0-candidates";

export interface WallCandidate {
  id: string;
  url: string;
  suspectedVendor: string; // to be confirmed by the probe
  expectClean?: boolean; // a clean/control page behind the same vendor (should NOT wall)
  notes?: string;
}

/* eslint-disable max-len */
export const WALL_CANDIDATES: WallCandidate[] = [
  // ── Cloudflare (managed challenge) ──
  { id: "cf-g2", url: "https://www.g2.com/", suspectedVendor: "cloudflare" },
  { id: "cf-indeed", url: "https://www.indeed.com/", suspectedVendor: "cloudflare" },
  { id: "cf-glassdoor", url: "https://www.glassdoor.com/index.htm", suspectedVendor: "cloudflare" },
  { id: "cf-zillow", url: "https://www.zillow.com/", suspectedVendor: "cloudflare" },
  { id: "cf-crunchbase", url: "https://www.crunchbase.com/", suspectedVendor: "cloudflare" },
  { id: "cf-yelp", url: "https://www.yelp.com/", suspectedVendor: "cloudflare" },
  { id: "cf-upwork", url: "https://www.upwork.com/", suspectedVendor: "cloudflare" },
  { id: "cf-patreon", url: "https://www.patreon.com/", suspectedVendor: "cloudflare" },
  { id: "cf-discord", url: "https://discord.com/", suspectedVendor: "cloudflare" },
  { id: "cf-clean-cloudflare", url: "https://www.cloudflare.com/", suspectedVendor: "cloudflare", expectClean: true },
  { id: "cf-clean-digitalocean", url: "https://www.digitalocean.com/", suspectedVendor: "cloudflare", expectClean: true },

  // ── Imperva / Incapsula / TSPD ──
  { id: "imp-etimad", url: "https://tenders.etimad.sa/Tender/AllTendersForVisitor", suspectedVendor: "imperva" },
  { id: "imp-adnoc", url: "https://www.adnoc.ae/", suspectedVendor: "imperva" },
  { id: "imp-saudi-moj", url: "https://www.moj.gov.sa/en", suspectedVendor: "imperva" },
  { id: "imp-tv5", url: "https://www.tv5monde.com/", suspectedVendor: "imperva" },
  { id: "imp-samsung", url: "https://www.samsung.com/", suspectedVendor: "imperva" },

  // ── F5 ASM / BIG-IP / Shape ──
  { id: "f5-adgpg", url: "https://www.adgpg.gov.ae/en/For-Suppliers/Public-Tenders", suspectedVendor: "f5_big_ip", notes: "empty-Cookie F5 case (fixed in Phase 2)" },
  { id: "f5-dib", url: "https://www.dib.ae/", suspectedVendor: "f5_big_ip" },
  { id: "f5-emirates-nbd", url: "https://www.emiratesnbd.com/en", suspectedVendor: "f5_big_ip" },

  // ── Akamai (Bot Manager) ──
  { id: "ak-nike", url: "https://www.nike.com/", suspectedVendor: "akamai" },
  { id: "ak-walmart", url: "https://www.walmart.com/", suspectedVendor: "akamai" },
  { id: "ak-bestbuy", url: "https://www.bestbuy.com/", suspectedVendor: "akamai" },
  { id: "ak-homedepot", url: "https://www.homedepot.com/", suspectedVendor: "akamai" },
  { id: "ak-ups", url: "https://www.ups.com/", suspectedVendor: "akamai" },
  { id: "ak-delta", url: "https://www.delta.com/", suspectedVendor: "akamai" },
  { id: "ak-marriott", url: "https://www.marriott.com/", suspectedVendor: "akamai" },
  { id: "ak-ticketmaster", url: "https://www.ticketmaster.com/", suspectedVendor: "akamai" },
  { id: "ak-clean-adobe", url: "https://www.adobe.com/", suspectedVendor: "akamai", expectClean: true },
  { id: "ak-clean-ibm", url: "https://www.ibm.com/", suspectedVendor: "akamai", expectClean: true },

  // ── DataDome ──
  { id: "dd-leboncoin", url: "https://www.leboncoin.fr/", suspectedVendor: "datadome" },
  { id: "dd-vinted", url: "https://www.vinted.com/", suspectedVendor: "datadome" },
  { id: "dd-footlocker", url: "https://www.footlocker.com/", suspectedVendor: "datadome" },
  { id: "dd-hermes", url: "https://www.hermes.com/us/en/", suspectedVendor: "datadome" },
  { id: "dd-rakuten", url: "https://www.rakuten.com/", suspectedVendor: "datadome" },
  { id: "dd-seloger", url: "https://www.seloger.com/", suspectedVendor: "datadome" },

  // ── PerimeterX / HUMAN ──
  { id: "px-zillow2", url: "https://www.zillow.com/homes/", suspectedVendor: "perimeterx" },
  { id: "px-grubhub", url: "https://www.grubhub.com/", suspectedVendor: "perimeterx" },
  { id: "px-shopify", url: "https://www.shopify.com/", suspectedVendor: "perimeterx" },
  { id: "px-fiverr", url: "https://www.fiverr.com/", suspectedVendor: "perimeterx" },
  { id: "px-wellsfargo", url: "https://www.wellsfargo.com/", suspectedVendor: "perimeterx" },

  // ── intermittent / borderline (may or may not wall a clean client) ──
  { id: "int-similarweb", url: "https://www.similarweb.com/", suspectedVendor: "unknown", notes: "served clean to a browser-like client in Phase 4" },
  { id: "int-nseindia", url: "https://www.nseindia.com/", suspectedVendor: "unknown" },
  { id: "int-imdb", url: "https://www.imdb.com/", suspectedVendor: "unknown", notes: "HTTP 202 soft-block observed" },
  { id: "int-producthunt", url: "https://www.producthunt.com/", suspectedVendor: "unknown" },
  { id: "int-reuters", url: "https://www.reuters.com/technology/", suspectedVendor: "unknown" },
  { id: "int-etsy", url: "https://www.etsy.com/", suspectedVendor: "unknown" },

  // ── clean public controls (no wall expected — false-positive guard) ──
  { id: "clean-example", url: "https://example.com/", suspectedVendor: "none", expectClean: true },
  { id: "clean-wikipedia", url: "https://en.wikipedia.org/wiki/Main_Page", suspectedVendor: "none", expectClean: true },
  { id: "clean-mdn", url: "https://developer.mozilla.org/en-US/", suspectedVendor: "none", expectClean: true },
  { id: "clean-python", url: "https://docs.python.org/3/", suspectedVendor: "none", expectClean: true },
  { id: "clean-github", url: "https://github.com/", suspectedVendor: "none", expectClean: true },
  { id: "clean-npm", url: "https://www.npmjs.com/", suspectedVendor: "none", expectClean: true },
];
/* eslint-enable max-len */
