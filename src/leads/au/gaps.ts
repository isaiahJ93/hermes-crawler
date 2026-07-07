// Australian evidence-gap overlay (Phase D — see
// docs/AUSTRALIAN_BUYER_OPPORTUNITY_AUDIT.md + the mission's Phase-D catalogue).
//
// Produces the SAME EvidenceGapSignal shape and the SAME discipline as the
// shared analyser: findings are "not found in the reviewed sources" with the
// searched coverage recorded — NEVER "the company does not possess X" — and
// every finding is externalUse: operator_confirmation_required until the
// operator confirms it. Selected by jurisdiction; Gulf missions never call it.

import type { SourceRef } from "../../contracts/types";
import type { CompanyProfile } from "../../intel/types";
import { dedupeCertifications, type EvidenceGapSignal, type GapAspect } from "../engines/gaps";

interface AuAspectDef {
  aspect: GapAspect;
  label: string;
  pattern: RegExp;
  evidencedStatement: (hits: string[]) => string;
  notFoundStatement: string;
  uncertainty: string;
}

// The Australian evidence catalogue. Patterns detect PUBLIC evidence on the
// company's own site; registers (ABR/ASIC/OFSC/Supply Nation) are separate
// sources and their non-consultation is stated in the coverage line.
const AU_ASPECTS: AuAspectDef[] = [
  {
    aspect: "abn_acn_registration", label: "ABN/ACN",
    pattern: /\babn\b\s*:?\s*\d{2}[ .]?\d{3}[ .]?\d{3}[ .]?\d{3}|\bacn\b\s*:?\s*\d{3}[ .]?\d{3}[ .]?\d{3}/i,
    evidencedStatement: (h) => `ABN/ACN published on the company site: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No ABN or ACN was found across the reviewed sources.",
    uncertainty: "the ABR/ASIC registers were not searched; a published number is self-declared until register-verified",
  },
  {
    aspect: "licences", label: "Licences",
    pattern: /\blicen[cs]e(?:d| number| no\.?)?\b|\bcontractor licen[cs]e\b|\baccredit(?:ed|ation)\b/i,
    evidencedStatement: (h) => `Licence/accreditation references visible: ${h.slice(0, 3).join("; ")}.`,
    notFoundStatement: "No licence or accreditation references (including state contractor licences) were found across the reviewed sources.",
    uncertainty: "state licensing registers were not searched; licence classes/expiry not verified",
  },
  {
    aspect: "insurances", label: "Insurances",
    pattern: /\bworkers'? compensation\b|\bpublic liability\b|\bprofessional indemnity\b|\bproduct liability\b|\bmotor vehicle insurance\b|\bcertificate of currency\b/i,
    evidencedStatement: (h) => `Insurance evidence visible: ${h.slice(0, 3).join("; ")}.`,
    notFoundStatement: "No public insurance evidence (workers compensation, public liability, professional indemnity, product liability, motor vehicle) was found across the reviewed sources.",
    uncertainty: "certificates of currency are rarely published; public absence is weak evidence",
  },
  {
    aspect: "whs_management", label: "WHS",
    pattern: /\bwhs\b|\bwork health and safety\b|\bohs\b|\bsafety management system\b|\biso\s*45001\b|\bas\/?nzs\s*4801\b/i,
    evidencedStatement: (h) => `WHS evidence visible: ${h.slice(0, 3).join("; ")}.`,
    notFoundStatement: "No public WHS management-system evidence was found across the reviewed sources.",
    uncertainty: "WHS systems are often internal; public absence is weak evidence",
  },
  {
    aspect: "management_systems", label: "EMS/QMS",
    pattern: /\biso\s*14001\b|\biso\s*9001\b|\benvironmental management system\b|\bquality management system\b|\bintegrated management system\b/i,
    evidencedStatement: (h) => `Management-system evidence visible: ${h.slice(0, 3).join("; ")}.`,
    notFoundStatement: "No public EMS/QMS certification evidence (ISO 14001 / ISO 9001) was found across the reviewed sources.",
    uncertainty: "certificate validity/expiry not verified against an issuer register",
  },
  {
    aspect: "modern_slavery", label: "Modern Slavery",
    pattern: /\bmodern slavery statement\b|\bmodern slavery act\b/i,
    evidencedStatement: (h) => `Modern Slavery statement referenced: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No Modern Slavery statement was found across the reviewed sources.",
    uncertainty: "the Modern Slavery Statements Register was not searched; below-threshold entities have no obligation — absence is NOT non-compliance",
  },
  {
    aspect: "aip_local_content", label: "AIP/local content",
    pattern: /\baustralian industry participation\b|\bAIP plan\b|\blocal content\b|\blocal industry participation\b/i,
    evidencedStatement: (h) => `Local-content/AIP positioning visible: ${h.slice(0, 3).join("; ")}.`,
    notFoundStatement: "No Australian Industry Participation / local-content positioning was found across the reviewed sources.",
    uncertainty: "AIP obligations are project-specific; absence on the site says little",
  },
  {
    aspect: "construction_accreditation", label: "OFSC/FSC",
    pattern: /\boffice of the federal safety commissioner\b|\bofsc\b|\bfsc accreditation\b|\bfederal safety accredit/i,
    evidencedStatement: (h) => `Construction accreditation references visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No OFSC/FSC accreditation references were found across the reviewed sources.",
    uncertainty: "the OFSC accredited-company register was not searched",
  },
  {
    aspect: "rail_industry_access", label: "RIW",
    pattern: /\brail industry worker\b|\briw\b|\brail safety accredit/i,
    evidencedStatement: (h) => `Rail-industry access references visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No rail-industry worker (RIW) or rail-safety references were found across the reviewed sources.",
    uncertainty: "only relevant for rail-scope work; not a general gap",
  },
  {
    aspect: "financial_capacity", label: "Financial capacity",
    pattern: /\bannual report\b|\bfinancial statements?\b|\basx\b|\baudited accounts\b/i,
    evidencedStatement: (h) => `Financial-capacity signals visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No public financial-capacity evidence was found across the reviewed sources.",
    uncertainty: "private companies rarely publish accounts; public absence is weak evidence",
  },
  {
    aspect: "safety_performance", label: "Safety metrics",
    pattern: /\btrifr\b|\bltifr\b|\blost time injury\b|\bsafety performance\b/i,
    evidencedStatement: (h) => `Safety-performance metrics visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No public safety-performance metrics (TRIFR/LTIFR) were found across the reviewed sources.",
    uncertainty: "metrics are often in tender submissions only",
  },
  {
    aspect: "environmental_performance", label: "Environmental",
    pattern: /\benvironmental (?:policy|performance|approval)\b|\bepbc\b|\bepa licen[cs]e\b/i,
    evidencedStatement: (h) => `Environmental-performance references visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No public environmental-performance evidence was found across the reviewed sources.",
    uncertainty: "regulator registers were not searched",
  },
  {
    aspect: "social_procurement", label: "Social procurement",
    pattern: /\bsocial procurement\b|\bsocial enterprise\b|\bgender equality\b|\bworkplace gender equality\b|\bwgea\b/i,
    evidencedStatement: (h) => `Social-procurement/gender-equity references visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No public social-procurement or gender-equity evidence (incl. WGEA) was found across the reviewed sources.",
    uncertainty: "WGEA reporting applies to 100+ employee employers only; absence is not non-compliance",
  },
  {
    aspect: "cyber_data_sovereignty", label: "Cyber/data",
    pattern: /\bessential eight\b|\biso\s*27001\b|\birap\b|\bdata sovereignty\b|\bcyber ?security\b/i,
    evidencedStatement: (h) => `Cyber/data-sovereignty references visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No public cybersecurity or data-sovereignty evidence was found across the reviewed sources.",
    uncertainty: "security postures are usually private; public absence is weak evidence",
  },
  {
    aspect: "defence_security", label: "DISP",
    pattern: /\bdisp\b|\bdefence industry security program\b|\bsecurity clearance\b/i,
    evidencedStatement: (h) => `Defence-security references visible: ${h.slice(0, 2).join("; ")}.`,
    notFoundStatement: "No public defence-security (DISP/clearance) references were found across the reviewed sources.",
    uncertainty: "DISP membership is often unpublished; only relevant for defence scope",
  },
];

/** Australian evidence-gap analysis over a company profile. Same output shape
 *  and the same non-assertion discipline as the shared analyser. The
 *  indigenous_procurement_status aspect is handled by src/leads/au/indigenous.ts
 *  (claim classes + non-inference gates), NOT by pattern matching here. */
export function analyseAuEvidenceGaps(
  profile: CompanyProfile,
  reviewedSections: string[],
  now: string,
): EvidenceGapSignal[] {
  const coverage = [
    `company site (${profile.domain}): sections reviewed = [${reviewedSections.join(", ") || "none"}]`,
    "note: ABR/ASIC/OFSC/Supply Nation and state licensing registers NOT searched unless listed",
  ];
  const siteRef: SourceRef = {
    sourceUrl: `https://${profile.domain}`,
    retrievalTier: "headless_fetch",
    sourceTier: "document_sourced",
    fetchedAt: now,
  };
  const haystack: string[] = dedupeCertifications([
    ...profile.certifications,
    ...profile.policies,
    ...profile.commercialSignals.map((s) => String(s.value)),
    ...profile.capabilityDocuments,
  ]);

  return AU_ASPECTS.map((def) => {
    const hits = haystack.filter((v) => def.pattern.test(v));
    const found = hits.length > 0;
    return {
      aspect: def.aspect,
      finding: found ? "publicly_evidenced" : "not_found_in_reviewed_sources",
      statement: found ? def.evidencedStatement(hits) : def.notFoundStatement,
      evidenceFound: hits.slice(0, 5),
      searchedCoverage: coverage,
      uncertainty: def.uncertainty,
      confidence: found ? 0.8 : 0.55,
      humanReviewRequired: false,
      provenance: [siteRef],
      externalUse: "operator_confirmation_required",
      dateChecked: now,
    } satisfies EvidenceGapSignal;
  });
}
