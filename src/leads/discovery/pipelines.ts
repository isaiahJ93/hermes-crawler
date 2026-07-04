// Multi-source lead discovery pipelines (Phase 6). Every pipeline is
// registry-driven, mode-parameterised, and writes provenance-carrying entities
// and edges into the commercial intelligence graph.
//
// Categories (spec 6A–6G):
//   A/B/C  registers, agencies/buyers, tender platforms → runPortalDiscovery
//   D      company websites → runCompanyEnrichment (intel companyResearchPipeline)
//   E      news/trade media → runNewsSweep (intel news pipeline + clustering)
//   F      search engines → discovery-only provider interface (disabled default)
//   G      LinkedIn/social → public/operator-assisted policy in linkedin.ts

import { readFileSync } from "node:fs";
import { getAdapter } from "../../adapters";
import { transformAdapterRun } from "../../contracts/transform/opportunity";
import type { OpportunityPackage, SourceRef } from "../../contracts/types";
import { parseCsv } from "../../contracts/transform/gulfmap";
import { newsMonitoringPipeline, companyResearchPipeline, type AcquireFn } from "../../intel/pipelines";
import type { CommercialEvent, CompanyProfile } from "../../intel/types";
import type { ModeStrategy } from "../plan/modes";
import type { ResearchSource } from "../registry/types";
import { recordOutcome, saveDiscoveredFeeds } from "../registry/store";
import { discoverFeeds } from "./feeds";
import { entityIdFor, upsertEdge, upsertEntity, type CompanyCandidate } from "../graph/store";
import { slugify } from "../../contracts/transform/opportunity";
import { extractCapabilities, type ExtractedCapability } from "../enrich/capabilities";

export interface DiscoveryContext {
  missionId: string;
  now: string;
  mode: ModeStrategy;
}

// ── A/B/C: adapter-covered portals → opportunities + buyer entities ──────────

export interface PortalDiscoveryResult {
  sourceId: string;
  packages: OpportunityPackage[];
  buyers: string[]; // entity ids
  coverageNote: string;
}

export async function runPortalDiscovery(
  source: ResearchSource,
  ctx: DiscoveryContext,
): Promise<PortalDiscoveryResult> {
  if (!source.adapterId) {
    return { sourceId: source.sourceId, packages: [], buyers: [], coverageNote: "no adapter — probe-only source" };
  }
  const adapter = getAdapter(source.adapterId);
  if (!adapter) throw new Error(`adapter ${source.adapterId} not registered`);
  const started = Date.now();
  const run = await adapter.collect({ maxPages: ctx.mode.knobs.maxPagesPerSource });
  const { packages, coverage } = transformAdapterRun(run, ctx.missionId);
  await recordOutcome({
    sourceId: source.sourceId,
    missionId: ctx.missionId,
    outcome: run.records.length > 0 ? "success" : "empty",
    meaningful: run.records.length > 0,
    latencyMs: Date.now() - started,
  });

  const buyers = new Set<string>();
  for (const pkg of packages) {
    const buyerEntityId = entityIdFor("Buyer", pkg.buyer.name);
    buyers.add(buyerEntityId);
    await upsertEntity({
      entityId: buyerEntityId,
      entityType: "Buyer",
      name: pkg.buyer.name,
      attrs: { jurisdiction: pkg.buyer.jurisdiction, viaSource: source.sourceId },
      firstSeenAt: pkg.firstSeenAt,
      lastConfirmedAt: pkg.lastConfirmedAt,
    });
    const oppEntityId = `opportunity.${slugify(pkg.opportunityId)}`;
    await upsertEntity({
      entityId: oppEntityId,
      entityType: pkg.kind === "award" ? "Award" : "Tender",
      name: pkg.title ?? pkg.opportunityId,
      attrs: {
        opportunityId: pkg.opportunityId, kind: pkg.kind, closingDate: pkg.deadline?.closingDate,
        referenceNumber: pkg.referenceNumber, detailUrl: pkg.detailUrl, category: pkg.category,
      },
      firstSeenAt: pkg.firstSeenAt,
      lastConfirmedAt: pkg.lastConfirmedAt,
    });
    await upsertEdge({
      fromId: buyerEntityId, rel: "PUBLISHES", toId: oppEntityId,
      provenance: [pkg.buyer.source], confidence: pkg.confidence,
      firstSeenAt: pkg.firstSeenAt, lastConfirmedAt: pkg.lastConfirmedAt,
    });
  }
  const cap = coverage.silentCaps.length > 0 ? ` CAP: ${coverage.silentCaps[0]}` : "";
  return {
    sourceId: source.sourceId,
    packages,
    buyers: [...buyers],
    coverageNote: `${packages.length} opportunities from ${source.sourceId}; pagination ${JSON.stringify(coverage.paginationStates[0] ?? {})}.${cap}`,
  };
}

