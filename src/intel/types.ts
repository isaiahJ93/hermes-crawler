/**
 * Hermes Intelligence Layer — schemas (Phase 5).
 *
 * ARCHITECTURE BOUNDARY: this layer sits ABOVE the crawler. The crawler
 * (src/scrape, src/adapters) returns EVIDENCE (ScrapeResult / raw HTML / docs);
 * this layer consumes that evidence and produces structured, deduplicated,
 * provenance-backed research records. No product/business record lives in the
 * crawler core, and the crawler's behaviour is unchanged.
 *
 * Deterministic-first: every material field is anchored to exact source evidence.
 * An optional LLM is a SECONDARY signal only — never the sole basis for a fact.
 */

// ─────────────────────────── field-level provenance ───────────────────────────

export type EvidenceStatus = "current" | "changed" | "removed" | "conflicting" | "superseded" | "unverified";

/** Traceability for one extracted field value (WS14). Never discarded. */
export interface FieldEvidence {
  fieldPath: string; // e.g. "company.certifications[0].name"
  value: unknown;
  sourceUrl: string;
  canonicalUrl?: string;
  pageType?: string;
  sectionHeading?: string;
  evidenceText: string; // the exact span the value was read from
  evidenceHash: string; // sha256 of the normalized evidence span
  domLocatorOrBlockId?: string;
  crawlTimestamp: string; // ISO
  extractionRoute: string; // fetch | render | pdf | docx | json | xml | api | adapter | fallback
  extractor: string; // which extractor produced it (e.g. "jsonld", "regex:email", "meta:og")
  confidence: number; // 0..1
  firstSeenAt: string;
  lastSeenAt: string;
  version: number;
  status: EvidenceStatus;
}

/** A field that may hold conflicting candidate values, all preserved + ranked. */
export interface ResolvedField<T = unknown> {
  fieldPath: string;
  value?: T; // the ranked-best current value (undefined if unresolved)
  candidates: FieldEvidence[]; // ALL candidates, ranked by authority/freshness
  conflicting: boolean;
  status: EvidenceStatus;
}

// ─────────────────────────── semantic page / blocks ───────────────────────────

export type BlockType =
  | "headingSection"
  | "paragraph"
  | "table"
  | "list"
  | "faq"
  | "productCard"
  | "serviceCard"
  | "projectCard"
  | "caseStudy"
  | "personCard"
  | "address"
  | "contactBlock"
  | "event"
  | "dateBlock"
  | "certification"
  | "clientList"
  | "downloadableDocument"
  | "quote"
  | "code"
  | "keyValueRecord";

export interface TypedBlock {
  id: string; // stable block id within the page
  type: BlockType;
  text: string; // human-readable content of the block
  data?: Record<string, unknown>; // typed fields (e.g. person {name, role}, address parts)
  rawEvidence: string; // the exact source span
  domLocator?: string; // CSS-ish path / selector
  extractionMethod: string; // "jsonld" | "microdata" | "heuristic:contact" | …
  confidence: number;
  links: string[];
}

export interface SectionNode {
  heading?: string;
  level: number; // 1..6
  blockIds: string[];
  children: SectionNode[];
}

export interface SemanticPage {
  title?: string;
  canonicalUrl?: string;
  sourceUrl: string;
  pageType: string; // classified page type (or "unknown")
  language?: string;
  sectionTree: SectionNode[];
  typedBlocks: TypedBlock[];
  metadata: Record<string, unknown>;
  jsonLd: unknown[]; // parsed JSON-LD objects (raw evidence)
  provenance: { crawlTimestamp: string; extractionRoute: string };
}

// ─────────────────────────────── news records ─────────────────────────────────

export type DiscoveryMethod = "rss" | "atom" | "news_sitemap" | "sitemap" | "sitemap_index" | "category_index" | "internal_link" | "seed";

export interface DiscoveredItem {
  discoveredUrl: string;
  sourceFeedOrSitemap: string;
  discoveryMethod: DiscoveryMethod;
  discoveredAt: string;
  suppliedTitle?: string;
  suppliedPublishedAt?: string;
  suppliedUpdatedAt?: string;
  publisher?: string;
  canonicalCandidate?: string;
  crawlPriority: number; // higher = crawl sooner
}

/** A timestamp candidate from a specific source, with confidence (WS3). */
export interface TimestampCandidate {
  value: string; // ISO
  source: string; // "jsonld" | "og:article:published_time" | "time" | "feed" | "byline"
  confidence: number;
}

export type PaywallStatus =
  | "fully_public"
  | "metered_preview"
  | "hard_paywall"
  | "registration_wall"
  | "consent_wall"
  | "region_wall"
  | "bot_wall"
  | "article_removed"
  | "empty_shell"
  | "unknown";

