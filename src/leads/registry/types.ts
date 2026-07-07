// Super Saiyan Hermes — Source Registry types (Phase 1, spec-verbatim shape).
//
// The registry is the authoritative catalogue of places Hermes can research.
// Records must be traceable to a real URL or an operator entry — never invented.
// Search engines are discovery-only and can never become final evidence alone.

export type SourceType =
  | "government_register"
  | "procurement_portal"
  | "tender_platform"
  | "project_database"
  | "government_agency"
  | "buyer_website"
  | "company_directory"
  | "trade_association"
  | "company_website"
  | "news_publisher"
  | "rss_feed"
  | "sitemap"
  | "search_engine"
  | "public_social_reference"
  | "other";

export type SourceAuthority =
  | "official_primary"
  | "official_secondary"
  | "industry_primary"
  | "reputable_secondary"
  | "discovery_only";

export type SourceAccessMethod =
  | "public_api"
  | "adapter"
  | "rss"
  | "sitemap"
  | "static_fetch"
  | "browser_render"
  | "search_discovery"
  | "operator_assisted"
  | "blocked";

export interface ResearchSource {
  sourceId: string;
  name: string;
  sourceType: SourceType;
  authority: SourceAuthority;
  /** Registry slice this source belongs to (D2/B1). Absent = "gulf" (every
   *  pre-overlay source is Gulf by construction; nothing is rewritten). */
  jurisdiction?: "gulf" | "australia";
  geographies: string[];
  sectors: string[];
  entityTypes: string[];
  opportunityTypes: string[];
  accessMethod: SourceAccessMethod;
  adapterId?: string;
  baseUrl: string;
  discoveryUrls?: string[];
  loginRequired: boolean;
  robotsPolicy?: string;
  rateLimitPolicy?: string;
  refreshCadence?: string;
  enabled: boolean;
  lastAttemptAt?: string;
  lastSuccessfulAt?: string;
  lastFailureClass?: string;
  historicalSuccessRate?: number;
  historicalMeaningfulRate?: number;
  historicalLatencyMs?: number;
  historicalCost?: number;
  knownLimitations: string[];
  provenancePolicy: string;
}

export const SOURCE_TYPES: readonly SourceType[] = [
  "government_register", "procurement_portal", "tender_platform", "project_database",
  "government_agency", "buyer_website", "company_directory", "trade_association",
  "company_website", "news_publisher", "rss_feed", "sitemap", "search_engine",
  "public_social_reference", "other",
];

export const SOURCE_AUTHORITIES: readonly SourceAuthority[] = [
  "official_primary", "official_secondary", "industry_primary", "reputable_secondary", "discovery_only",
];

export const SOURCE_ACCESS_METHODS: readonly SourceAccessMethod[] = [
  "public_api", "adapter", "rss", "sitemap", "static_fetch", "browser_render",
  "search_discovery", "operator_assisted", "blocked",
];

export interface SourceValidationIssue {
  sourceId: string;
  field: string;
  message: string;
}

/** Deterministic registry validation — duplicate identities, enum validity,
 *  URL presence, discovery-only search rule. */
export function validateSources(sources: ResearchSource[]): SourceValidationIssue[] {
  const issues: SourceValidationIssue[] = [];
  const seenIds = new Set<string>();
  const seenUrls = new Map<string, string>();
  for (const s of sources) {
    if (seenIds.has(s.sourceId)) {
      issues.push({ sourceId: s.sourceId, field: "sourceId", message: "duplicate sourceId" });
    }
    seenIds.add(s.sourceId);
    if (!SOURCE_TYPES.includes(s.sourceType)) {
      issues.push({ sourceId: s.sourceId, field: "sourceType", message: `invalid: ${s.sourceType}` });
    }
    if (!SOURCE_AUTHORITIES.includes(s.authority)) {
      issues.push({ sourceId: s.sourceId, field: "authority", message: `invalid: ${s.authority}` });
    }
    if (!SOURCE_ACCESS_METHODS.includes(s.accessMethod)) {
      issues.push({ sourceId: s.sourceId, field: "accessMethod", message: `invalid: ${s.accessMethod}` });
    }
    if (!s.baseUrl || s.baseUrl.trim() === "") {
      issues.push({ sourceId: s.sourceId, field: "baseUrl", message: "baseUrl required (traceable real URL or operator entry)" });
    }
    const urlOwner = seenUrls.get(s.baseUrl);
    if (urlOwner && urlOwner !== s.sourceId) {
      issues.push({ sourceId: s.sourceId, field: "baseUrl", message: `duplicate identity with ${urlOwner}` });
    }
    seenUrls.set(s.baseUrl, s.sourceId);
    if (s.sourceType === "search_engine" && s.authority !== "discovery_only") {
      issues.push({ sourceId: s.sourceId, field: "authority", message: "search engines are discovery_only — they can never be final evidence" });
    }
    if (s.accessMethod === "adapter" && !s.adapterId) {
      issues.push({ sourceId: s.sourceId, field: "adapterId", message: "adapter accessMethod requires adapterId" });
    }
    if (s.provenancePolicy.trim() === "") {
      issues.push({ sourceId: s.sourceId, field: "provenancePolicy", message: "provenancePolicy required" });
    }
  }
  return issues;
}
