/**
 * End-to-end research pipelines (Phase 5 WS17). Three flows: company research,
 * news monitoring, market/lead discovery. The intelligence layer stays DECOUPLED
 * from the crawler core: pipelines take an injected `acquire` function (which wraps
 * the crawler's scrapeUrl) and never import crawler internals. The crawler returns
 * evidence; these assemble records.
 */
import { extractSemanticPage } from "./semantic";
import { buildCompanyProfile } from "./company/profile";
import { classifyPageType } from "./company/pagetype";
import { resolveCompanies, type CompanyKeys } from "./company/resolve";
import { extractNewsArticle } from "./news/article";
import { discoverFromXml, dedupeDiscovered } from "./news/discovery";
import { clusterStories } from "./news/cluster";
import { extractEvents, extractOrganisations, entitiesFromJsonLd, mergeEntities } from "./entities";
import { computeFit, type FitCriteria } from "./fit";
import type { CompanyProfile, LeadRecord, NewsArticle, StoryCluster, SemanticPage, CommercialEvent } from "./types";

/** Evidence returned by the crawler for one URL (the boundary contract). */
export interface AcquiredEvidence {
  url: string;
  finalUrl?: string;
  html?: string;
  xml?: string; // for feeds/sitemaps
  articleBody?: string; // crawler's extracted main content
  contentType?: string;
  httpStatus?: number;
  botChallenge?: boolean;
  extractionRoute: string;
  crawlTimestamp: string;
}

export type AcquireFn = (url: string) => Promise<AcquiredEvidence>;

const PRIORITY_PATHS = ["", "about", "about-us", "services", "capabilities", "products", "projects", "certifications", "contact", "contact-us", "team", "leadership", "clients", "news"];

// ─────────────────────────── A. Company research ──────────────────────────────

export interface CompanyResearchResult {
  domain: string;
  pages: { url: string; pageType: string }[];
  semanticPages: SemanticPage[];
  profile: CompanyProfile;
  lead: LeadRecord;
  provenanceCoverage: number;
}

export async function companyResearchPipeline(domain: string, acquire: AcquireFn, criteria?: FitCriteria): Promise<CompanyResearchResult> {
  const base = domain.startsWith("http") ? domain : `https://${domain}`;
  const root = new URL(base).origin;
  const candidates = PRIORITY_PATHS.map(p => `${root}/${p}`.replace(/\/$/, "/") .replace(/([^:]\/)\/+/g, "$1"));
  const semanticPages: SemanticPage[] = [];
  const pages: { url: string; pageType: string }[] = [];

  for (const url of candidates) {
    let ev: AcquiredEvidence;
    try { ev = await acquire(url); } catch { continue; }
    if (!ev.html || (ev.httpStatus && ev.httpStatus >= 400)) continue;
    const sp = extractSemanticPage({ html: ev.html, sourceUrl: ev.finalUrl ?? url, crawlTimestamp: ev.crawlTimestamp, extractionRoute: ev.extractionRoute });
    const pt = classifyPageType({ url: sp.sourceUrl, title: sp.title, headings: sp.sectionTree.map(s => s.heading ?? ""), jsonLdTypes: sp.jsonLd.map(o => String((o as { "@type"?: unknown })?.["@type"] ?? "")) });
    sp.pageType = pt.pageType;
    semanticPages.push(sp);
    pages.push({ url: sp.sourceUrl, pageType: pt.pageType });
  }

  const crawlTimestamp = semanticPages[0]?.provenance.crawlTimestamp ?? new Date(0).toISOString();
  const profile = buildCompanyProfile({ domain, pages: semanticPages, crawlTimestamp });
  const fit = criteria ? computeFit(profile, criteria) : undefined;

  const lead: LeadRecord = {
    leadId: profile.companyId,
    companyId: profile.companyId,
    companyName: profile.legalName?.value,
    domain: profile.domain,
    companyType: profile.companyType,
    sectors: profile.sectors,
    services: profile.services,
    commercialPriority: fit?.priorityBand ?? "unscored",
    opportunitySignals: fit?.signals ?? [],
    projectEvidence: profile.projectReferences,
    buyerOrClientEvidence: profile.clientsMentioned,
    certifications: profile.certifications,
    publicContacts: profile.publicContacts,
    leadershipClues: profile.leadership.map(l => `${l.name}${l.role ? ` (${l.role})` : ""}`),
    relevantNews: profile.recentNews,
    sourceUrls: pages.map(p => p.url),
    confidence: profile.confidence,
    firstSeenAt: crawlTimestamp,
    lastSeenAt: crawlTimestamp,
  };

  const materialFields = ["legalName", "companyType"];
  const coverage = materialFields.filter(f => profile.provenance.some(e => e.fieldPath === f)).length / materialFields.length;
  return { domain: profile.domain, pages, semanticPages, profile, lead, provenanceCoverage: coverage };
}