// ── E: news/trade media → events + company candidates ───────────────────────

export interface NewsSweepResult {
  sourceId: string;
  articleCount: number;
  events: Array<{ articleId: string; event: CommercialEvent }>;
  companyCandidates: CompanyCandidate[];
  feedOutcome: "ok" | "no_feed_found" | "blocked";
}

export async function runNewsSweep(
  source: ResearchSource,
  ctx: DiscoveryContext,
  acquire: AcquireFn,
  maxArticles: number,
): Promise<NewsSweepResult> {
  // Move 1: publisher-specific discovery (link tags, anchors, robots sitemaps,
  // seeded newsroom candidates) — never guessed paths alone. Working feeds are
  // persisted to the registry; honest classification otherwise.
  const discovery = await discoverFeeds(source, acquire, ctx.now, ctx.mode.knobs.maxSourcesPerEntity + 4);
  await saveDiscoveredFeeds(
    source.sourceId,
    discovery.working.map((w) => ({
      url: w.url, class: w.class, discoveredVia: w.discoveredVia,
      probedAt: w.probedAt, language: w.language, cadenceGuess: w.cadenceGuess,
    })),
    discovery.outcome,
  ).catch(() => undefined);

  let result: Awaited<ReturnType<typeof newsMonitoringPipeline>> | undefined;
  const xmlFeeds = discovery.working.filter((w) => w.class === "valid_feed" || w.class === "sitemap_news");
  if (xmlFeeds.length > 0) {
    const r = await newsMonitoringPipeline(xmlFeeds.map((w) => w.url), acquire, { maxArticles });
    if (r.discoveredCount > 0) result = r;
  }
  if (!result) {
    await recordOutcome({
      sourceId: source.sourceId, missionId: ctx.missionId,
      outcome: discovery.outcome === "blocked" || discovery.outcome === "login_required" ? "blocked" : "empty",
      meaningful: false, failureClass: discovery.outcome,
    });
    return {
      sourceId: source.sourceId, articleCount: 0, events: [], companyCandidates: [],
      feedOutcome: discovery.outcome === "blocked" || discovery.outcome === "login_required" ? "blocked" : "no_feed_found",
    };
  }
  await recordOutcome({
    sourceId: source.sourceId, missionId: ctx.missionId, outcome: "success",
    meaningful: result.articles.length > 0,
  });

  const candidates: CompanyCandidate[] = [];
  for (const { articleId, event } of result.events) {
    const article = result.articles.find((a) => a.articleId === articleId);
    if (!article) continue;
    const provenance: SourceRef = {
      sourceUrl: article.canonicalUrl ?? article.sourceVariants?.[0]?.url ?? source.baseUrl,
      retrievalTier: "headless_fetch",
      sourceTier: "inferred_from_similar", // news = secondary; re-verify officially before gates
      evidenceText: event.summary?.slice(0, 300),
      fetchedAt: ctx.now,
    };
    const eventEntityId = `event.${slugify(`${event.eventType}.${articleId}`)}`;
    await upsertEntity({
      entityId: eventEntityId, entityType: "Event",
      name: `${event.eventType}: ${event.summary?.slice(0, 80) ?? articleId}`,
      attrs: { eventType: event.eventType, eventDate: event.eventDate, value: event.value, currency: event.currency },
      firstSeenAt: ctx.now, lastConfirmedAt: ctx.now,
    });
    for (const org of event.organisations) {
      candidates.push({ name: org, provenance });
      const companyId = entityIdFor("Company", org);
      await upsertEdge({
        fromId: companyId, rel: "MENTIONED_IN", toId: eventEntityId,
        provenance: [provenance], confidence: event.confidence,
        firstSeenAt: ctx.now, lastConfirmedAt: ctx.now,
      });
    }
  }
  return {
    sourceId: source.sourceId,
    articleCount: result.articles.length,
    events: result.events,
    companyCandidates: candidates,
    feedOutcome: "ok",
  };
}

// ── D: company websites → profiles, services, certs, contacts ───────────────

export interface EnrichmentResult {
  domain: string;
  profile?: CompanyProfile;
  capabilities: ExtractedCapability[]; // Move 2: taxonomy-anchored capabilities
  outcome: "ok" | "unreachable" | "thin";
}

