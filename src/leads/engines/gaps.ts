// Evidence-gap analyser (Phase 8) — Vaultry-specific, phrasing-safe.
//
// This is NOT a legal/certification conclusion. It reports what is publicly
// evidenced versus NOT FOUND in the reviewed sources. It can never state that
// a company lacks something — only that no current public evidence was found,
// with the searched coverage recorded on every finding.

import type { SourceRef } from "../../contracts/types";
import type { CompanyProfile } from "../../intel/types";

export type GapAspect =
  | "iso_certification"
  | "buyer_registration"
  | "project_references"
  | "hse_evidence"
  | "local_content_positioning"
  | "capability_statement"
  | "buyer_client_evidence"
  | "evidence_freshness"
  // ── Australian evidence aspects (overlay; produced ONLY by src/leads/au/gaps.ts) ──
  | "abn_acn_registration"
  | "asic_registration"
  | "licences"
  | "insurances"
  | "whs_management"
  | "management_systems"
  | "modern_slavery"
  | "aip_local_content"
  | "construction_accreditation"
  | "rail_industry_access"
  | "financial_capacity"
  | "safety_performance"
  | "environmental_performance"
  | "social_procurement"
  | "cyber_data_sovereignty"
  | "defence_security"
  | "indigenous_procurement_status";

export interface EvidenceGapSignal {
  aspect: GapAspect;
  finding: "publicly_evidenced" | "not_found_in_reviewed_sources" | "weak" | "uncertain_freshness";
  statement: string; // ALWAYS not-found phrasing, never absence-as-fact
  evidenceFound: string[];
  searchedCoverage: string[]; // what was actually reviewed — mandatory
  uncertainty: string;
  confidence: number;
  humanReviewRequired: boolean;
  provenance: SourceRef[];
  // D5 (ratified 2026-07-04): gap/absence findings are INTERNAL until an
  // operator confirms them for external use. See docs/HSE_GAP_LANGUAGE_POLICY.md.
  externalUse: "operator_confirmation_required" | "operator_confirmed";
  dateChecked: string;
}

const ISO_PATTERN = /\biso\s*\d{4,5}\b|\bohsas\b|\biatf\b/i;
// OHSAS 18001 / ISO 45001 ARE HSE certifications — auditor round-1 caught the
// original pattern matching "OSHAS" (wrong letter order) but not "OHSAS".
const HSE_PATTERN = /\bhse\b|\bhealth\s*(?:&|and)\s*safety\b|\bohs\b|\bohsas\b|\bosha[ds]?\b|\biso\s*45001\b/i;
const LOCAL_CONTENT_PATTERN = /\bicv\b|\bin[- ]country value\b|\blocal content\b/i;

/** Dedupe extraction variants ("API 650" vs "API650") space-insensitively,
 *  keeping the first-seen form (auditor round-1 rework). */
export function dedupeCertifications(certs: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of certs) {
    const key = c.toLowerCase().replace(/\s+/g, "");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(c.replace(/\s+/g, " ").trim());
    }
  }
  return out;
}

