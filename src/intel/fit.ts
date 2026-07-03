/**
 * Commercial-fit signals (Phase 5 WS11). Produces EXPLAINABLE per-signal inputs —
 * each with its value, the evidence behind it, and confidence — plus a final
 * priority band. NOT an opaque score, and an LLM never invents a missing fact:
 * absent evidence yields a "gap", not a fabricated value.
 */
import type { CompanyProfile, CommercialSignal } from "./types";

export interface FitCriteria {
  targetCountries?: string[]; // e.g. ["AE","SA","QA"]
  targetSectors?: string[];
  requiredServices?: string[];
  requiredCertifications?: string[];
}

export interface FitResult {
  scoringVersion: string;
  signals: CommercialSignal[];
  gaps: string[]; // fields with no evidence (explicit, not guessed)
  priorityBand: "high" | "medium" | "low" | "unscored";
  rationale: string;
}

const SCORING_VERSION = "fit-v1";

const hay = (p: CompanyProfile): string =>
  [p.description, ...(p.services ?? []), ...(p.sectors ?? []), ...(p.industries ?? []), ...(p.certifications ?? []), ...(p.countriesServed ?? []), ...(p.marketsServed ?? []), p.headquarters, ...(p.offices ?? [])]
    .filter(Boolean).join(" ").toLowerCase();

export function computeFit(profile: CompanyProfile, criteria: FitCriteria): FitResult {
  const signals: CommercialSignal[] = [];
  const gaps: string[] = [];
  const text = hay(profile);
  const ev = (text: string, sourceUrl: string) => [{ text, sourceUrl }];

  const geoContacts = profile.publicContacts.filter(c => c.kind === "address");
  // Geography.
  if (criteria.targetCountries?.length) {
    const hits = criteria.targetCountries.filter(c => text.includes(c.toLowerCase()) || geoContacts.some(g => g.value.toLowerCase().includes(c.toLowerCase())));
    if (hits.length) signals.push({ signal: "target_geography", value: hits.join(","), evidence: ev(`matched ${hits.join(", ")}`, profile.domain), confidence: 0.7 });
    else gaps.push("target_geography");
  }
  // Sector.
  if (criteria.targetSectors?.length) {
    const hits = criteria.targetSectors.filter(s => text.includes(s.toLowerCase()));
    if (hits.length) signals.push({ signal: "relevant_industry", value: hits.join(","), evidence: ev(hits.join(", "), profile.domain), confidence: 0.65 });
    else gaps.push("relevant_industry");
  }
  // Services alignment.
  if (criteria.requiredServices?.length) {
    const hits = criteria.requiredServices.filter(s => text.includes(s.toLowerCase()));
    signals.push({ signal: "services_aligned", value: hits.length, evidence: hits.map(h => ({ text: h, sourceUrl: profile.domain })), confidence: hits.length ? 0.7 : 0.3 });
    if (!hits.length) gaps.push("services_aligned");
  }
  // Certifications.
  if (criteria.requiredCertifications?.length) {
    const hits = criteria.requiredCertifications.filter(c => profile.certifications.some(pc => pc.toLowerCase().includes(c.toLowerCase())));
    if (hits.length) signals.push({ signal: "certifications", value: hits.join(","), evidence: ev(hits.join(", "), profile.domain), confidence: 0.8 });
    else gaps.push("certifications");
  }
  // Contactability (a lead you can reach is worth more).
  const reachable = profile.publicContacts.some(c => c.kind === "email" || c.kind === "contact_form");
  signals.push({ signal: "contactability", value: reachable, evidence: reachable ? ev("public business contact present", profile.domain) : [], confidence: reachable ? 0.9 : 0.4 });
  if (!reachable) gaps.push("contactability");
  // Capability document availability.
  if (profile.capabilityDocuments.length) signals.push({ signal: "capability_document", value: profile.capabilityDocuments.length, evidence: profile.capabilityDocuments.map(d => ({ text: d, sourceUrl: d })), confidence: 0.85 });
  else gaps.push("capability_document");
  // Project evidence.
  if (profile.projectReferences.length) signals.push({ signal: "project_history", value: profile.projectReferences.length, evidence: profile.projectReferences.slice(0, 5).map(p => ({ text: p, sourceUrl: profile.domain })), confidence: 0.7 });
  else gaps.push("project_history");
  // Source freshness.
  signals.push({ signal: "source_freshness", value: profile.lastSeenAt, evidence: ev(`crawled ${profile.lastSeenAt}`, profile.domain), confidence: 0.6 });

  // Priority band from positive signals vs gaps — transparent, not opaque.
  const positive = signals.filter(s => (typeof s.value === "boolean" ? s.value : typeof s.value === "number" ? s.value > 0 : !!s.value)).length;
  const band: FitResult["priorityBand"] = positive === 0 ? "unscored" : positive >= 5 && gaps.length <= 2 ? "high" : positive >= 3 ? "medium" : "low";

  return {
    scoringVersion: SCORING_VERSION,
    signals,
    gaps,
    priorityBand: band,
    rationale: `${positive} positive signals, ${gaps.length} evidence gaps → ${band}`,
  };
}
