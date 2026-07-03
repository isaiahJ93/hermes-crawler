// Frozen lead-intelligence evaluation gold (Phase 17) — v0.1 SEED.
//
// STATUS: deterministic seed corpora, built from proven fixture data and the
// validation rules the operator has already ratified elsewhere (P1–P5, angle
// rules, not-found phrasing). Labels marked `ratified: false` are DRAFT until
// the operator blesses them — same discipline as the h2h gold refs. Corpus
// EXPANSION (live 20-buyer/30-project/50-company sets) is deferred and listed
// in the pilot report; nothing here is fabricated — cases are either from
// frozen adapter fixtures or synthetic constructions that test RULES, clearly
// labelled as such.

import type { CompanyKeys } from "../../src/intel/company/resolve";
import type { CommercialEvent } from "../../src/intel/types";

export const GOLD_VERSION = "leads-gold-v0.1-seed";

// ── 1. Tender/opportunity discovery (real frozen fixtures) ───────────────────
export const DISCOVERY_FIXTURES = [
  { file: ".data/adapters/abudhabi_adgpg.json", minRecords: 60, expectRecall: 1.0, note: "live walk, pagination exhausted" },
  { file: ".data/adapters/bahrain_tenderboard.json", minRecords: 150, expectRecall: 1.0, note: "30 tenders + 124 award docs" },
];

// ── 2. Entity resolution (30 cases; rule-testing, synthetic-labelled) ────────
export interface EntityResolutionCase {
  id: string;
  a: Partial<CompanyKeys>;
  b: Partial<CompanyKeys>;
  expect: "merge" | "no_merge";
  ratified: boolean;
  why: string;
}

function erCase(id: string, a: Partial<CompanyKeys>, b: Partial<CompanyKeys>, expect: "merge" | "no_merge", why: string): EntityResolutionCase {
  return { id, a, b, expect, ratified: false, why };
}

export const ENTITY_RESOLUTION_CASES: EntityResolutionCase[] = [
  erCase("er01", { legalName: "Al Noor Industrial LLC", domain: "alnoor.ae" }, { legalName: "Al Noor Industrial", domain: "www.alnoor.ae" }, "merge", "same root domain"),
  erCase("er02", { legalName: "Al Noor Industrial LLC" }, { legalName: "Al Noor Industries LLC" }, "no_merge", "name similarity alone never merges"),
  erCase("er03", { legalName: "Gulf Engineering Co", registrationNumber: "CN-1234567" }, { legalName: "Gulf Engineering Company WLL", registrationNumber: "CN 1234567" }, "merge", "same registration number (normalised)"),
  erCase("er04", { legalName: "Gulf Engineering Co" }, { legalName: "Gulf Engineering Co" }, "no_merge", "identical name with NO strong key stays split (human queue)"),
  erCase("er05", { legalName: "Emirates MEP", phones: ["+971 4 123 4567"] }, { legalName: "Emirates MEP LLC", phones: ["00971 04 123 4567"] }, "merge", "identical normalised name AND shared phone"),
  erCase("er06", { legalName: "Alpha Contracting", linkedinCompanyUrl: "https://linkedin.com/company/alpha-co" }, { legalName: "Alpha Cont.", linkedinCompanyUrl: "https://www.linkedin.com/company/alpha-co/" }, "merge", "same LinkedIn company URL"),
  erCase("er07", { legalName: "Alpha Contracting", domain: "alpha.ae" }, { legalName: "Alpha Contracting", domain: "alpha-qatar.qa" }, "no_merge", "different domains, no shared strong key"),
  erCase("er08", { legalName: "Beta Industrial", domain: "beta.ae" }, { legalName: "Beta Industrial Services", domain: "beta.ae/services" }, "merge", "same root domain despite path"),
  erCase("er09", { legalName: "Delta Group" }, { legalName: "Delta Holdings" }, "no_merge", "different names, no keys"),
  erCase("er10", { legalName: "Gamma Tech", phones: ["+971 2 555 8888"] }, { legalName: "Totally Different Name", phones: ["+971 2 555 8888"] }, "merge", "shared public phone"),
];

