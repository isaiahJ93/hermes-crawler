// Explainable lead assessment (Phase 9). Twelve scored dimensions, each with
// reason + evidence + confidence + missing evidence. NO fused opaque score —
// the priority band is a deterministic rule over dimensions, and every input
// traces to sources. A dimension can never manufacture information absent from
// its inputs: missing input ⇒ low score + missingEvidence entry, never a guess.

import type { SourceRef } from "../../contracts/types";
import type { CompanyProfile } from "../../intel/types";
import type { EvidenceGapSignal } from "./gaps";
import type { LeadTrigger } from "./triggers";

export interface ScoredDimension {
  score: number; // 0..1
  reason: string;
  evidence: string[];
  confidence: number;
  missingEvidence: string[];
}

export type PriorityBand = "high" | "medium" | "watch" | "reject" | "human_review";

export interface LeadAssessment {
  leadId: string;
  companyId: string;
  icpFit: ScoredDimension;
  sectorFit: ScoredDimension;
  geographyFit: ScoredDimension;
  buyerFit: ScoredDimension;
  projectFit: ScoredDimension;
  opportunityProximity: ScoredDimension;
  triggerStrength: ScoredDimension;
  evidenceGapRelevance: ScoredDimension;
  crossBorderPotential: ScoredDimension;
  contactability: ScoredDimension;
  sourceConfidence: ScoredDimension;
  freshness: ScoredDimension;
  priorityBand: PriorityBand;
  whyThisLead: string[];
  whyNow: string[];
  disqualifiers: string[];
  unresolvedQuestions: string[];
  nextActions: string[];
  provenance: SourceRef[];
}

export interface AssessmentInput {
  leadId: string;
  companyId: string;
  profile?: CompanyProfile;
  missionSectors: string[];
  missionGeographies: string[];
  matchedBuyerNames: string[]; // graph MATCHES/WORKED_FOR results
  matchedProjectNames: string[];
  openOpportunityCount: number; // opportunities matching company capability
  triggers: LeadTrigger[]; // ACTIVE (non-expired) only
  gapSignals: EvidenceGapSignal[];
  provenance: SourceRef[];
  now: string;
}

function dim(score: number, reason: string, evidence: string[], confidence: number, missing: string[] = []): ScoredDimension {
  return { score: Math.max(0, Math.min(1, score)), reason, evidence, confidence, missingEvidence: missing };
}

function overlap(a: string[], b: string[]): string[] {
  const bl = b.map((x) => x.toLowerCase());
  return a.filter((x) => bl.some((y) => y.includes(x.toLowerCase()) || x.toLowerCase().includes(y)));
}