export interface NewsArticle {
  articleId: string;
  canonicalUrl?: string;
  publisher?: string;
  publisherDomain?: string;
  headline?: string;
  subheadline?: string;
  authors: string[];
  publishedAt?: string;
  updatedAt?: string;
  publishedCandidates: TimestampCandidate[];
  updatedCandidates: TimestampCandidate[];
  dateline?: string;
  language?: string;
  articleBody?: string;
  sections: string[];
  summary?: string;
  categories: string[];
  tags: string[];
  entities: ExtractedEntity[];
  locations: string[];
  organisations: string[];
  people: string[];
  products: string[];
  projects: string[];
  events: CommercialEvent[];
  outboundLinks: string[];
  citedSources: string[];
  images: string[];
  paywallStatus: PaywallStatus;
  consentStatus: "none" | "consent_wall" | "unknown";
  extractionConfidence: number;
  provenance: FieldEvidence[];
  sourceVariants: { url: string; kind: string; usedForContent: boolean }[];
  firstSeenAt: string;
  lastSeenAt: string;
  contentHash?: string;
  meaningfulHash?: string;
  version: number;
}

export type ClusterType = "duplicate" | "syndicated";

export interface StoryCluster {
  clusterId: string;
  clusterType: ClusterType;
  representativeArticleId: string;
  articleIds: string[];
  publishers: string[];
  earliestPublishedAt?: string;
  latestUpdatedAt?: string;
  sharedEntities: string[];
  sharedEvent?: string;
  confidence: number;
  rationale: string;
}

// ─────────────────────────── entities + events ────────────────────────────────

export type EntityType =
  | "company" | "government_entity" | "buyer" | "supplier" | "person" | "project"
  | "product" | "location" | "industry" | "certification" | "regulation"
  | "contract" | "tender" | "acquisition" | "partnership" | "investment";

export interface ExtractedEntity {
  type: EntityType;
  name: string;
  evidenceText: string; // exact span
  evidenceHash: string;
  confidence: number;
}

export type EventType =
  | "contract_awarded" | "tender_announced" | "project_launched" | "project_delayed"
  | "facility_opened" | "supplier_appointed" | "executive_appointed" | "funding_raised"
  | "acquisition_merger" | "regulatory_change" | "certification_change" | "market_expansion"
  | "partnership_formed" | "financial_result" | "product_launch";

export interface CommercialEvent {
  eventType: EventType;
  eventDate?: string;
  organisations: string[];
  people: string[];
  projects: string[];
  locations: string[];
  value?: number;
  currency?: string;
  summary: string;
  evidenceFields: { field: string; evidenceText: string; evidenceHash: string }[];
  confidence: number;
}

// ─────────────────────────── company + lead records ───────────────────────────

export type CompanyType =
  | "contractor" | "epc" | "consultant" | "manufacturer" | "distributor" | "supplier"
  | "technology_vendor" | "facilities_operator" | "developer" | "utility"
  | "government_buyer" | "logistics_provider" | "professional_service_firm" | "unknown";

export interface PublicContact {
  kind: "email" | "phone" | "address" | "contact_form" | "social" | "linkedin";
  value: string;
  role?: string; // "sales" | "procurement" | "general" | …
  evidenceText: string;
  sourceUrl: string;
  confidence: number;
}

export interface CompanyProfile {
  companyId: string;
  legalName?: ResolvedField<string>;
  tradingNames: string[];
  domain: string;
  description?: string;
  companyType?: CompanyType;
  industries: string[];
  services: string[];
  products: string[];
  marketsServed: string[];
  countriesServed: string[];
  headquarters?: string;
  offices: string[];
  publicContacts: PublicContact[];
  socialProfiles: string[];
  linkedinCompanyUrl?: string;
  leadership: { name: string; role?: string; evidenceText: string; sourceUrl: string }[];
  certifications: string[];
  policies: string[];
  projectReferences: string[];
  clientsMentioned: string[];
  partnersMentioned: string[];
  sectors: string[];
  capabilityDocuments: string[];
  recentNews: string[];
  commercialSignals: CommercialSignal[];
  provenance: FieldEvidence[];
  firstSeenAt: string;
  lastSeenAt: string;
  confidence: number;
}

export interface CommercialSignal {
  signal: string; // e.g. "target_geography" | "relevant_industry" | "recent_contract_win"
  value: number | string | boolean;
  evidence: { text: string; sourceUrl: string }[];
  confidence: number;
}

export interface LeadRecord {
  leadId: string;
  companyId: string;
  companyName?: string;
  domain: string;
  country?: string;
  companyType?: CompanyType;
  sectors: string[];
  services: string[];
  targetMarketFit?: string;
  commercialPriority?: "high" | "medium" | "low" | "unscored";
  opportunitySignals: CommercialSignal[];
  projectEvidence: string[];
  buyerOrClientEvidence: string[];
  certifications: string[];
  publicContacts: PublicContact[];
  leadershipClues: string[];
  relevantNews: string[];
  sourceUrls: string[];
  confidence: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

// ─────────────────────────── change history ───────────────────────────────────

export type ChangeCause = "source_page_changed" | "extractor_improved" | "entity_resolution_changed" | "data_genuinely_changed";

export interface ChangeRecord {
  fieldPath: string;
  entityId: string;
  firstSeenAt: string;
  lastSeenAt: string;
  lastConfirmedAt: string;
  previousValue?: unknown;
  newValue?: unknown;
  transition?: string; // human summary e.g. "certification expired"
  causedBySourceUrl?: string;
  confidenceChange?: number;
  cause: ChangeCause;
  status: EvidenceStatus;
}