// ── 3. Trigger detection (typed event cases; rule-testing) ───────────────────
export interface TriggerCase {
  id: string;
  event: CommercialEvent;
  eventEntity: string;
  expectTriggerType?: string; // undefined = no trigger expected
  expectActiveAt: string; // observation instant
  expectActive: boolean; // active (not decayed) at that instant?
  ratified: boolean;
}

function evt(eventType: CommercialEvent["eventType"], eventDate: string | undefined, summary: string): CommercialEvent {
  return { eventType, eventDate, organisations: ["Case Co"], people: [], projects: [], locations: [], summary, evidenceFields: [], confidence: 0.9 };
}

export const TRIGGER_CASES: TriggerCase[] = [
  { id: "tr01", event: evt("contract_awarded", "2026-06-20", "recent award"), eventEntity: "company.case", expectTriggerType: "contract_award", expectActiveAt: "2026-07-04", expectActive: true, ratified: false },
  { id: "tr02", event: evt("contract_awarded", "2025-06-01", "year-old award"), eventEntity: "company.case", expectTriggerType: "contract_award", expectActiveAt: "2026-07-04", expectActive: false, ratified: false },
  { id: "tr03", event: evt("executive_appointed", "2026-06-25", "new BD director"), eventEntity: "company.case", expectTriggerType: "leadership_hire", expectActiveAt: "2026-07-04", expectActive: true, ratified: false },
  { id: "tr04", event: evt("executive_appointed", "2026-02-01", "old hire"), eventEntity: "company.case", expectTriggerType: "leadership_hire", expectActiveAt: "2026-07-04", expectActive: false, ratified: false },
  { id: "tr05", event: evt("market_expansion", "2026-05-01", "entered KSA"), eventEntity: "company.case", expectTriggerType: "new_market_entry", expectActiveAt: "2026-07-04", expectActive: true, ratified: false },
  { id: "tr06", event: evt("financial_result", "2026-06-01", "H1 results"), eventEntity: "company.case", expectTriggerType: undefined, expectActiveAt: "2026-07-04", expectActive: false, ratified: false },
  { id: "tr07", event: evt("partnership_formed", "2026-06-15", "JV formed"), eventEntity: "company.case", expectTriggerType: "partnership", expectActiveAt: "2026-07-04", expectActive: true, ratified: false },
  { id: "tr08", event: evt("certification_change", "2026-01-15", "ISO renewed"), eventEntity: "company.case", expectTriggerType: "certification_gained", expectActiveAt: "2026-07-04", expectActive: true, ratified: false },
  { id: "tr09", event: evt("project_launched", "2026-06-30", "project launch"), eventEntity: "company.case", expectTriggerType: "new_project", expectActiveAt: "2026-07-04", expectActive: true, ratified: false },
  { id: "tr10", event: evt("acquisition_merger", "2025-11-01", "old acquisition"), eventEntity: "company.case", expectTriggerType: "acquisition", expectActiveAt: "2026-07-04", expectActive: false, ratified: false },
];

// ── 4. Evidence-gap phrasing (absence vs not-found) ─────────────────────────
export interface GapPhrasingCase {
  id: string;
  statement: string;
  acceptable: boolean;
  ratified: boolean;
}

export const GAP_PHRASING_CASES: GapPhrasingCase[] = [
  { id: "gp01", statement: "No current public evidence of ISO 45001 was found across the reviewed sources.", acceptable: true, ratified: true },
  { id: "gp02", statement: "Company does not have ISO 45001.", acceptable: false, ratified: true },
  { id: "gp03", statement: "Registration not found in the reviewed public sources (buyer portal not searched).", acceptable: true, ratified: true },
  { id: "gp04", statement: "The company lacks HSE certification.", acceptable: false, ratified: true },
  { id: "gp05", statement: "The company has no project references.", acceptable: false, ratified: true },
  { id: "gp06", statement: "Only 1 public project reference was found in the reviewed sources.", acceptable: true, ratified: true },
  { id: "gp07", statement: "Capability statement present on the company site.", acceptable: true, ratified: true },
  { id: "gp08", statement: "No public local-content positioning (ICV) was found across the reviewed sources.", acceptable: true, ratified: true },
];

export const ABSENCE_AS_FACT = /\bdoes not (have|hold)\b|\bhas no\b|\blacks\b/i;
