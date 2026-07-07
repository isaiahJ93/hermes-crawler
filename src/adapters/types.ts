/**
 * Hermes Source Adapter layer.
 *
 * A SourceAdapter sits ABOVE the source-agnostic crawler and consumes its
 * primitives (fetch / render / PDF / proxy / challenge / change). It knows one
 * source's shape and emits normalized Hermes opportunity records. The crawler core
 * must not learn anything source-specific — all site knowledge lives in the adapter.
 */

export type OpportunityType = "tender" | "award" | "prequalification" | "other";
export type ExtractionMode = "fetch" | "render" | "pdf" | "api";

export interface OpportunityDocument {
  url: string;
  title?: string;
  fileType?: string; // e.g. "pdf"
  sizeBytes?: number;
}

export interface Provenance {
  adapter: string;
  adapterVersion: string;
  fetchedAt: string; // ISO 8601
  httpStatus?: number;
  rendered: boolean;
  proxyMode: string; // "none" | "decodo_residential" | …
  rawRef?: string; // pointer to stored raw html/markdown, if kept
  notes?: string[];
}

/** The normalized, Hermes-ready record every adapter emits. */
export interface OpportunityRecord {
  source: string; // adapter name, e.g. "bahrain_tenderboard"
  country: string; // ISO2
  opportunityId: string; // source-scoped stable id
  recordType: OpportunityType;

  title?: string;
  referenceNumber?: string;
  buyer?: string; // entity / purchasing authority
  category?: string;
  status?: string;
  publishedDate?: string; // ISO if parseable, else source string
  closingDate?: string;
  /** D6: IANA timezone the closing time was published in (e.g. Australia/Sydney
   *  for AEST/AEDT closings). Never guessed — set only when the source states it. */
  closingDateTimezone?: string;
  openingDate?: string;
  detailUrl?: string;
  documents: OpportunityDocument[];

  sourceUrl: string; // the list/page this record came from
  extractionMode: ExtractionMode;
  confidence: number; // 0..1 — required-field completeness
  provenance: Provenance;
  raw?: Record<string, unknown>; // original field values, for audit
}

/**
 * The walls (ratified reframe). A source's NETWORK/BOT posture is exactly one of these:
 *  - open           : datacenter / no-proxy works
 *  - ip_reputation  : datacenter blocked, residential works → Decodo is the tool (class 1 ONLY)
 *  - fingerprint_bot: Imperva/F5/JS challenge → proxy does NOT help (Tier 1 Firecrawl / Tier 2)
 *  - provider_denied: the proxy provider refuses CONNECT to the target
 *  - geo_fenced     : reachable ONLY from a specific country's egress (silent TCP drop from
 *                     elsewhere). Generic residential does NOT help — needs a country-specific
 *                     exit (Decodo only if it has that country; Firecrawl only if it egresses there).
 * Login/auth is a SEPARATE, orthogonal dimension (loginRequired) — a site can be network-open
 * yet login-gated (→ Portal Agent scope), which is not a wall in the network sense.
 */
export type WallClass = "open" | "ip_reputation" | "fingerprint_bot" | "provider_denied" | "geo_fenced" | "unknown";

/** Cheapest reliable extraction path PROVEN for a source (per record type). */
export type ReliablePath = "fetch" | "render" | "api" | "pdf" | "official_channel" | "firecrawl_fallback" | "portal_agent" | "none";

export interface OfficialChannel {
  available: boolean; // Tier 0 — an official API / open-data / bulk export that bypasses the wall
  kind?: "api" | "open_data" | "bulk_export";
  url?: string;
  note?: string;
}

/**
 * Source-level access classification. Declared by each adapter from its recon, and
 * echoed (optionally refined at runtime) on every run. Aggregated across the Gulf
 * priority list, these produce the Tier-1 walled-class measurement (see accessReport).
 */
export interface SourceAccessProfile {
  source: string;
  country: string;
  wallClass: WallClass;
  paths: Partial<Record<OpportunityType, ReliablePath>>; // cheapest reliable path, per record type
  officialChannel: OfficialChannel; // Tier 0 — check BEFORE pricing any paid fallback
  proxyNeeded: boolean; // genuine IP-reputation block (class 1) — NOT fingerprint/geo walls
  botChallenge: boolean; // fingerprint wall (class 2)
  firecrawlDependent: boolean; // needs Tier 1 fallback to obtain data
  loginRequired?: boolean; // auth-gated: data not visible without an account
  portalAgentDependent?: boolean; // out of public-crawler scope → future authenticated Portal Agent
  notes?: string[];
}

