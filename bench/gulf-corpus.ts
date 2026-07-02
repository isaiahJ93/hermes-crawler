/**
 * Gulf Target Corpus — the product target is Gulf opportunity intelligence
 * (UAE, Saudi, Qatar, Bahrain; later wider GCC). PUBLIC pages only. Login-only
 * supplier portals and authenticated profile/upload workflows are OUT OF SCOPE for
 * the crawler benchmark — those belong to a later Hermes Portal Agent module.
 *
 * Buckets:
 *   1 public_procurement   — public procurement / tender pages
 *   2 award_notices        — public award notices / contract award pages
 *   3 supplier_registration— public supplier registration / requirement pages
 *   4 project_entity       — public project / entity pages
 *   5 public_docs          — public PDFs / manuals / supplier guides
 *   6 supplier_directory   — public supplier directories / prequalification pages
 *   7 stress               — generic stress pages (secondary robustness only)
 *
 * Candidate page URLs below are BEST-GUESS public pages; confirm/replace with the
 * real public URLs (they must not require login). `npm run gulf:probe` checks
 * reachability without a proxy first.
 */
export type GulfBucket =
  | "public_procurement"
  | "award_notices"
  | "supplier_registration"
  | "project_entity"
  | "public_docs"
  | "supplier_directory"
  | "stress";

export interface GulfTarget {
  key: string;
  domain: string;
  country: string; // ISO2
  bucket: GulfBucket;
  pages: string[]; // ≤5 public pages, no login
  notes?: string;
}

export const GULF_TARGETS: Record<string, GulfTarget> = {
  bahrain_tenderboard: {
    key: "bahrain_tenderboard",
    domain: "tenderboard.gov.bh",
    country: "BH",
    bucket: "public_procurement",
    pages: [
      // real public paths (confirmed 200, no bot-challenge). etendering.* subdomain is
      // the login portal — OUT OF SCOPE (future Portal Agent).
      "https://www.tenderboard.gov.bh/",
      "https://www.tenderboard.gov.bh/Tenders/PublicTenders/",
      "https://www.tenderboard.gov.bh/Tenders/AwardedTenders/",
      "https://www.tenderboard.gov.bh/Tenders/OpenedBids/",
      "https://www.tenderboard.gov.bh/Tenders/TobeOpened/",
    ],
    notes: "Bahrain Tender Board — public tenders (PublicTenders) + awards (AwardedTenders). No login. Homepage is Vue; list rows may be JS-rendered.",
  },
  saudi_etimad: {
    key: "saudi_etimad",
    domain: "tenders.etimad.sa",
    country: "SA",
    bucket: "public_procurement",
    pages: [
      // one domain (tenders.etimad.sa), public "for visitor" pages — all confirmed 200, no login
      "https://tenders.etimad.sa/",
      "https://tenders.etimad.sa/Tender/AllTendersForVisitor",
      "https://tenders.etimad.sa/Tender/AllAwardedTendersForVisitor",
      "https://tenders.etimad.sa/Tender/AllSupplierTendersForVisitor",
      "https://tenders.etimad.sa/Tender/IndexForVisitor",
    ],
    notes: "Saudi Etimad — public visitor tender/award lists (procurement + award notices). No login.",
  },
  qatar_monaqasat: {
    key: "qatar_monaqasat",
    domain: "monaqasat.gov.qa",
    country: "QA",
    bucket: "public_procurement",
    pages: ["https://www.monaqasat.gov.qa/", "https://www.monaqasat.gov.qa/tenders"],
    notes: "Qatar Monaqasat — confirm public tender list URL.",
  },
  ashghal_qatar: {
    key: "ashghal_qatar",
    domain: "ashghal.gov.qa",
    country: "QA",
    bucket: "project_entity",
    pages: [
      "https://www.ashghal.gov.qa/en/",
      "https://www.ashghal.gov.qa/en/Tenders/Pages/default.aspx",
      "https://www.ashghal.gov.qa/en/Projects/Pages/default.aspx",
    ],
    notes: "Ashghal (Qatar Public Works) — public tenders/projects.",
  },
  uae_mof: {
    key: "uae_mof",
    domain: "mof.gov.ae",
    country: "AE",
    bucket: "supplier_registration",
    pages: [
      "https://mof.gov.ae/en/",
      "https://mof.gov.ae/federal-supplier-register/",
      "https://mof.gov.ae/digital-procurement/",
    ],
    notes: "UAE MoF — Federal Supplier Register / Digital Procurement info pages (public).",
  },
};

export function gulfTarget(key: string): GulfTarget | undefined {
  return GULF_TARGETS[key];
}
