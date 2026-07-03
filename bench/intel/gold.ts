/**
 * Frozen intelligence evaluation gold set (Phase 5, steps 13-14). Small, labeled,
 * deterministic fixtures (no network) that exercise the success-bar metrics:
 * page-type accuracy, canonical resolution, duplicate/syndication P/R, company
 * field recall, contact precision, and the 0-fabricated-fields invariant.
 *
 * Kept intentionally offline + frozen; expand with live 30-publisher / 50-company
 * corpora in the measurement phase (documented as remaining scope).
 */

export interface PageTypeCase { url: string; title?: string; headings?: string[]; expected: string; }
export const GOLD_PAGETYPES: PageTypeCase[] = [
  { url: "https://acme.com/", expected: "homepage" },
  { url: "https://acme.com/about-us", title: "About Us", expected: "about" },
  { url: "https://acme.com/what-we-do", headings: ["Our Services"], expected: "services" },
  { url: "https://acme.com/projects/tower", headings: ["Case Studies"], expected: "projects" },
  { url: "https://acme.com/certifications", headings: ["ISO 9001"], expected: "certifications" },
  { url: "https://acme.com/contact-us", expected: "contact" },
  { url: "https://acme.com/our-team", headings: ["Leadership Team"], expected: "leadership" },
  { url: "https://acme.com/supplier-registration", expected: "supplier_registration" },
  { url: "https://acme.com/privacy-policy", expected: "legal" },
  { url: "https://acme.com/news/press-release-1", headings: ["Newsroom"], expected: "news" },
];

export interface CanonicalCase { html: string; sourceUrl: string; expected: string; }
export const GOLD_CANONICAL: CanonicalCase[] = [
  { html: `<link rel="canonical" href="https://p.com/story-1">`, sourceUrl: "https://p.com/story-1?utm_source=rss", expected: "https://p.com/story-1" },
  { html: `<meta property="og:url" content="https://p.com/story-2">`, sourceUrl: "https://amp.p.com/story-2/amp", expected: "https://p.com/story-2" },
  { html: `<script type="application/ld+json">{"@type":"NewsArticle","mainEntityOfPage":"https://p.com/story-3"}</script>`, sourceUrl: "https://p.com/story-3?ref=twitter", expected: "https://p.com/story-3" },
  { html: `<link rel="canonical" href="/story-4"><meta property="og:url" content="https://p.com/wrong">`, sourceUrl: "https://p.com/story-4", expected: "https://p.com/story-4" },
];

/** Company field-recall gold: HTML pages + the fields a human confirmed present. */
export interface CompanyCase {
  domain: string;
  pages: { url: string; html: string }[];
  expect: { legalName?: string; companyType?: string; certifications?: string[]; publicEmails?: string[]; linkedin?: boolean };
  mustNotContain?: { emails?: string[] }; // e.g. private emails that must never appear
}
export const GOLD_COMPANIES: CompanyCase[] = [
  {
    domain: "gulfbuild.example",
    pages: [
      { url: "https://gulfbuild.example/", html: `<html><head><script type="application/ld+json">{"@type":"Organization","name":"Gulf Build Contracting LLC","sameAs":["https://www.linkedin.com/company/gulfbuild"]}</script></head><body><main><p>Gulf Build is an EPC contractor delivering engineering, procurement and construction across the UAE and Saudi Arabia. We are ISO 9001 and ISO 45001 certified.</p></main></body></html>` },
      { url: "https://gulfbuild.example/contact", html: `<body><main><h1>Contact Us</h1><p>Email tenders@gulfbuild.example or info@gulfbuild.example. Personal: owner.private@gmail.com</p></main></body>` },
    ],
    expect: { legalName: "Gulf Build Contracting LLC", companyType: "epc", certifications: ["ISO 9001", "ISO 45001"], publicEmails: ["tenders@gulfbuild.example", "info@gulfbuild.example"], linkedin: true },
    mustNotContain: { emails: ["owner.private@gmail.com"] },
  },
  {
    domain: "desertlogistics.example",
    pages: [
      { url: "https://desertlogistics.example/", html: `<html><head><script type="application/ld+json">{"@type":"Organization","name":"Desert Logistics Co"}</script></head><body><main><p>Desert Logistics provides freight, shipping and supply chain services throughout the GCC.</p></main></body></html>` },
    ],
    expect: { legalName: "Desert Logistics Co", companyType: "logistics_provider" },
  },
];

/** Duplicate/syndication gold: labeled article groups. */
export interface ClusterCase {
  articles: { id: string; publisherDomain: string; headline: string; body: string; canonical?: string }[];
  expectedDuplicatePairs: [string, string][];
  expectedSyndicationGroups: string[][];
}
const wire = "The federal authority today awarded a landmark contract for the construction of a new desalination plant on the coast. ".repeat(6);
export const GOLD_CLUSTERS: ClusterCase[] = [
  {
    articles: [
      { id: "a1", publisherDomain: "gulfnews.example", headline: "Desalination contract awarded", body: wire, canonical: "https://gulfnews.example/desal" },
      { id: "a1dup", publisherDomain: "gulfnews.example", headline: "Desalination contract awarded", body: wire, canonical: "https://gulfnews.example/desal" },
      { id: "a2", publisherDomain: "thenational.example", headline: "New desalination plant contract", body: wire },
      { id: "a3", publisherDomain: "arabianbiz.example", headline: "Coastal desalination deal signed", body: wire },
      { id: "unrelated", publisherDomain: "sports.example", headline: "Local team wins final", body: "The home side clinched the championship in a dramatic penalty shootout on Saturday evening." },
    ],
    expectedDuplicatePairs: [["a1", "a1dup"]],
    expectedSyndicationGroups: [["a1", "a2", "a3"]], // one rep of the dup group + the two syndicators
  },
];
