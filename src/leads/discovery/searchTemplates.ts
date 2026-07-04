// Phase-3 Move 6 — systematic search query templates + follow-through.
//
// Search stays DISCOVERY-ONLY (D2). A snippet is never final evidence: every
// material result must be followed to the underlying official/authoritative
// source through the crawler, and THAT retrieval is the evidence. Live search
// stays disabled until a sanctioned client is configured (see
// docs/SEARCH_DISCOVERY_ACTIVATION.md); templates + follow-through are
// fixture-testable today.

import type { SearchPointer, SearchProvider, SearchResult } from "./search";

export type QueryPurpose =
  | "company_domain"
  | "capability_pdf"
  | "official_register"
  | "project_relationship"
  | "public_award"
  | "buyer_category_document"
  | "official_press_release"
  | "public_contact_page"
  | "procurement_plan" // Phase-4 Move 2
  | "prequalification"
  | "project_name_relationship";

export interface QueryTemplateInput {
  purpose: QueryPurpose;
  geography?: string; // country name / "UAE"
  capability?: string; // human capability label
  buyer?: string;
  project?: string;
  sector?: string;
  companyName?: string;
  sourceDomain?: string; // restrict to a domain
  documentType?: string; // "pdf" etc
  language?: "en" | "ar";
}

const AR_HINTS: Partial<Record<QueryPurpose, string>> = {
  official_register: "سجل الموردين",
  public_award: "ترسية",
  official_press_release: "بيان صحفي",
};

