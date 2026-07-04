// Phase-7 Move 2 — commercial relationship vocabulary (versioned).
//
// High-yield POSITIVE signal classes (award/appointment/tender/procurement) and
// NEGATIVE/weak classes (partnership/investment/CSR/careers). Generic terms
// ("partnership", "investment", "growth", "innovation") NEVER receive award-
// level weight. Every term carries class + weight + polarity + scope + language
// + examples + ambiguity + version. This ranks fetch order only — it never
// alters relationship acceptance.

export const VOCAB_VERSION = "commercial-vocab-v1.0";

export type TermPolarity = "positive" | "negative";

export interface VocabTerm {
  pattern: RegExp;
  class: string;
  weightProposal: number; // positive raises rank; negative penalises
  polarity: TermPolarity;
  sourceScope: "any" | string;
  language: "en" | "ar";
  examples: string[];
  knownAmbiguity?: string;
}

// ── Positive classes (award / appointment / procurement) ────────────────────
export const POSITIVE_TERMS: VocabTerm[] = [
  { pattern: /\b(?:main )?contract (?:was |has been )?awarded\b|\bawarded (?:the )?(?:main )?contract\b/i, class: "contract_award", weightProposal: 10, polarity: "positive", sourceScope: "any", language: "en", examples: ["the main contract was awarded to"] },
  { pattern: /\bEPC (?:contract )?(?:was |has been )?award(?:ed)?\b|\bnamed (?:as )?EPC contractor\b|\bEPC contract (?:was |has been )?awarded\b/i, class: "epc_award", weightProposal: 10, polarity: "positive", sourceScope: "any", language: "en", examples: ["named as EPC contractor", "EPC contract was awarded"] },
  { pattern: /\bconstruction contract\b/i, class: "construction_contract", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["construction contract signed"] },
  { pattern: /\bappointed (?:as )?(?:design )?consultant\b|\bconsultancy award(?:ed)?\b|\b(?:design )?consultant (?:was |has been )?appointed\b/i, class: "consultant_appointment", weightProposal: 9, polarity: "positive", sourceScope: "any", language: "en", examples: ["appointed as design consultant", "design consultant was appointed"] },
  { pattern: /\bappointed (?:as )?project manager\b/i, class: "pm_appointment", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["appointed project manager"] },
  { pattern: /\bpreferred bidder\b/i, class: "preferred_bidder", weightProposal: 9, polarity: "positive", sourceScope: "any", language: "en", examples: ["named preferred bidder"] },
  { pattern: /\bshortlisted (?:bidder|for)\b/i, class: "shortlisted_bidder", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["shortlisted for the tender"] },
  { pattern: /\bprequalif(?:ied|ication)\b/i, class: "prequalification", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["prequalification results"] },
  { pattern: /\bbid result|tender result|award (?:notice|result)\b/i, class: "tender_result", weightProposal: 9, polarity: "positive", sourceScope: "any", language: "en", examples: ["tender result published"] },
  { pattern: /\bframework (?:agreement |)award(?:ed)?\b/i, class: "framework_award", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["framework award"] },
  { pattern: /\bsupplier (?:appointment|selected|award)\b/i, class: "supplier_appointment", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["supplier appointment"] },
  { pattern: /\bsubcontract (?:award|to)\b/i, class: "subcontract_award", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["subcontract award"] },
  { pattern: /\b(?:package|lot) award(?:ed)?\b|\bwon (?:lot|package)\b/i, class: "package_award", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["package awarded"] },
  { pattern: /\bconsortium (?:award|selected)\b/i, class: "consortium_award", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["consortium selected"] },
  { pattern: /\bprocurement plan|forward tender programme\b/i, class: "procurement_plan", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["procurement plan 2026"] },
  { pattern: /\b(?:supplier )?registration (?:open|invited|now)\b/i, class: "registration_opening", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["supplier registration open"] },
  { pattern: /\bissued (?:a )?tender|floated (?:a )?tender|launched (?:a )?tender\b/i, class: "tender_issuance", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["issued a tender"] },
  { pattern: /\bamendment|corrigendum|addendum\b/i, class: "amendment", weightProposal: 4, polarity: "positive", sourceScope: "any", language: "en", examples: ["tender amendment"] },
  { pattern: /\bfinancial close\b/i, class: "financial_close", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["reached financial close"], knownAmbiguity: "financing ≠ contractor appointment" },
  { pattern: /\baward value|contract value of\b/i, class: "award_value", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["award value of AED"] },
  // Arabic high-signal terms.
  { pattern: /ترسية|إرساء (?:المناقصة|العقد)/, class: "contract_award", weightProposal: 9, polarity: "positive", sourceScope: "any", language: "ar", examples: ["ترسية المناقصة"] },
  { pattern: /مناقصة|عطاء/, class: "tender_issuance", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "ar", examples: ["طرح مناقصة"] },
];

