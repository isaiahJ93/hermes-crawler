// Phase-4 Move 10 — portfolio intelligence.
//
// Portfolio-level views over the lead inventory. Every conclusion references the
// underlying leads, sources, time window, coverage and uncertainty — no opaque
// strategic recommendations.

import type { LeadType } from "./leadType";

export interface PortfolioLead {
  leadId: string;
  companyId: string;
  leadType: LeadType;
  sector?: string;
  geography?: string;
  buyerIds: string[];
  capabilityIds: string[];
  triggerTypes: string[];
  sourceFamilies: string[];
  lastConfirmedAt: string;
  operatorMinutes?: number;
  accepted?: boolean;
  nearMiss?: { reasons: string[] };
  humanReviewOpen?: boolean;
}

export interface PortfolioConclusion {
  question: string;
  answer: string;
  supportingLeadIds: string[];
  sources: string[];
  timeWindow: { from: string; to: string };
  coverageNote: string;
  uncertainty: string;
}

export interface PortfolioView {
  sectorDensity: Record<string, number>;
  geographyDensity: Record<string, number>;
  buyerActivity: Record<string, number>;
  leadTypeDistribution: Record<string, number>;
  triggerDistribution: Record<string, number>;
  capabilityDemand: Record<string, number>;
  supplierConcentration: Array<{ companyId: string; buyerCount: number }>;
  highYieldSourceFamilies: Array<{ family: string; acceptedLeads: number }>;
  staleLeadInventory: string[];
  nearMissBacklog: number;
  humanReviewBacklog: number;
  operatorMinutes: number;
  acceptedLeadYield: number;
  conclusions: PortfolioConclusion[];
}

const STALE_DAYS = 120;

function count<T>(items: T[], key: (t: T) => string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) {
    const k = key(i);
    if (k) out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

export function buildPortfolio(leads: PortfolioLead[], window: { from: string; to: string }, now: string): PortfolioView {
  const sources = [...new Set(leads.flatMap((l) => l.sourceFamilies))];
  const capabilityDemand: Record<string, number> = {};
  for (const l of leads) for (const c of l.capabilityIds) capabilityDemand[c] = (capabilityDemand[c] ?? 0) + 1;
  const triggerDistribution: Record<string, number> = {};
  for (const l of leads) for (const t of l.triggerTypes) triggerDistribution[t] = (triggerDistribution[t] ?? 0) + 1;

  // Supplier concentration: companies touching multiple buyer ecosystems.
  const companyBuyers = new Map<string, Set<string>>();
  for (const l of leads) {
    if (!companyBuyers.has(l.companyId)) companyBuyers.set(l.companyId, new Set());
    for (const b of l.buyerIds) companyBuyers.get(l.companyId)!.add(b);
  }
  const supplierConcentration = [...companyBuyers.entries()]
    .map(([companyId, bs]) => ({ companyId, buyerCount: bs.size }))
    .filter((x) => x.buyerCount >= 2)
    .sort((a, b) => b.buyerCount - a.buyerCount);

  // High-yield source families (by accepted leads).
  const familyAccepted = new Map<string, number>();
  for (const l of leads) if (l.accepted) for (const f of l.sourceFamilies) familyAccepted.set(f, (familyAccepted.get(f) ?? 0) + 1);
  const highYieldSourceFamilies = [...familyAccepted.entries()].map(([family, acceptedLeads]) => ({ family, acceptedLeads })).sort((a, b) => b.acceptedLeads - a.acceptedLeads);

  const staleCutoff = Date.parse(now) - STALE_DAYS * 86400000;
  const staleLeadInventory = leads.filter((l) => Date.parse(l.lastConfirmedAt) < staleCutoff).map((l) => l.leadId);

  // Evidence-backed conclusions.
  const sectorDensity = count(leads, (l) => l.sector);
  const buyerActivity: Record<string, number> = {};
  for (const l of leads) for (const b of l.buyerIds) buyerActivity[b] = (buyerActivity[b] ?? 0) + 1;

  const conclusions: PortfolioConclusion[] = [];
  const topSector = Object.entries(sectorDensity).sort((a, b) => b[1] - a[1])[0];
  if (topSector) {
    const supporting = leads.filter((l) => l.sector === topSector[0]).map((l) => l.leadId);
    conclusions.push({
      question: "Which sector currently shows the strongest lead density?",
      answer: `${topSector[0]} with ${topSector[1]} leads`,
      supportingLeadIds: supporting, sources, timeWindow: window,
      coverageNote: `over ${leads.length} leads in window`,
      uncertainty: "reflects sources actually run in this window, not total market",
    });
  }
  // Buyers with activity but weak supplier coverage.
  const weakCoverage = Object.entries(buyerActivity).filter(([b]) => (companyBuyers.size > 0) && [...companyBuyers.values()].filter((s) => s.has(b)).length <= 1);
  if (weakCoverage.length > 0) {
    conclusions.push({
      question: "Which buyers have activity but weak supplier coverage?",
      answer: weakCoverage.map(([b]) => b).slice(0, 5).join(", "),
      supportingLeadIds: leads.filter((l) => weakCoverage.some(([b]) => l.buyerIds.includes(b))).map((l) => l.leadId),
      sources, timeWindow: window, coverageNote: "buyer touched by ≤1 candidate company", uncertainty: "under-coverage may reflect source gaps, not real scarcity",
    });
  }

  return {
    sectorDensity,
    geographyDensity: count(leads, (l) => l.geography),
    buyerActivity,
    leadTypeDistribution: count(leads, (l) => l.leadType),
    triggerDistribution,
    capabilityDemand,
    supplierConcentration,
    highYieldSourceFamilies,
    staleLeadInventory,
    nearMissBacklog: leads.filter((l) => l.nearMiss).length,
    humanReviewBacklog: leads.filter((l) => l.humanReviewOpen).length,
    operatorMinutes: leads.reduce((a, l) => a + (l.operatorMinutes ?? 0), 0),
    acceptedLeadYield: leads.filter((l) => l.accepted).length,
    conclusions,
  };
}