/** Build a discovery query string for a purpose. Deterministic; no live call. */
export function buildQuery(input: QueryTemplateInput): string {
  const parts: string[] = [];
  const q = (s?: string) => (s ? s.trim() : "");
  switch (input.purpose) {
    case "company_domain":
      parts.push(q(input.companyName), q(input.geography), "official website");
      break;
    case "capability_pdf":
      parts.push(q(input.companyName) || q(input.capability), q(input.capability), "capability statement");
      break;
    case "official_register":
      parts.push(q(input.buyer) || q(input.geography), "approved supplier register OR vendor registration", q(input.sector));
      break;
    case "project_relationship":
      parts.push(q(input.project), "main contractor OR EPC OR consultant awarded", q(input.geography));
      break;
    case "public_award":
      parts.push(q(input.buyer), "contract award", q(input.sector), q(input.geography));
      break;
    case "buyer_category_document":
      parts.push(q(input.buyer), "procurement categories OR work groups OR CPV", "filetype:pdf");
      break;
    case "official_press_release":
      parts.push(q(input.buyer) || q(input.project), "press release", q(input.capability));
      break;
    case "public_contact_page":
      parts.push(q(input.companyName), "contact us", q(input.geography));
      break;
    case "procurement_plan":
      parts.push(q(input.buyer) || q(input.geography), "procurement plan OR forward tender programme", "filetype:pdf");
      break;
    case "prequalification":
      parts.push(q(input.buyer), "prequalification OR PQ OR expression of interest", q(input.sector));
      break;
    case "project_name_relationship":
      parts.push(q(input.project), q(input.capability), "contractor OR supplier OR subcontractor", q(input.geography));
      break;
  }
  if (input.sourceDomain) parts.push(`site:${input.sourceDomain}`);
  if (input.documentType === "pdf" && input.purpose !== "buyer_category_document") parts.push("filetype:pdf");
  if (input.language === "ar" && AR_HINTS[input.purpose]) parts.push(AR_HINTS[input.purpose]!);
  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

/** Generate a systematic query set for a discovery goal across the relevant
 *  purposes — the operator/planner runs these through a sanctioned client. */
export function queryTemplatesFor(goal: {
  companyName?: string; buyer?: string; project?: string; capability?: string;
  geography?: string; sector?: string; languages?: Array<"en" | "ar">;
}): Array<{ purpose: QueryPurpose; query: string; language: "en" | "ar" }> {
  const purposes: QueryPurpose[] = [];
  if (goal.companyName) purposes.push("company_domain", "capability_pdf", "public_contact_page");
  if (goal.buyer) purposes.push("official_register", "public_award", "buyer_category_document", "official_press_release");
  if (goal.project) purposes.push("project_relationship", "official_press_release");
  const langs = goal.languages ?? ["en"];
  const out: Array<{ purpose: QueryPurpose; query: string; language: "en" | "ar" }> = [];
  for (const purpose of [...new Set(purposes)]) {
    for (const language of langs) {
      out.push({ purpose, query: buildQuery({ ...goal, purpose, language }), language });
    }
  }
  return out;
}

export interface FollowThroughResult {
  pointer: SearchPointer;
  officialUrl: string; // the URL to retrieve
  retrieved: boolean; // did the crawler acquire it?
  becameEvidence: boolean; // only true after successful retrieval of an authoritative page
}

/** The discovery→evidence discipline: a pointer must be FOLLOWED to its source;
 *  the pointer/snippet itself never becomes evidence. `retrieve` acquires the
 *  official page; only a successful acquisition flips becameEvidence. */
export async function followThrough(
  result: SearchResult,
  retrieve: (url: string) => Promise<{ ok: boolean }>,
  isAuthoritative: (url: string) => boolean,
): Promise<FollowThroughResult[]> {
  const out: FollowThroughResult[] = [];
  for (const pointer of result.pointers) {
    const authoritative = isAuthoritative(pointer.url);
    const got = authoritative ? await retrieve(pointer.url) : { ok: false };
    out.push({
      pointer,
      officialUrl: pointer.url,
      retrieved: got.ok,
      becameEvidence: authoritative && got.ok, // never from the snippet alone
    });
  }
  return out;
}

/** Fixture provider re-export convenience (tests import from here). */
export type { SearchProvider, SearchPointer, SearchResult };

// ── Phase-4 Move 2 — search-discovered source admission ─────────────────────
//
// A source discovered via search enters the Source Registry ONLY after
// validation: it must resolve to an authoritative host and be followed through
// to real content. Snippets can never seed a registry entry.

export interface DiscoveredSourceCandidate {
  url: string;
  discoveredVia: "search";
  query: string;
  rank: number;
  discoveredAt: string;
}

export interface SourceAdmissionResult {
  admitted: boolean;
  reason: string;
  candidate: DiscoveredSourceCandidate;
}

/** Gate: admit a search-discovered URL as a registry source candidate only if
 *  it is authoritative AND was successfully retrieved (follow-through). */
export function admitDiscoveredSource(
  candidate: DiscoveredSourceCandidate,
  isAuthoritative: (url: string) => boolean,
  wasRetrieved: boolean,
): SourceAdmissionResult {
  if (!isAuthoritative(candidate.url)) {
    return { admitted: false, reason: "not an authoritative host — discovery pointer only", candidate };
  }
  if (!wasRetrieved) {
    return { admitted: false, reason: "not yet followed-through/retrieved — snippet cannot seed a source", candidate };
  }
  return { admitted: true, reason: "authoritative host retrieved via follow-through", candidate };
}

// ── Phase-5 Move 10 — search as a source-depth multiplier ───────────────────
//
// If a sanctioned client is configured, search fills MISSING article/document/
// relationship evidence. Discovery-only: the underlying official source is
// fetched before any finding is accepted; snippets never become evidence.
// Live search stays disabled until a client is configured.

export type DepthQueryPurpose =
  | "find_official_article" | "find_award_pdf" | "find_appointment_notice"
  | "find_buyer_category_document" | "find_procurement_plan" | "find_capability_statement"
  | "find_official_project_reference" | "find_public_bidder_results" | "resolve_near_miss_link";

export interface DepthQueryInput {
  purpose: DepthQueryPurpose;
  officialDomain?: string; // strongly preferred
  project?: string;
  company?: string;
  buyer?: string;
  epc?: string;
}

/** Build an official-domain-preferring depth query. */
export function buildDepthQuery(input: DepthQueryInput): string {
  const site = input.officialDomain ? `site:${input.officialDomain} ` : "";
  const q = (s?: string) => (s ? `"${s.trim()}" ` : "");
  switch (input.purpose) {
    case "find_official_article": return `${site}${q(input.project)}award`.trim();
    case "find_award_pdf": return `${site}${q(input.project)}filetype:pdf bidder`.trim();
    case "find_appointment_notice": return `${site}${q(input.project)}${q(input.epc)}appointed OR EPC`.trim();
    case "find_buyer_category_document": return `${site}category OR CPV filetype:pdf`.trim();
    case "find_procurement_plan": return `${site}filetype:xlsx procurement plan`.trim();
    case "find_capability_statement": return `${q(input.company)}capability statement filetype:pdf`.trim();
    case "find_official_project_reference": return `${site}${q(input.company)}${q(input.project)}`.trim();
    case "find_public_bidder_results": return `${site}${q(input.project)}bidder OR prequalification results`.trim();
    case "resolve_near_miss_link": return `${q(input.company)}${q(input.buyer)}official`.trim();
  }
}

// ── Phase-6 Move 11 — search-assisted body recovery ─────────────────────────
//
// When an official article/document BODY is missing (SPA newsroom URL not
// statically exposed, award PDF, appointment notice), sanctioned search helps
// FIND the official page — which is then fetched. Snippet-only evidence is
// prohibited; live search stays disabled until a client is configured.

export type BodyRecoveryCase =
  | "spa_article_not_static" | "missing_official_article" | "award_pdf"
  | "appointment_notice" | "archived_article" | "buyer_category_document"
  | "public_bidder_results" | "company_project_reference" | "near_miss_link";

export interface BodyRecoveryInput {
  case: BodyRecoveryCase;
  officialDomain?: string;
  project?: string;
  company?: string;
  buyer?: string;
}

export function buildBodyRecoveryQuery(input: BodyRecoveryInput): string {
  const site = input.officialDomain ? `site:${input.officialDomain} ` : "";
  const q = (s?: string) => (s ? `"${s.trim()}" ` : "");
  switch (input.case) {
    case "spa_article_not_static": return `${site}${q(input.project)}award OR appointment`.trim();
    case "missing_official_article": return `${site}${q(input.project)}${q(input.company)}`.trim();
    case "award_pdf": return `${site}${q(input.project)}filetype:pdf award`.trim();
    case "appointment_notice": return `${site}${q(input.project)}contractor OR consultant appointed`.trim();
    case "archived_article": return `${site}${q(input.project)}${q(input.company)}`.trim();
    case "buyer_category_document": return `${site}filetype:pdf category OR CPV`.trim();
    case "public_bidder_results": return `${site}${q(input.project)}bidder OR prequalification results`.trim();
    case "company_project_reference": return `${q(input.company)}${q(input.project)}official`.trim();
    case "near_miss_link": return `${q(input.company)}${q(input.buyer)}official`.trim();
  }
}

export interface BodyRecoveryResult {
  case: BodyRecoveryCase;
  query: string;
  officialUrlFound?: string;
  bodyFetched: boolean;
  becameEvidence: boolean; // ONLY true after the official body is fetched
}

/** A recovery is evidence ONLY if the official body was fetched — a snippet is
 *  never evidence. */
export function recordBodyRecovery(input: BodyRecoveryInput, officialUrlFound: string | undefined, bodyFetched: boolean, isAuthoritative: (u: string) => boolean): BodyRecoveryResult {
  const authoritative = officialUrlFound ? isAuthoritative(officialUrlFound) : false;
  return {
    case: input.case,
    query: buildBodyRecoveryQuery(input),
    officialUrlFound,
    bodyFetched,
    becameEvidence: authoritative && bodyFetched,
  };
}