// ── Negative / weak classes (generic corporate, no contract scope) ──────────
export const NEGATIVE_TERMS: VocabTerm[] = [
  { pattern: /\b(?:strategic )?partnership\b(?!.*\bcontract\b)/i, class: "generic_partnership", weightProposal: -6, polarity: "negative", sourceScope: "any", language: "en", examples: ["strategic partnership to explore"], knownAmbiguity: "partnership WITH explicit contract scope may be relevant" },
  { pattern: /\binvest(?:s|ment|ed|ing)?\b(?!.*\b(?:award|contract)\b)/i, class: "investment_announcement", weightProposal: -6, polarity: "negative", sourceScope: "any", language: "en", examples: ["invests in", "investment announcement"] },
  { pattern: /\bMOU\b|memorandum of understanding\b/i, class: "mou", weightProposal: -7, polarity: "negative", sourceScope: "any", language: "en", examples: ["signed an MOU"] },
  { pattern: /\bCSR\b|corporate social responsibility\b/i, class: "csr", weightProposal: -8, polarity: "negative", sourceScope: "any", language: "en", examples: ["CSR initiative"] },
  { pattern: /\bESG|sustainability report|net[- ]?zero\b/i, class: "esg", weightProposal: -7, polarity: "negative", sourceScope: "any", language: "en", examples: ["sustainability report"] },
  { pattern: /\bcareers?|vacanc(?:y|ies)|we'?re hiring\b/i, class: "careers", weightProposal: -9, polarity: "negative", sourceScope: "any", language: "en", examples: ["careers page"] },
  { pattern: /\bbrand campaign|advertising campaign\b/i, class: "brand", weightProposal: -7, polarity: "negative", sourceScope: "any", language: "en", examples: ["brand campaign"] },
  { pattern: /\bsponsor(?:s|ship|ed|ing)?\b/i, class: "sponsorship", weightProposal: -6, polarity: "negative", sourceScope: "any", language: "en", examples: ["event sponsorship"] },
  { pattern: /\b(?:CEO|chairman|executive) interview\b|in conversation with\b/i, class: "executive_interview", weightProposal: -6, polarity: "negative", sourceScope: "any", language: "en", examples: ["CEO interview"] },
  { pattern: /\b(?:about|values|vision|mission|who we are)\b/i, class: "about_page", weightProposal: -8, polarity: "negative", sourceScope: "any", language: "en", examples: ["about us", "our values"] },
  { pattern: /\bcorporate governance|board of directors\b/i, class: "governance", weightProposal: -6, polarity: "negative", sourceScope: "any", language: "en", examples: ["corporate governance"] },
  { pattern: /\bmarket (?:outlook|commentary)|economic outlook\b/i, class: "market_commentary", weightProposal: -5, polarity: "negative", sourceScope: "any", language: "en", examples: ["market outlook"] },
  { pattern: /\bworking (?:with|together|on)\b(?!.*\b(?:award|contract|appointed)\b)/i, class: "unsupported_working_with", weightProposal: -5, polarity: "negative", sourceScope: "any", language: "en", examples: ["working with partners"] },
];

export interface VocabMatch { class: string; polarity: TermPolarity; weight: number; term: string; }

/** Scan text for vocabulary matches (both positive and negative). */
export function scanVocabulary(text: string, sourceId?: string): { matches: VocabMatch[]; positiveScore: number; negativeScore: number } {
  const matches: VocabMatch[] = [];
  let positiveScore = 0;
  let negativeScore = 0;
  for (const t of [...POSITIVE_TERMS, ...NEGATIVE_TERMS]) {
    if (t.sourceScope !== "any" && t.sourceScope !== sourceId) continue;
    if (t.pattern.test(text)) {
      matches.push({ class: t.class, polarity: t.polarity, weight: t.weightProposal, term: t.pattern.source.slice(0, 30) });
      if (t.polarity === "positive") positiveScore += t.weightProposal; else negativeScore += t.weightProposal;
    }
  }
  return { matches, positiveScore, negativeScore };
}

/** Bucket the vocab matches into the lexical-signal shape used by the feature
 *  model (Move 1). */
export function lexicalSignals(text: string): Record<string, string[]> {
  const signals: Record<string, string[]> = {
    awardTerms: [], appointmentTerms: [], procurementTerms: [], bidderTerms: [],
    prequalificationTerms: [], projectTerms: [], contractorTerms: [], consultantTerms: [],
    epcTerms: [], supplierTerms: [], tenderTerms: [], packageTerms: [], negativeTerms: [],
  };
  const map: Record<string, string> = {
    contract_award: "awardTerms", epc_award: "epcTerms", construction_contract: "contractorTerms",
    consultant_appointment: "consultantTerms", pm_appointment: "appointmentTerms",
    preferred_bidder: "bidderTerms", shortlisted_bidder: "bidderTerms", prequalification: "prequalificationTerms",
    tender_result: "tenderTerms", framework_award: "awardTerms", supplier_appointment: "supplierTerms",
    subcontract_award: "contractorTerms", package_award: "packageTerms", consortium_award: "awardTerms",
    procurement_plan: "procurementTerms", registration_opening: "procurementTerms", tender_issuance: "tenderTerms",
    amendment: "procurementTerms", financial_close: "projectTerms", award_value: "awardTerms",
  };
  for (const m of scanVocabulary(text).matches) {
    if (m.polarity === "negative") signals.negativeTerms!.push(m.class);
    else (signals[map[m.class] ?? "projectTerms"] ??= []).push(m.class);
  }
  return signals;
}