// ─────────────────────────── B. News monitoring ───────────────────────────────

export interface NewsMonitoringResult {
  discoveredCount: number;
  foldedVariants: number;
  articles: NewsArticle[];
  clusters: StoryCluster[];
  events: { articleId: string; event: CommercialEvent }[];
}

export async function newsMonitoringPipeline(feedUrls: string[], acquire: AcquireFn, opts?: { maxArticles?: number }): Promise<NewsMonitoringResult> {
  const discoveredAt = new Date(0).toISOString();
  const allDiscovered = [];
  for (const feed of feedUrls) {
    let ev: AcquiredEvidence;
    try { ev = await acquire(feed); } catch { continue; }
    const xml = ev.xml ?? ev.html ?? "";
    if (!xml) continue;
    const { items, nestedSitemaps } = await discoverFromXml({ xml, sourceUrl: ev.finalUrl ?? feed, discoveredAt: ev.crawlTimestamp || discoveredAt });
    allDiscovered.push(...items);
    for (const sm of nestedSitemaps.slice(0, 5)) {
      try { const sev = await acquire(sm); const r = await discoverFromXml({ xml: sev.xml ?? sev.html ?? "", sourceUrl: sm, discoveredAt: sev.crawlTimestamp || discoveredAt }); allDiscovered.push(...r.items); } catch { /* */ }
    }
  }
  const { unique, foldedCount } = dedupeDiscovered(allDiscovered);
  const toFetch = unique.sort((a, b) => b.crawlPriority - a.crawlPriority).slice(0, opts?.maxArticles ?? 50);

  const articles: NewsArticle[] = [];
  const events: { articleId: string; event: CommercialEvent }[] = [];
  for (const d of toFetch) {
    let ev: AcquiredEvidence;
    try { ev = await acquire(d.discoveredUrl); } catch { continue; }
    if (!ev.html) continue;
    const article = extractNewsArticle({ html: ev.html, sourceUrl: ev.finalUrl ?? d.discoveredUrl, articleBody: ev.articleBody, botChallenge: ev.botChallenge, httpStatus: ev.httpStatus, publisher: d.publisher, crawlTimestamp: ev.crawlTimestamp, extractionRoute: ev.extractionRoute, supplied: { title: d.suppliedTitle, publishedAt: d.suppliedPublishedAt, updatedAt: d.suppliedUpdatedAt, sourceVariant: d.discoveryMethod } });
    // Evidence-anchored entities/events from the acquired body.
    if (article.articleBody) {
      const orgs = mergeEntities(entitiesFromJsonLd(extractSemanticPage({ html: ev.html, sourceUrl: article.canonicalUrl ?? d.discoveredUrl, crawlTimestamp: ev.crawlTimestamp, extractionRoute: ev.extractionRoute }).jsonLd), extractOrganisations(article.articleBody));
      article.organisations = orgs.filter(o => o.type === "company").map(o => o.name);
      article.entities = orgs;
      const evs = extractEvents(article.articleBody, article.publishedAt);
      article.events = evs;
      for (const e of evs) events.push({ articleId: article.articleId, event: e });
    }
    articles.push(article);
  }
  const clusters = clusterStories({ articles });
  return { discoveredCount: unique.length, foldedVariants: foldedCount, articles, clusters, events };
}

// ─────────────────────── C. Market / lead discovery ───────────────────────────

export interface MarketLeadResult {
  candidateDomains: string[];
  mergeGroups: number;
  leads: (LeadRecord & { priorityBand: string })[];
}

export async function marketLeadPipeline(candidateDomains: string[], criteria: FitCriteria, acquire: AcquireFn): Promise<MarketLeadResult> {
  const results = [];
  for (const d of candidateDomains) {
    try { results.push(await companyResearchPipeline(d, acquire, criteria)); } catch { /* skip unreachable */ }
  }
  // Deduplicate companies across the candidate set (strong keys only).
  const keys: CompanyKeys[] = results.map(r => ({
    id: r.profile.companyId, domain: r.profile.domain, legalName: r.profile.legalName?.value,
    linkedinCompanyUrl: r.profile.linkedinCompanyUrl,
    phones: r.profile.publicContacts.filter(c => c.kind === "phone").map(c => c.value),
  }));
  const groups = resolveCompanies(keys);
  const byId = new Map(results.map(r => [r.profile.companyId, r]));

  const leads = groups.map(g => {
    const primary = byId.get(g.canonicalId) ?? byId.get(g.memberIds[0]!)!;
    const fit = computeFit(primary.profile, criteria);
    return { ...primary.lead, priorityBand: fit.priorityBand, commercialPriority: fit.priorityBand };
  }).sort((a, b) => bandRank(b.priorityBand) - bandRank(a.priorityBand));

  return { candidateDomains, mergeGroups: groups.length, leads };
}

function bandRank(b: string): number { return b === "high" ? 3 : b === "medium" ? 2 : b === "low" ? 1 : 0; }
