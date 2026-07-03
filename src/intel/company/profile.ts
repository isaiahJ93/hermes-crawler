/**
 * Company profile + public-contact extraction (Phase 5 WS9/WS10). Aggregates
 * SemanticPages from a company's site into a canonical CompanyProfile with
 * field-level provenance. Only PUBLICLY-stated contacts are collected — private
 * emails are never guessed, and legal identity is never inferred from branding.
 */
import { createHash } from "node:crypto";
import { makeEvidence, ProvenanceStore } from "../provenance";
import type { SemanticPage, CompanyProfile, PublicContact, CompanyType, FieldEvidence } from "../types";
import { classifyPageType } from "./pagetype";

const ROLE_EMAIL = /^(sales|procurement|purchasing|tenders?|bids?|business|bd|info|contact|enquir(y|ies)|hello|admin|hr|careers)@/i;
const TYPE_KEYWORDS: [CompanyType, RegExp][] = [
  ["epc", /\bEPC\b|engineering,? procurement (and|&) construction/i],
  ["contractor", /\b(contractor|contracting|construction (company|firm)|civil works)\b/i],
  ["consultant", /\bconsultan(t|cy|ts)\b|advisory (services|firm)/i],
  ["manufacturer", /\bmanufactur(er|ing)\b|factory|production facility/i],
  ["distributor", /\bdistribut(or|ion)\b|authorized (dealer|reseller)/i],
  ["technology_vendor", /\b(software|technology|SaaS|platform) (provider|vendor|company)\b/i],
  ["logistics_provider", /\blogistics|freight|shipping|supply chain (solutions|services)\b/i],
  ["facilities_operator", /\bfacilit(y|ies) (management|operator)|FM services\b/i],
  ["utility", /\b(utility|utilities|water|electricity|power) (company|provider|authority)\b/i],
  ["professional_service_firm", /\b(law firm|accounting|audit|architects?|engineering consultants?)\b/i],
  ["supplier", /\bsupplier|vendor|we supply\b/i],
];

const rootDomain = (u: string): string => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

function orgFromJsonLd(pages: SemanticPage[]): { legalName?: string; sourceUrl?: string; linkedin?: string } {
  for (const p of pages) for (const o of p.jsonLd) {
    if (!o || typeof o !== "object") continue;
    const obj = o as Record<string, unknown>;
    if (/organization|corporation|localbusiness/i.test(String(obj["@type"] ?? "")) && typeof obj.name === "string") {
      const sameAs = Array.isArray(obj.sameAs) ? obj.sameAs.map(String) : typeof obj.sameAs === "string" ? [obj.sameAs] : [];
      return { legalName: obj.name.trim(), sourceUrl: p.sourceUrl, linkedin: sameAs.find(s => /linkedin\.com\/company/i.test(s)) };
    }
  }
  return {};
}

export interface ProfileInput {
  domain: string;
  pages: SemanticPage[]; // semantic pages from the company's own site
  crawlTimestamp: string;
}

