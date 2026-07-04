// Phase-8 Moves 6+7 — procurement document discovery v2 + live document ranking.
//
// Builds a first-class candidate universe of high-yield procurement documents and
// ranks them for fetch. Ranking NEVER infers winner/bidder/registration status
// and NEVER creates edges — it decides fetch order only. predictedClass is a
// hint, never asserted as fact before validation.

export type ProcurementDocClass =
  | "award_notice" | "bidder_list" | "tender_result" | "prequalification_result"
  | "shortlist" | "technical_evaluation" | "financial_evaluation" | "procurement_plan"
  | "framework_award" | "supplier_list" | "contractor_list" | "category_schedule"
  | "project_appointment" | "amendment" | "corrigendum" | "award_value_schedule";

export interface ProcurementDocumentCandidate {
  candidateId: string;
  sourceId: string;
  url: string;
  referringPage?: string;
  anchorText?: string;
  fileName?: string;
  mimeHint?: string;
  predictedClass: ProcurementDocClass[];
  buyerIds: string[];
  projectIds: string[];
  companyIds: string[];
  publishedAt?: string;
  metadataQuality: string;
  sourceAuthority: string;
  duplicateKnown: boolean;
  fetchedPreviously: boolean;
}

// Class prediction from filename + anchor text (a HINT, validated at fetch).
const CLASS_HINTS: Array<{ re: RegExp; cls: ProcurementDocClass; weight: number }> = [
  { re: /award|result of tender|ترسية/i, cls: "award_notice", weight: 10 },
  { re: /bidder|tenderer|bid opening/i, cls: "bidder_list", weight: 9 },
  { re: /tender result/i, cls: "tender_result", weight: 9 },
  { re: /prequalif|pq[- ]?result/i, cls: "prequalification_result", weight: 8 },
  { re: /shortlist/i, cls: "shortlist", weight: 7 },
  { re: /technical evaluation/i, cls: "technical_evaluation", weight: 6 },
  { re: /financial evaluation|price schedule/i, cls: "financial_evaluation", weight: 6 },
  { re: /procurement plan|forward programme/i, cls: "procurement_plan", weight: 8 },
  { re: /framework/i, cls: "framework_award", weight: 7 },
  { re: /supplier (?:list|register)/i, cls: "supplier_list", weight: 6 },
  { re: /contractor (?:list|register)/i, cls: "contractor_list", weight: 6 },
  { re: /category (?:schedule|list)|cpv/i, cls: "category_schedule", weight: 5 },
  { re: /appointment/i, cls: "project_appointment", weight: 7 },
  { re: /amendment|addendum/i, cls: "amendment", weight: 4 },
  { re: /corrigendum/i, cls: "corrigendum", weight: 4 },
  { re: /award value|contract value/i, cls: "award_value_schedule", weight: 5 },
];

export interface DocDiscoveryInput {
  candidateId: string;
  sourceId: string;
  url: string;
  referringPage?: string;
  anchorText?: string;
  publishedAt?: string;
  sourceAuthority: string;
  knownEntities?: { buyerIds?: string[]; projectIds?: string[]; companyIds?: string[] };
  prior?: { duplicateKnown?: boolean; fetchedPreviously?: boolean };
}

function containsAny(text: string, ids: string[]): string[] {
  const lower = text.toLowerCase();
  return ids.filter((id) => lower.includes(id.replace(/^.*\./, "").replace(/_/g, " ")));
}

/** Build a procurement-document candidate (predictedClass is a HINT). */
export function discoverDocument(input: DocDiscoveryInput): ProcurementDocumentCandidate {
  const fileName = input.url.split("/").pop()?.split("?")[0];
  const text = `${input.anchorText ?? ""} ${fileName ?? ""}`;
  const predictedClass = [...new Set(CLASS_HINTS.filter((h) => h.re.test(text)).map((h) => h.cls))];
  const mimeHint = /\.pdf/i.test(fileName ?? "") ? "application/pdf" : /\.xlsx?/i.test(fileName ?? "") ? "spreadsheet" : /\.csv/i.test(fileName ?? "") ? "text/csv" : undefined;
  const ke = input.knownEntities ?? {};
  return {
    candidateId: input.candidateId, sourceId: input.sourceId, url: input.url,
    referringPage: input.referringPage, anchorText: input.anchorText, fileName, mimeHint,
    predictedClass, buyerIds: containsAny(text, ke.buyerIds ?? []), projectIds: containsAny(text, ke.projectIds ?? []),
    companyIds: containsAny(text, ke.companyIds ?? []), publishedAt: input.publishedAt,
    metadataQuality: input.anchorText ? "usable" : "thin", sourceAuthority: input.sourceAuthority,
    duplicateKnown: input.prior?.duplicateKnown ?? false, fetchedPreviously: input.prior?.fetchedPreviously ?? false,
  };
}

export type DocPriorityBand = "fetch_first" | "high" | "medium" | "exploration" | "defer" | "reject";

export interface DocumentRankResult {
  candidateId: string;
  totalScore: number;
  priorityBand: DocPriorityBand;
  predictedClass: ProcurementDocClass[];
  reasons: string[];
  rankerVersion: string;
}

const DOC_AUTHORITY: Record<string, number> = { portal_sourced: 6, document_sourced: 5, government: 6, developer: 4, inferred_from_similar: 2 };

/** Rank a procurement document for fetch. Does NOT infer winner/bidder/
 *  registration; does NOT create edges. */
export function rankDocument(doc: ProcurementDocumentCandidate, now: string): DocumentRankResult {
  const reasons: string[] = [];
  let score = 0;
  const text = `${doc.anchorText ?? ""} ${doc.fileName ?? ""}`;
  for (const h of CLASS_HINTS) if (h.re.test(text)) { score += h.weight; }
  if (doc.predictedClass.length) reasons.push(`predicted: ${doc.predictedClass.join(", ")}`);
  if (doc.mimeHint === "application/pdf" || doc.mimeHint === "spreadsheet") { score += 3; reasons.push("structured document"); }
  const entityHits = doc.buyerIds.length + doc.projectIds.length + doc.companyIds.length;
  if (entityHits) { score += entityHits * 3; reasons.push(`${entityHits} known-entity match`); }
  score += DOC_AUTHORITY[doc.sourceAuthority] ?? 2;
  if (doc.publishedAt && !Number.isNaN(Date.parse(doc.publishedAt))) {
    const ageDays = (Date.parse(now) - Date.parse(doc.publishedAt)) / 86400000;
    if (ageDays > 730) { score -= 3; reasons.push("stale"); } else if (ageDays < 180) score += 2;
  }
  if (doc.duplicateKnown) { score -= 8; reasons.push("known duplicate"); }
  if (doc.fetchedPreviously) score -= 4;

  const priorityBand: DocPriorityBand =
    score >= 16 ? "fetch_first" : score >= 10 ? "high" : score >= 5 ? "medium" : score >= 0 ? "exploration" : score >= -5 ? "defer" : "reject";
  return { candidateId: doc.candidateId, totalScore: Number(score.toFixed(2)), priorityBand, predictedClass: doc.predictedClass, reasons, rankerVersion: "doc-ranker-v1.0" };
}

/** Rank a batch of documents in descending fetch priority (stable). */
export function rankDocumentBatch(docs: ProcurementDocumentCandidate[], now: string): DocumentRankResult[] {
  return docs.map((d) => rankDocument(d, now)).sort((a, b) => b.totalScore - a.totalScore || a.candidateId.localeCompare(b.candidateId));
}
