// Phase-8 Move 1 — index quality hierarchy.
//
// Prefer candidate indexes that carry useful PRE-FETCH metadata (the Phase-7
// bottleneck: bare sitemaps had no titles → 596/706 collapsed to medium). Meta-
// data coverage is MEASURED, not inferred. Bare sitemaps are used only as a
// fallback when richer routes are unavailable/incomplete.

export type IndexQualityBand = "rich" | "usable" | "thin" | "bare" | "invalid";

export interface IndexQualityAssessment {
  endpointId: string;
  sourceId: string;
  endpointType: string;
  itemCount: number;
  titleCoverage: number; // 0..1
  teaserCoverage: number;
  publicationDateCoverage: number;
  categoryCoverage: number;
  canonicalUrlCoverage: number;
  documentLinkCoverage: number;
  freshness: number;
  duplicateRate: number;
  malformedRate: number;
  qualityBand: IndexQualityBand;
  preferredForRanking: boolean;
  fallbackRank: number;
  reasons: string[];
}

export interface IndexItemMeta {
  url?: string;
  title?: string;
  teaser?: string;
  publishedAt?: string;
  category?: string;
  canonicalUrl?: string;
  documentLinks?: string[];
}

function coverage(items: IndexItemMeta[], has: (i: IndexItemMeta) => boolean): number {
  return items.length ? Number((items.filter(has).length / items.length).toFixed(3)) : 0;
}

/** Assess an index endpoint's metadata quality from its parsed items. */
export function assessIndexQuality(input: { endpointId: string; sourceId: string; endpointType: string; items: IndexItemMeta[]; now: string; malformed?: number }): IndexQualityAssessment {
  const items = input.items;
  const titleCoverage = coverage(items, (i) => Boolean(i.title && i.title.trim().length > 3));
  const teaserCoverage = coverage(items, (i) => Boolean(i.teaser && i.teaser.trim().length > 10));
  const publicationDateCoverage = coverage(items, (i) => Boolean(i.publishedAt && !Number.isNaN(Date.parse(i.publishedAt))));
  const categoryCoverage = coverage(items, (i) => Boolean(i.category));
  const canonicalUrlCoverage = coverage(items, (i) => Boolean(i.canonicalUrl));
  const documentLinkCoverage = coverage(items, (i) => Boolean(i.documentLinks && i.documentLinks.length));

  const urls = items.map((i) => i.url).filter(Boolean) as string[];
  const duplicateRate = urls.length ? Number((1 - new Set(urls).size / urls.length).toFixed(3)) : 0;
  const malformedRate = items.length ? Number(((input.malformed ?? 0) / (items.length + (input.malformed ?? 0))).toFixed(3)) : (input.malformed ? 1 : 0);
  const dated = items.filter((i) => i.publishedAt && !Number.isNaN(Date.parse(i.publishedAt)));
  const freshness = dated.length ? Number((dated.filter((i) => Date.parse(input.now) - Date.parse(i.publishedAt!) < 365 * 86400000).length / dated.length).toFixed(3)) : 0;

  const reasons: string[] = [];
  let qualityBand: IndexQualityBand;
  if (items.length === 0) { qualityBand = "invalid"; reasons.push("no items"); }
  else if (titleCoverage >= 0.8 && publicationDateCoverage >= 0.5) { qualityBand = "rich"; reasons.push(`title ${Math.round(titleCoverage * 100)}% + date ${Math.round(publicationDateCoverage * 100)}%`); }
  else if (titleCoverage >= 0.8) { qualityBand = "usable"; reasons.push(`title ${Math.round(titleCoverage * 100)}%, thin dates`); }
  else if (titleCoverage >= 0.2) { qualityBand = "thin"; reasons.push(`partial title coverage ${Math.round(titleCoverage * 100)}%`); }
  else { qualityBand = "bare"; reasons.push(`no titles (${Math.round(titleCoverage * 100)}%) — requires metadata pre-enrichment`); }

  const preferredForRanking = qualityBand === "rich" || qualityBand === "usable";
  const bandRank: Record<IndexQualityBand, number> = { rich: 5, usable: 4, thin: 3, bare: 2, invalid: 0 };
  return {
    endpointId: input.endpointId, sourceId: input.sourceId, endpointType: input.endpointType, itemCount: items.length,
    titleCoverage, teaserCoverage, publicationDateCoverage, categoryCoverage, canonicalUrlCoverage, documentLinkCoverage,
    freshness, duplicateRate, malformedRate, qualityBand, preferredForRanking,
    fallbackRank: bandRank[qualityBand], reasons,
  };
}

/** Order endpoints by quality: richest first; bare sitemaps last (fallback). */
export function orderByQuality(assessments: IndexQualityAssessment[]): IndexQualityAssessment[] {
  return [...assessments].sort((a, b) => b.fallbackRank - a.fallbackRank || b.titleCoverage - a.titleCoverage || b.itemCount - a.itemCount);
}

/** Which endpoints' URLs need metadata pre-enrichment before ranking? */
export function needsEnrichment(assessment: IndexQualityAssessment): boolean {
  return assessment.qualityBand === "bare" || assessment.qualityBand === "thin";
}