export function buildCompanyProfile(input: ProfileInput): CompanyProfile {
  const store = new ProvenanceStore();
  const domain = rootDomain(input.domain);
  const companyId = createHash("sha256").update(domain).digest("hex").slice(0, 16);
  const allText = input.pages.map(p => p.typedBlocks.map(b => b.text).join(" ")).join("\n").slice(0, 200_000);

  const ev = (fieldPath: string, value: unknown, evidenceText: string, sourceUrl: string, extractor: string, confidence: number): FieldEvidence => {
    const e = makeEvidence({ fieldPath, value, sourceUrl, evidenceText, extractor, extractionRoute: "intel", crawlTimestamp: input.crawlTimestamp, confidence });
    store.add(e);
    return e;
  };

  // Legal name — ONLY from JSON-LD Organization (strong), never inferred from branding.
  const org = orgFromJsonLd(input.pages);
  if (org.legalName) ev("legalName", org.legalName, `jsonld Organization.name`, org.sourceUrl ?? input.domain, "jsonld", 0.95);

  // Company type — keyword evidence, best match wins.
  let companyType: CompanyType = "unknown";
  for (const [t, re] of TYPE_KEYWORDS) { const m = re.exec(allText); if (m) { companyType = t; ev("companyType", t, allText.slice(Math.max(0, m.index - 30), m.index + 60), input.domain, "regex:type", 0.6); break; } }

  // Public contacts (emails/phones/addresses/forms) with provenance.
  const contacts: PublicContact[] = [];
  const seenC = new Set<string>();
  for (const p of input.pages) for (const b of p.typedBlocks) {
    if (b.type === "contactBlock" && b.data?.email && typeof b.data.email === "string") {
      const email = b.data.email.toLowerCase();
      if (seenC.has(email) || email.split("@")[1]?.replace(/^www\./, "") !== domain) { if (!email.endsWith(domain)) continue; }
      if (seenC.has(email)) continue; seenC.add(email);
      const role = ROLE_EMAIL.test(email) ? (email.split("@")[0] ?? "general") : undefined;
      contacts.push({ kind: "email", value: email, role, evidenceText: b.rawEvidence, sourceUrl: p.sourceUrl, confidence: b.confidence });
      ev(`publicContacts[email:${email}]`, email, b.rawEvidence, p.sourceUrl, "regex:email", b.confidence);
    }
    if (b.type === "contactBlock" && b.data?.phone && typeof b.data.phone === "string") {
      const phone = b.data.phone; if (seenC.has(phone)) continue; seenC.add(phone);
      contacts.push({ kind: "phone", value: phone, evidenceText: b.rawEvidence, sourceUrl: p.sourceUrl, confidence: b.confidence });
    }
    if (b.type === "address") { contacts.push({ kind: "address", value: b.text, evidenceText: b.rawEvidence, sourceUrl: p.sourceUrl, confidence: b.confidence }); }
  }

  // Certifications, capability docs, leadership, services (from typed blocks).
  const certifications = [...new Set(input.pages.flatMap(p => p.typedBlocks.filter(b => b.type === "certification").map(b => b.text)))].slice(0, 40);
  for (const c of certifications) ev(`certifications[${c}]`, c, c, input.domain, "regex:certification", 0.75);
  const capabilityDocuments = [...new Set(input.pages.flatMap(p => p.typedBlocks.filter(b => b.type === "downloadableDocument").flatMap(b => b.links)))].filter(l => /capabilit|profile|brochure|statement|company/i.test(l)).slice(0, 20);
  const leadership = input.pages.flatMap(p => p.typedBlocks.filter(b => b.type === "personCard").map(b => ({ name: String(b.data?.name ?? b.text), role: b.data?.role ? String(b.data.role) : undefined, evidenceText: b.rawEvidence, sourceUrl: p.sourceUrl }))).slice(0, 50);
  const linkedin = org.linkedin ?? input.pages.flatMap(p => p.typedBlocks.flatMap(b => b.links)).find(l => /linkedin\.com\/company/i.test(l));

  // Services from services/capabilities pages (list blocks under a services heading).
  const services = new Set<string>();
  for (const p of input.pages) {
    const pt = classifyPageType({ url: p.sourceUrl, title: p.title, headings: p.sectionTree.map(s => s.heading ?? "") }).pageType;
    if (pt === "services") for (const b of p.typedBlocks) if (b.type === "list" && Array.isArray(b.data?.items)) for (const it of b.data.items as string[]) if (it.length < 80) services.add(it);
  }

  const materialFields = ["legalName", "companyType", ...certifications.map(c => `certifications[${c}]`)];
  const coverage = store.provenanceCoverage(materialFields);

  return {
    companyId,
    legalName: org.legalName ? store.resolve<string>("legalName") : undefined,
    tradingNames: [],
    domain,
    description: input.pages.find(p => p.metadata?.description)?.metadata?.description as string | undefined,
    companyType,
    industries: [],
    services: [...services].slice(0, 40),
    products: [],
    marketsServed: [],
    countriesServed: [],
    offices: input.pages.flatMap(p => p.typedBlocks.filter(b => b.type === "address").map(b => b.text)).slice(0, 20),
    publicContacts: contacts,
    socialProfiles: [...new Set(input.pages.flatMap(p => p.typedBlocks.flatMap(b => b.links)).filter(l => /(twitter|x\.com|facebook|instagram|youtube|linkedin)\.com/i.test(l)))].slice(0, 20),
    linkedinCompanyUrl: linkedin,
    leadership,
    certifications,
    policies: [],
    projectReferences: [],
    clientsMentioned: [],
    partnersMentioned: [],
    sectors: [],
    capabilityDocuments,
    recentNews: [],
    commercialSignals: [],
    provenance: store.allEvidence(),
    firstSeenAt: input.crawlTimestamp,
    lastSeenAt: input.crawlTimestamp,
    confidence: Math.round(coverage * 100) / 100,
  };
}