export function analyseEvidenceGaps(
  profile: CompanyProfile,
  reviewedSections: string[], // page types actually reviewed (from pipeline)
  now: string,
): EvidenceGapSignal[] {
  const coverage = [
    `company site (${profile.domain}): sections reviewed = [${reviewedSections.join(", ") || "none"}]`,
    "note: buyer portals/registers NOT searched for this aspect unless listed",
  ];
  const siteRef: SourceRef = {
    sourceUrl: `https://${profile.domain}`,
    retrievalTier: "headless_fetch",
    sourceTier: "document_sourced",
    fetchedAt: now,
  };
  const signals: EvidenceGapSignal[] = [];
  const certifications = dedupeCertifications(profile.certifications);

  const isoCerts = certifications.filter((c) => ISO_PATTERN.test(c));
  signals.push(
    isoCerts.length > 0
      ? {
          aspect: "iso_certification",
          finding: "publicly_evidenced",
          statement: `ISO-family certification publicly evidenced on the company site: ${isoCerts.join("; ")}.`,
          evidenceFound: isoCerts,
          searchedCoverage: coverage,
          uncertainty: "site claims are self-declared; certificate validity/expiry not verified against an issuer register",
          confidence: 0.8,
          humanReviewRequired: false,
          provenance: [siteRef],
    externalUse: "operator_confirmation_required",
    dateChecked: now,
        }
      : {
          aspect: "iso_certification",
          finding: "not_found_in_reviewed_sources",
          statement: "No current public evidence of ISO-family certification was found across the reviewed sources.",
          evidenceFound: [],
          searchedCoverage: coverage,
          uncertainty: "the company may hold certifications it does not publish; issuer registers were not searched",
          confidence: 0.6,
          humanReviewRequired: false,
          provenance: [siteRef],
    externalUse: "operator_confirmation_required",
    dateChecked: now,
        },
  );

  const hseHits = [
    ...certifications.filter((c) => HSE_PATTERN.test(c)),
    ...profile.policies.filter((p) => HSE_PATTERN.test(p)),
  ];
  signals.push({
    aspect: "hse_evidence",
    finding: hseHits.length > 0 ? "publicly_evidenced" : "not_found_in_reviewed_sources",
    statement:
      hseHits.length > 0
        ? `HSE evidence visible on the company site: ${hseHits.slice(0, 5).join("; ")}.`
        : "No public HSE evidence (policy, certification, OSHAD/OHS references) was found across the reviewed sources.",
    evidenceFound: hseHits,
    searchedCoverage: coverage,
    uncertainty: "HSE systems are often internal; public absence is weak evidence",
    confidence: hseHits.length > 0 ? 0.8 : 0.5,
    humanReviewRequired: false,
    provenance: [siteRef],
    externalUse: "operator_confirmation_required",
    dateChecked: now,
  });

  const refCount = profile.projectReferences.length;
  signals.push({
    aspect: "project_references",
    finding: refCount >= 3 ? "publicly_evidenced" : refCount > 0 ? "weak" : "not_found_in_reviewed_sources",
    statement:
      refCount >= 3
        ? `Project-reference quality: ${refCount} public references on the company site.`
        : refCount > 0
          ? `Project-reference quality weak: only ${refCount} public reference(s) found in the reviewed sources.`
          : "No public project references were found across the reviewed sources.",
    evidenceFound: profile.projectReferences.slice(0, 5),
    searchedCoverage: coverage,
    uncertainty: "references may exist in capability documents not publicly posted",
    confidence: 0.7,
    humanReviewRequired: false,
    provenance: [siteRef],
    externalUse: "operator_confirmation_required",
    dateChecked: now,
  });

  const localContent = [...profile.certifications, ...profile.commercialSignals.map((s) => String(s.value))]
    .filter((v) => LOCAL_CONTENT_PATTERN.test(v));
  signals.push({
    aspect: "local_content_positioning",
    finding: localContent.length > 0 ? "publicly_evidenced" : "not_found_in_reviewed_sources",
    statement:
      localContent.length > 0
        ? `Local-content positioning visible: ${localContent.slice(0, 3).join("; ")}.`
        : "No public local-content positioning (ICV / in-country value) was found across the reviewed sources.",
    evidenceFound: localContent,
    searchedCoverage: coverage,
    uncertainty: "certificate registers (e.g. MoIAT) were not searched for this company",
    confidence: 0.6,
    humanReviewRequired: false,
    provenance: [siteRef],
    externalUse: "operator_confirmation_required",
    dateChecked: now,
  });

  signals.push({
    aspect: "capability_statement",
    finding: profile.capabilityDocuments.length > 0 ? "publicly_evidenced" : "not_found_in_reviewed_sources",
    statement:
      profile.capabilityDocuments.length > 0
        ? `Capability document(s) present: ${profile.capabilityDocuments.length}.`
        : "No downloadable capability statement was found across the reviewed sources.",
    evidenceFound: profile.capabilityDocuments.slice(0, 3),
    searchedCoverage: coverage,
    uncertainty: "",
    confidence: 0.8,
    humanReviewRequired: false,
    provenance: [siteRef],
    externalUse: "operator_confirmation_required",
    dateChecked: now,
  });

  const clientEvidence = [...profile.clientsMentioned, ...profile.partnersMentioned].slice(0, 10);
  signals.push({
    aspect: "buyer_client_evidence",
    finding: clientEvidence.length >= 2 ? "publicly_evidenced" : clientEvidence.length === 1 ? "weak" : "not_found_in_reviewed_sources",
    statement:
      clientEvidence.length > 0
        ? `Public buyer/client evidence: ${clientEvidence.join("; ")}.`
        : "No public buyer/client names were found across the reviewed sources.",
    evidenceFound: clientEvidence,
    searchedCoverage: coverage,
    uncertainty: "client lists are self-declared; relationships not verified on buyer side",
    confidence: 0.6,
    humanReviewRequired: false,
    provenance: [siteRef],
    externalUse: "operator_confirmation_required",
    dateChecked: now,
  });

  return signals;
}