/** Where a paginated crawl actually stands — first-class, not buried in the loop. */
export interface PaginationState {
  mechanism: string; // "jpages_click" | "url_param" | "api_page" | "none" | …
  pagesFetched: number;
  totalPagesKnown?: number; // if discoverable from the source
  moreAvailable: boolean; // pages exist beyond what was fetched
  truncatedByCap: boolean; // stopped at the prove-first cap, not exhaustion
  stopReason?: string;
}

export interface AdapterRunOptions {
  maxPages?: number; // pagination cap (prove-first, never crawl broadly by default)
  proxyMode?: string; // default "none"
  now?: string; // ISO timestamp injected for determinism/testability
}

export interface AdapterRunResult {
  source: string;
  records: OpportunityRecord[];
  access: SourceAccessProfile; // cheapest reliable path + wall class (may be runtime-refined)
  pagination: PaginationState; // where the paginated crawl stands
  stats: {
    pagesFetched: number;
    recordCount: number;
    byType: Record<string, number>;
    extractionModes: Record<string, number>;
    warnings: string[];
    startedAt: string;
    finishedAt: string;
  };
}

export interface SourceAdapter {
  readonly name: string;
  readonly version: string;
  readonly country: string;
  readonly domains: string[]; // hostnames this adapter handles
  /** Declared access classification from recon — the source's wall class + cheapest reliable path. */
  profile(): SourceAccessProfile;
  collect(opts?: AdapterRunOptions): Promise<AdapterRunResult>;
}

/** Fraction of required fields that are present + non-empty (0..1), rounded. */
export function computeConfidence(rec: Partial<OpportunityRecord>, required: (keyof OpportunityRecord)[]): number {
  if (required.length === 0) return 1;
  const present = required.filter(f => {
    const v = rec[f];
    return v !== undefined && v !== null && String(v).trim() !== "";
  }).length;
  return Math.round((present / required.length) * 100) / 100;
}

export function tallyModes(records: OpportunityRecord[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of records) out[r.extractionMode] = (out[r.extractionMode] ?? 0) + 1;
  return out;
}

export function tallyTypes(records: OpportunityRecord[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of records) out[r.recordType] = (out[r.recordType] ?? 0) + 1;
  return out;
}

export interface AccessReport {
  totalProbed: number;
  openSelfHostablePct: number;
  renderRequiredPct: number;
  apiFirstPct: number;
  proxyNeededPct: number;
  geoFencedPct: number;
  loginOnlyPct: number;
  botChallengePct: number;
  officialChannelPct: number;
  firecrawlDependentPct: number;
  portalAgentDependentPct: number;
}

/**
 * Walled-class measurement (Rider 1): "Firecrawl for the hard ~10%" is only a cheap
 * safety net if the walled class is actually ~10%. Aggregate the priority list's
 * access profiles so the cost thesis — and the build order — stay honest. A target
 * self-hostable by the PUBLIC crawler must be network-open AND not login-gated.
 */
export function accessReport(profiles: SourceAccessProfile[]): AccessReport {
  const n = profiles.length;
  const pct = (k: number) => (n === 0 ? 0 : Math.round((k / n) * 1000) / 10);
  const isSelfHostable = (p: SourceAccessProfile) =>
    p.wallClass === "open" && !p.proxyNeeded && !p.firecrawlDependent && !p.botChallenge && !p.loginRequired && !p.portalAgentDependent;
  const usesRender = (p: SourceAccessProfile) => Object.values(p.paths).includes("render");
  const usesApi = (p: SourceAccessProfile) => Object.values(p.paths).includes("api");
  return {
    totalProbed: n,
    openSelfHostablePct: pct(profiles.filter(isSelfHostable).length),
    renderRequiredPct: pct(profiles.filter(usesRender).length),
    apiFirstPct: pct(profiles.filter(usesApi).length),
    proxyNeededPct: pct(profiles.filter(p => p.proxyNeeded).length),
    geoFencedPct: pct(profiles.filter(p => p.wallClass === "geo_fenced").length),
    loginOnlyPct: pct(profiles.filter(p => p.loginRequired).length),
    botChallengePct: pct(profiles.filter(p => p.botChallenge).length),
    officialChannelPct: pct(profiles.filter(p => p.officialChannel.available).length),
    firecrawlDependentPct: pct(profiles.filter(p => p.firecrawlDependent).length),
    portalAgentDependentPct: pct(profiles.filter(p => p.portalAgentDependent).length),
  };
}
