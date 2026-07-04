// Phase-7 Move 1 — commercial relevance feature model.
//
// The deterministic feature record used to rank article/document candidates
// BEFORE fetch. No feature manufactures a fact; negative signals are explicit;
// raw source metadata is preserved separately from normalized features. Every
// ranked candidate can be explained from these features.

import { lexicalSignals, scanVocabulary } from "./vocabulary";

export type CandidateType = "article" | "document" | "index_record" | "linked_attachment";

export interface CommercialRelevanceFeatures {
  candidateId: string;
  candidateType: CandidateType;
  sourceId: string;
  sourceAuthority: string;
  sourceType: string;
  sourceHistoricalYield?: number;
  url: string;
  title?: string;
  teaser?: string;
  category?: string;
  anchorText?: string;
  fileName?: string;
  mimeType?: string;
  publishedAt?: string;
  lexicalSignals: {
    awardTerms: string[]; appointmentTerms: string[]; procurementTerms: string[];
    bidderTerms: string[]; prequalificationTerms: string[]; projectTerms: string[];
    contractorTerms: string[]; consultantTerms: string[]; epcTerms: string[];
    supplierTerms: string[]; tenderTerms: string[]; packageTerms: string[]; negativeTerms: string[];
  };
  entitySignals: {
    knownBuyerIds: string[]; knownProjectIds: string[]; knownCompanyIds: string[];
    knownEpcIds: string[]; knownConsultantIds: string[]; knownOpportunityIds: string[];
  };
  structureSignals: {
    likelyPdf: boolean; likelySpreadsheet: boolean; likelyAwardNotice: boolean;
    likelyBidResult: boolean; likelyProcurementPlan: boolean; likelyPressRelease: boolean;
    likelyCorporatePage: boolean; likelyAboutPage: boolean; likelyCareersPage: boolean;
  };
  temporalSignals: { ageDays?: number; withinMissionWindow: boolean; dateConfidence: number };
  priorSignals: { duplicateKnown: boolean; fetchedPreviously: boolean; priorBodyRelevant?: boolean; priorEdgeYield?: number };
}

export interface CandidateInput {
  candidateId: string;
  candidateType: CandidateType;
  sourceId: string;
  sourceAuthority: string;
  sourceType: string;
  sourceHistoricalYield?: number;
  url: string;
  title?: string;
  teaser?: string;
  category?: string;
  anchorText?: string;
  fileName?: string;
  mimeType?: string;
  publishedAt?: string;
  now: string;
  missionWindowDays?: number;
  knownEntities?: { buyerIds?: string[]; projectIds?: string[]; companyIds?: string[]; epcIds?: string[]; consultantIds?: string[]; opportunityIds?: string[] };
  prior?: { duplicateKnown?: boolean; fetchedPreviously?: boolean; priorBodyRelevant?: boolean; priorEdgeYield?: number };
}

const AWARD_URL = /\/(?:award|tender|contract|procurement|bidder|prequalif)/i;
const ABOUT_URL = /\/(?:about|values|vision|mission|who-we-are|governance|csr|sustainability)/i;
const CAREERS_URL = /\/(?:careers?|jobs?|vacanc)/i;
const PRESS_URL = /\/(?:news|press|media|announcement)/i;

function containsAny(text: string, ids: string[]): string[] {
  const lower = text.toLowerCase();
  return ids.filter((id) => lower.includes(id.replace(/^.*\./, "").replace(/_/g, " ")));
}

/** Compute the deterministic feature record for a candidate. Text signals come
 *  ONLY from title/teaser/anchor/URL (pre-fetch) — never from an un-fetched
 *  body. */
export function computeFeatures(input: CandidateInput): CommercialRelevanceFeatures {
  const preFetchText = `${input.title ?? ""} ${input.teaser ?? ""} ${input.anchorText ?? ""} ${input.category ?? ""} ${input.fileName ?? ""} ${input.url}`;
  const lex = lexicalSignals(preFetchText) as CommercialRelevanceFeatures["lexicalSignals"];
  const fileName = (input.fileName ?? input.url).toLowerCase();
  const mime = input.mimeType ?? "";

  const structureSignals = {
    likelyPdf: /\.pdf(\?|$)/i.test(fileName) || /pdf/i.test(mime),
    likelySpreadsheet: /\.(xlsx?|csv)(\?|$)/i.test(fileName) || /spreadsheet|excel|csv/i.test(mime),
    likelyAwardNotice: /award|result/i.test(preFetchText) && (/\.pdf/i.test(fileName) || /notice/i.test(preFetchText)),
    likelyBidResult: /bidder|bid result|tender result/i.test(preFetchText),
    likelyProcurementPlan: /procurement plan|forward (?:tender )?programme/i.test(preFetchText),
    likelyPressRelease: PRESS_URL.test(input.url),
    likelyCorporatePage: /governance|corporate|leadership|board/i.test(preFetchText),
    likelyAboutPage: ABOUT_URL.test(input.url) || /\b(?:about|values|vision|mission)\b/i.test(input.title ?? ""),
    likelyCareersPage: CAREERS_URL.test(input.url) || /careers?|hiring/i.test(input.title ?? ""),
  };
  void AWARD_URL;

  const ageDays = input.publishedAt && !Number.isNaN(Date.parse(input.publishedAt)) ? Math.round((Date.parse(input.now) - Date.parse(input.publishedAt)) / 86400000) : undefined;
  const withinWindow = ageDays === undefined ? true : ageDays <= (input.missionWindowDays ?? 730);

  const ke = input.knownEntities ?? {};
  return {
    candidateId: input.candidateId, candidateType: input.candidateType,
    sourceId: input.sourceId, sourceAuthority: input.sourceAuthority, sourceType: input.sourceType,
    sourceHistoricalYield: input.sourceHistoricalYield,
    url: input.url, title: input.title, teaser: input.teaser, category: input.category,
    anchorText: input.anchorText, fileName: input.fileName, mimeType: input.mimeType, publishedAt: input.publishedAt,
    lexicalSignals: lex,
    entitySignals: {
      knownBuyerIds: containsAny(preFetchText, ke.buyerIds ?? []),
      knownProjectIds: containsAny(preFetchText, ke.projectIds ?? []),
      knownCompanyIds: containsAny(preFetchText, ke.companyIds ?? []),
      knownEpcIds: containsAny(preFetchText, ke.epcIds ?? []),
      knownConsultantIds: containsAny(preFetchText, ke.consultantIds ?? []),
      knownOpportunityIds: containsAny(preFetchText, ke.opportunityIds ?? []),
    },
    structureSignals,
    temporalSignals: { ageDays, withinMissionWindow: withinWindow, dateConfidence: input.publishedAt ? 0.9 : 0.3 },
    priorSignals: {
      duplicateKnown: input.prior?.duplicateKnown ?? false,
      fetchedPreviously: input.prior?.fetchedPreviously ?? false,
      priorBodyRelevant: input.prior?.priorBodyRelevant,
      priorEdgeYield: input.prior?.priorEdgeYield,
    },
  };
}

/** Convenience: the raw positive/negative vocab scores for a candidate's pre-
 *  fetch text (used by the ranker + for explanation). */
export function preFetchVocabScore(features: CommercialRelevanceFeatures): { positive: number; negative: number } {
  const text = `${features.title ?? ""} ${features.teaser ?? ""} ${features.anchorText ?? ""} ${features.category ?? ""} ${features.fileName ?? ""} ${features.url}`;
  const { positiveScore, negativeScore } = scanVocabulary(text, features.sourceId);
  return { positive: positiveScore, negative: negativeScore };
}
