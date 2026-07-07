// Australian procurement vocabulary overlay (Phase C1 — see
// docs/AUSTRALIAN_PROCUREMENT_SEMANTICS_AUDIT.md). Selected by jurisdiction:
// Australian missions scan the shared transferable ENGLISH classes PLUS these
// AU terms; Gulf missions never see them (the shared vocabulary is untouched).
// Ranks fetch order only — never alters relationship acceptance.

import { NEGATIVE_TERMS, POSITIVE_TERMS, type VocabMatch, type VocabTerm } from "../ranking/vocabulary";

export const AU_VOCAB_VERSION = "au-commercial-vocab-v1.0";

export const AU_POSITIVE_TERMS: VocabTerm[] = [
  { pattern: /\bapproach(?:es)? to market\b|\bATM\b/, class: "atm_notice", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["approach to market published", "ATM ID"], knownAmbiguity: "ATM matched case-sensitively as a word (cash machines are lowercase contexts)" },
  { pattern: /\brequest for tender\b|\bRFT\b/, class: "tender_issuance", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["request for tender released"] },
  { pattern: /\brequest for (?:quote|quotation)\b|\bRFQ\b/, class: "tender_issuance", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["request for quote"] },
  { pattern: /\brequest for proposal\b|\bRFP\b/, class: "tender_issuance", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["request for proposal"] },
  { pattern: /\bexpression(?:s)? of interest\b|\bEOI\b/, class: "eoi_notice", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["expressions of interest invited"] },
  { pattern: /\bopen tender\b/i, class: "tender_issuance", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["open tender"] },
  { pattern: /\blimited tender\b/i, class: "limited_tender", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["limited tender procurement method"] },
  { pattern: /\bstanding offer\b/i, class: "standing_offer", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["standing offer arrangement"], knownAmbiguity: "standing-offer membership is NOT an award" },
  { pattern: /\bpanel (?:arrangement|refresh|establishment|member(?:ship)?)\b|\badded to (?:the )?panel\b/i, class: "panel_activity", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["panel refresh open"], knownAmbiguity: "panel membership is NOT a contract win" },
  { pattern: /\bhead agreement\b/i, class: "framework_award", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["head agreement executed"] },
  { pattern: /\bpreferred tenderer\b|\bpreferred (?:proponent|respondent)\b/i, class: "preferred_tenderer", weightProposal: 9, polarity: "positive", sourceScope: "any", language: "en", examples: ["named preferred tenderer"], knownAmbiguity: "preferred ≠ executed contract" },
  { pattern: /\bsuccessful tenderer\b/i, class: "tender_result", weightProposal: 9, polarity: "positive", sourceScope: "any", language: "en", examples: ["successful tenderer announced"] },
  { pattern: /\bunsuccessful tenderer\b/i, class: "tender_result", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["unsuccessful tenderers notified"] },
  { pattern: /\bcontract notice\b|\bCN\d{5,}\b/, class: "contract_notice", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["contract notice CN4056601"], knownAmbiguity: "a CN records an award — not necessarily a current opportunity" },
  { pattern: /\bcontract variation\b|\bvariation to contract\b/i, class: "contract_variation", weightProposal: 4, polarity: "positive", sourceScope: "any", language: "en", examples: ["contract variation published"], knownAmbiguity: "a variation is NOT a fresh award" },
  { pattern: /\bprequalified contractor\b|\bprequalification scheme\b/i, class: "prequalification", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["prequalified contractor list"] },
  { pattern: /\bregistered supplier\b|\bsupplier register\b/i, class: "registration_opening", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["supplier register open"] },
  { pattern: /\bscheme (?:membership|registration)\b/i, class: "scheme_membership", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["scheme membership granted"], knownAmbiguity: "scheme eligibility ≠ buyer registration" },
  { pattern: /\b(?:head|principal|managing) contractor\b/i, class: "contractor_role", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["appointed managing contractor"] },
  { pattern: /\bwork package\b/i, class: "package_award", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["work packages released"] },
  { pattern: /\bearly contractor involvement\b|\bECI\b/, class: "eci", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["ECI phase"] },
  { pattern: /\balliance (?:contract|partner|agreement)\b/i, class: "alliance", weightProposal: 7, polarity: "positive", sourceScope: "any", language: "en", examples: ["alliance contract signed"] },
  { pattern: /\bdesign and construct\b|\bD&C\b|\bdesign & construct\b/i, class: "delivery_model", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["design and construct contract"] },
  { pattern: /\bconstruct[- ]only\b/i, class: "delivery_model", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["construct only delivery"] },
  { pattern: /\bpublic[- ]private partnership\b|\bPPP\b/, class: "delivery_model", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["PPP project"] },
  { pattern: /\bmarket sounding\b/i, class: "market_sounding", weightProposal: 6, polarity: "positive", sourceScope: "any", language: "en", examples: ["market sounding underway"] },
  { pattern: /\bforward procurement plan\b|\bannual procurement plan\b/i, class: "procurement_plan", weightProposal: 8, polarity: "positive", sourceScope: "any", language: "en", examples: ["annual procurement plan"] },
  { pattern: /\baward value of\b.*\bAUD\b|\bAUD?\$\s?[\d,]+/i, class: "award_value", weightProposal: 5, polarity: "positive", sourceScope: "any", language: "en", examples: ["award value of AUD 2.5m", "A$2,500,000"] },
];

// AU-specific negative/low-value classes on top of the shared set.
export const AU_NEGATIVE_TERMS: VocabTerm[] = [
  { pattern: /\breconciliation action plan\b|\bRAP\b/, class: "corporate_policy_page", weightProposal: -4, polarity: "negative", sourceScope: "any", language: "en", examples: ["our reconciliation action plan"], knownAmbiguity: "policy pages are context, not commercial events; NEVER an Indigenous-status inference" },
  { pattern: /\backnowledg(?:es|ement) of country\b/i, class: "corporate_policy_page", weightProposal: -5, polarity: "negative", sourceScope: "any", language: "en", examples: ["acknowledgement of country"] },
  { pattern: /\bmodern slavery statement\b(?!.*\b(?:tender|contract|award)\b)/i, class: "compliance_page", weightProposal: -3, polarity: "negative", sourceScope: "any", language: "en", examples: ["our modern slavery statement"], knownAmbiguity: "compliance EVIDENCE for gap analysis, weak ranking signal" },
];

/** Scan text with the shared ENGLISH classes + the Australian overlay. Arabic
 *  Gulf terms are excluded — they are dead weight for AU sources. */
export function scanAuVocabulary(text: string, sourceId?: string): { matches: VocabMatch[]; positiveScore: number; negativeScore: number } {
  const matches: VocabMatch[] = [];
  let positiveScore = 0;
  let negativeScore = 0;
  const terms = [
    ...POSITIVE_TERMS.filter((t) => t.language === "en"),
    ...NEGATIVE_TERMS.filter((t) => t.language === "en"),
    ...AU_POSITIVE_TERMS,
    ...AU_NEGATIVE_TERMS,
  ];
  for (const t of terms) {
    if (t.sourceScope !== "any" && t.sourceScope !== sourceId) continue;
    if (t.pattern.test(text)) {
      matches.push({ class: t.class, polarity: t.polarity, weight: t.weightProposal, term: t.pattern.source.slice(0, 30) });
      if (t.polarity === "positive") positiveScore += t.weightProposal; else negativeScore += t.weightProposal;
    }
  }
  return { matches, positiveScore, negativeScore };
}