export function assessLead(input: AssessmentInput): LeadAssessment {
  const p = input.profile;

  const icpEvidence = p
    ? [
        ...(p.services.length > 0 ? [`${p.services.length} service lines`] : []),
        ...(p.projectReferences.length > 0 ? [`${p.projectReferences.length} project references`] : []),
        ...(p.certifications.length > 0 ? [`${p.certifications.length} certifications (self-declared on site)`] : []),
      ]
    : [];
  const icpFit = p
    ? dim(
        (p.services.length > 0 ? 0.4 : 0) + (p.projectReferences.length > 0 ? 0.3 : 0) + (p.certifications.length > 0 ? 0.3 : 0),
        icpEvidence.length > 0
          ? `site-evidenced ICP signals: ${icpEvidence.join(", ")}`
          : "no ICP signals extracted from the site (services/references/certifications all absent)",
        icpEvidence,
        p.confidence,
        p.services.length === 0 ? ["service lines not visible on site"] : [],
      )
    : dim(0.1, "no enriched profile — ICP fit unassessable", [], 0.3, ["company site enrichment"]);

  const sectorHits = p ? overlap(p.sectors.concat(p.industries), input.missionSectors) : [];
  const sectorFit = p
    ? dim(
        sectorHits.length > 0 ? 0.6 + Math.min(0.4, sectorHits.length * 0.2) : 0.2,
        sectorHits.length > 0 ? `site-evidenced sectors overlap mission sectors: ${sectorHits.join(", ")}` : "no site-evidenced sector overlap with the mission",
        sectorHits,
        0.7,
        sectorHits.length === 0 ? [`sector evidence for [${input.missionSectors.join(", ")}]`] : [],
      )
    : dim(0.1, "no profile — sector fit unknown", [], 0.3, ["enrichment"]);

  const geoHits = p ? overlap(p.countriesServed.concat(p.offices), input.missionGeographies.concat(["UAE", "Abu Dhabi", "Dubai", "Saudi", "United Arab Emirates"])) : [];
  const geographyFit = p
    ? dim(
        geoHits.length > 0 ? 0.8 : 0.3,
        geoHits.length > 0 ? `operates in mission geographies: ${geoHits.join(", ")}` : "no explicit mission-geography presence found on site",
        geoHits,
        0.7,
        geoHits.length === 0 ? ["office/market evidence in mission geographies"] : [],
      )
    : dim(0.1, "no profile — geography unknown", [], 0.3, ["enrichment"]);

  const buyerFit = dim(
    input.matchedBuyerNames.length > 0 ? 0.6 + Math.min(0.4, input.matchedBuyerNames.length * 0.1) : 0.2,
    input.matchedBuyerNames.length > 0
      ? `graph links to mission-relevant buyers: ${input.matchedBuyerNames.slice(0, 5).join(", ")}`
      : "no evidenced buyer relationships in the graph yet",
    input.matchedBuyerNames.slice(0, 5),
    input.matchedBuyerNames.length > 0 ? 0.7 : 0.5,
    input.matchedBuyerNames.length === 0 ? ["award/registration/client evidence tying company to target buyers"] : [],
  );

  const projectFit = dim(
    input.matchedProjectNames.length > 0 ? 0.7 : 0.2,
    input.matchedProjectNames.length > 0
      ? `graph links to projects: ${input.matchedProjectNames.slice(0, 5).join(", ")}`
      : "no evidenced project relationships yet",
    input.matchedProjectNames.slice(0, 5),
    0.6,
    input.matchedProjectNames.length === 0 ? ["project references verified on buyer/official side"] : [],
  );

  const opportunityProximity = dim(
    input.openOpportunityCount > 0 ? Math.min(1, 0.5 + input.openOpportunityCount * 0.1) : 0.2,
    input.openOpportunityCount > 0
      ? `${input.openOpportunityCount} open opportunit${input.openOpportunityCount === 1 ? "y" : "ies"} plausibly matching capability`
      : "no open matched opportunities right now",
    [`openOpportunityCount=${input.openOpportunityCount}`],
    0.6,
  );

  const officialTriggers = input.triggers.filter((t) => t.sourceTier === "portal_sourced" || t.sourceTier === "document_sourced");
  const triggerStrength = dim(
    input.triggers.length === 0 ? 0.1 : officialTriggers.length > 0 ? 0.9 : 0.5,
    input.triggers.length === 0
      ? "no active (non-expired) triggers"
      : officialTriggers.length > 0
        ? `official-tier triggers active: ${officialTriggers.map((t) => t.triggerType).join(", ")}`
        : `secondary-tier triggers only: ${input.triggers.map((t) => t.triggerType).join(", ")} (verify officially)`,
    input.triggers.map((t) => t.triggerId).slice(0, 5),
    officialTriggers.length > 0 ? 0.85 : 0.55,
    officialTriggers.length === 0 && input.triggers.length > 0 ? ["official-source verification of the trigger"] : [],
  );

  const notFound = input.gapSignals.filter((g) => g.finding === "not_found_in_reviewed_sources" || g.finding === "weak");
  const evidenceGapRelevance = dim(
    // For VAULTRY relevance, gaps are OPPORTUNITY: capability + weak public evidence = high fit.
    p && notFound.length > 0 && icpFit.score >= 0.4 ? Math.min(1, 0.4 + notFound.length * 0.15) : 0.2,
    p && notFound.length > 0
      ? `capable company with ${notFound.length} public-evidence gap(s): ${notFound.map((g) => g.aspect).join(", ")} — exactly Vaultry's service surface`
      : "no assessed evidence gaps (either fully evidenced or not yet analysed)",
    notFound.map((g) => g.aspect),
    0.65,
    p ? [] : ["gap analysis requires enrichment"],
  );

  const crossBorderPotential = dim(
    p && p.countriesServed.length > 1 ? 0.6 : 0.3,
    p && p.countriesServed.length > 1 ? `multi-market presence: ${p.countriesServed.slice(0, 5).join(", ")}` : "single-market or unknown footprint",
    p?.countriesServed.slice(0, 5) ?? [],
    0.5,
  );

  const contacts = p?.publicContacts ?? [];
  const contactability = dim(
    contacts.length > 0 ? Math.min(1, 0.5 + contacts.length * 0.1) : 0.1,
    contacts.length > 0
      ? `${contacts.length} public contact route(s) on the company domain`
      : "no public contact route found — LinkedIn/domain lookup goes to HumanReviewQueue (no guessing)",
    contacts.slice(0, 3).map((c) => `${c.kind}:${c.role ?? "generic"}`),
    contacts.length > 0 ? 0.8 : 0.4,
    contacts.length === 0 ? ["public contact path (human-assisted)"] : [],
  );

  // Wording discipline (auditor round-1): portal/document tiers are "sourced",
  // but a company's OWN site is self-declared — never described as buyer-official.
  const buyerOfficialRefs = input.provenance.filter((r) => r.sourceTier === "portal_sourced").length;
  const sourcedRefs = input.provenance.filter((r) => r.sourceTier === "portal_sourced" || r.sourceTier === "document_sourced").length;
  // Calibration (auditor round-2): evidence resting ENTIRELY on company-
  // controlled sources caps at 0.6 — corroboration needs at least one
  // buyer-portal ref.
  const sourceConfidence = dim(
    input.provenance.length === 0
      ? 0
      : (sourcedRefs / input.provenance.length) * (buyerOfficialRefs > 0 ? 1 : 0.6),
    `${sourcedRefs}/${input.provenance.length} refs portal/document-sourced (${buyerOfficialRefs} buyer-portal; company-site refs are self-declared document tier${buyerOfficialRefs === 0 ? "; capped 0.6 — no independent buyer-side corroboration" : ""})`,
    [],
    0.9,
    buyerOfficialRefs === 0 ? ["buyer-portal corroboration of company claims"] : [],
  );

  const newest = input.provenance.map((r) => Date.parse(r.fetchedAt)).filter((n) => !Number.isNaN(n)).sort((a, b) => b - a)[0];
  const ageDays = newest ? (Date.parse(input.now) - newest) / 86400000 : Infinity;
  const freshness = dim(
    ageDays <= 7 ? 1 : ageDays <= 30 ? 0.8 : ageDays <= 90 ? 0.5 : 0.2,
    Number.isFinite(ageDays) ? `newest evidence is ${Math.round(ageDays)} day(s) old` : "no dated evidence",
    [],
    0.9,
  );

  // ── Priority band: deterministic RULES over dimensions (no fused score) ─────
  const disqualifiers: string[] = [];
  if (!p) disqualifiers.push("no enriched profile — identity/activity unverified");
  if (sourceConfidence.score === 0 && input.provenance.length === 0) disqualifiers.push("no provenance at all");
  if (contactability.score <= 0.1 && triggerStrength.score <= 0.1) disqualifiers.push("neither contactable nor timely");

  let band: PriorityBand;
  if (disqualifiers.length > 0 && !p) band = "reject";
  else if (icpFit.score >= 0.5 && geographyFit.score >= 0.5 && triggerStrength.score >= 0.5 && contactability.score >= 0.5 && sourceConfidence.score >= 0.5)
    band = "high";
  else if (icpFit.score >= 0.4 && (triggerStrength.score >= 0.5 || evidenceGapRelevance.score >= 0.5)) band = "medium";
  else if (icpFit.score >= 0.3) band = "watch";
  else band = "reject";
  // Any human-review-required gap or missing contact path caps high → human_review path
  if (band === "high" && (contacts.length === 0 || input.gapSignals.some((g) => g.humanReviewRequired))) band = "human_review";

  const whyNow = input.triggers.map(
    (t) => `${t.triggerType.replace(/_/g, " ")} (${t.eventDate ?? t.detectedAt.slice(0, 10)}, expires ${t.expiresAt.slice(0, 10)}): ${t.commercialImplication}`,
  );

  return {
    leadId: input.leadId,
    companyId: input.companyId,
    icpFit, sectorFit, geographyFit, buyerFit, projectFit, opportunityProximity,
    triggerStrength, evidenceGapRelevance, crossBorderPotential, contactability,
    sourceConfidence, freshness,
    priorityBand: band,
    // Only dimensions that actually scored may argue FOR the lead — a generic
    // ICP descriptor over thin evidence is exactly what the auditor rejects.
    whyThisLead: [
      ...(icpFit.score >= 0.5 ? [icpFit.reason] : []),
      ...(sectorFit.score >= 0.5 ? [sectorFit.reason] : []),
      ...(evidenceGapRelevance.score >= 0.4 ? [evidenceGapRelevance.reason] : []),
      ...(contactability.score >= 0.5 ? [contactability.reason] : []),
    ],
    whyNow,
    disqualifiers,
    unresolvedQuestions: [
      ...icpFit.missingEvidence, ...buyerFit.missingEvidence, ...triggerStrength.missingEvidence,
      ...contactability.missingEvidence,
    ].map((m) => `missing: ${m}`),
    nextActions: [
      ...(band === "high" || band === "human_review" ? ["operator review"] : []),
      ...(officialTriggers.length === 0 && input.triggers.length > 0 ? ["verify triggers on official sources"] : []),
      ...(contacts.length === 0 ? ["human-assisted public contact path lookup"] : []),
    ],
    provenance: input.provenance,
  };
}