export async function runCompanyEnrichment(
  domain: string,
  ctx: DiscoveryContext,
  acquire: AcquireFn,
): Promise<EnrichmentResult> {
  const r = await companyResearchPipeline(domain, acquire);
  const profile = r.profile;
  if (!profile || r.pages.length === 0) {
    return { domain, capabilities: [], outcome: "unreachable" };
  }
  const now = ctx.now;
  // Move 2: deep capability extraction from the semantic pages.
  const capabilities = extractCapabilities(r.semanticPages ?? [], now).capabilities;
  for (const cap of capabilities.slice(0, 30)) {
    const capId = `capability.${cap.capabilityId.replace(/^cap-tax\./, "")}`;
    await upsertEntity({ entityId: capId, entityType: "Capability", name: cap.label, attrs: { direct: cap.direct, confidence: cap.confidence }, firstSeenAt: now, lastConfirmedAt: now });
  }
  const companyId = entityIdFor("Company", profile.legalName?.value ?? domain, domain);
  await upsertEntity({
    entityId: companyId, entityType: "Company",
    name: profile.legalName?.value ?? domain,
    strongKeys: { rootDomain: domain, linkedinUrl: profile.linkedinCompanyUrl },
    attrs: {
      services: profile.services, sectors: profile.sectors, certifications: profile.certifications,
      offices: profile.offices, headquarters: profile.headquarters,
      capabilityDocuments: profile.capabilityDocuments, profileConfidence: profile.confidence,
    },
    firstSeenAt: profile.firstSeenAt, lastConfirmedAt: profile.lastSeenAt,
  });
  const siteRef: SourceRef = {
    sourceUrl: `https://${domain}`, retrievalTier: "headless_fetch",
    sourceTier: "document_sourced", // the company's own site = its own documents
    fetchedAt: now,
  };
  for (const svc of profile.services.slice(0, 20)) {
    const sid = entityIdFor("Service", svc);
    await upsertEntity({ entityId: sid, entityType: "Service", name: svc, firstSeenAt: now, lastConfirmedAt: now });
    await upsertEdge({ fromId: companyId, rel: "PROVIDES", toId: sid, provenance: [siteRef], confidence: 0.9, firstSeenAt: now, lastConfirmedAt: now });
  }
  for (const cert of profile.certifications.slice(0, 20)) {
    const cid = entityIdFor("Certification", cert);
    await upsertEntity({ entityId: cid, entityType: "Certification", name: cert, firstSeenAt: now, lastConfirmedAt: now });
    await upsertEdge({ fromId: companyId, rel: "HOLDS", toId: cid, provenance: [siteRef], confidence: 0.85, firstSeenAt: now, lastConfirmedAt: now });
  }
  for (const geo of profile.countriesServed.slice(0, 10)) {
    const gid = entityIdFor("Geography", geo);
    await upsertEntity({ entityId: gid, entityType: "Geography", name: geo, firstSeenAt: now, lastConfirmedAt: now });
    await upsertEdge({ fromId: companyId, rel: "OPERATES_IN", toId: gid, provenance: [siteRef], confidence: 0.8, firstSeenAt: now, lastConfirmedAt: now });
  }
  for (const contact of profile.publicContacts.slice(0, 10)) {
    const crid = `contactroute.${slugify(`${companyId}.${contact.kind}.${contact.value}`)}`;
    await upsertEntity({
      entityId: crid, entityType: "ContactRoute",
      name: `${contact.kind}: ${contact.value}`,
      attrs: { kind: contact.kind, value: contact.value, role: contact.role, evidenceText: contact.evidenceText },
      firstSeenAt: now, lastConfirmedAt: now,
    });
    await upsertEdge({ fromId: companyId, rel: "HAS_CONTACT_ROUTE", toId: crid, provenance: [siteRef], confidence: contact.confidence, firstSeenAt: now, lastConfirmedAt: now });
  }
  // Move 2: capabilities count against thinness — a company with taxonomy
  // capabilities is not thin even if the profile's raw service list is sparse.
  const thin =
    capabilities.length === 0 &&
    profile.services.length === 0 &&
    profile.certifications.length === 0 &&
    profile.publicContacts.length === 0;
  return { domain, profile, capabilities, outcome: thin ? "thin" : "ok" };
}

// ── Operator-provided catalogue (source 6A "operator entry") ────────────────

export function loadOperatorCatalogue(path: string): CompanyCandidate[] {
  const rows = parseCsv(readFileSync(path, "utf8").replace(/^﻿/, ""));
  const now = new Date().toISOString();
  return rows
    .filter((r) => ((r.domain ?? r.website) ?? "").trim() !== "")
    .map((r) => {
      const domain = (r.domain ?? r.website)!
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/^www\./, "")
        .split("/")[0]!;
      return {
        name: (r.company_canonical_name || r.company_name || r.legal_entity_name || domain)!,
        domain,
        linkedinUrl: r.linkedin_company_url?.trim() || undefined,
        provenance: {
          sourceUrl: `file://${path}#${r.lead_id ?? domain}`,
          retrievalTier: "headless_fetch" as const,
          sourceTier: "operator_assumed" as const, // operator entry until re-verified
          fetchedAt: now,
        },
      };
    });
}
