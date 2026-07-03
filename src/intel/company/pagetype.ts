/**
 * Company page-type classification (Phase 5 WS8). Deterministic scoring over URL
 * pattern, title/headings, nav labels and JSON-LD @type. Returns the best-scoring
 * type with the evidence that chose it, or "unknown" when nothing scores.
 */
export type CompanyPageType =
  | "homepage" | "about" | "services" | "products" | "industries" | "projects"
  | "clients" | "certifications" | "sustainability" | "hse_quality" | "locations"
  | "contact" | "leadership" | "careers" | "news" | "investor" | "capability_document"
  | "supplier_registration" | "legal" | "search" | "unknown";

interface Rule { type: CompanyPageType; url?: RegExp; text?: RegExp; weight: number; }

const RULES: Rule[] = [
  { type: "about", url: /\/(about|about-us|who-we-are|company|overview|profile)(\/|$)/i, text: /\b(about us|who we are|our (company|story|history)|overview)\b/i, weight: 3 },
  { type: "services", url: /\/(services|capabilities|what-we-do|solutions|expertise)(\/|$)/i, text: /\b(our services|capabilities|what we do|expertise)\b/i, weight: 3 },
  { type: "products", url: /\/(products?|catalog(ue)?|range|equipment)(\/|$)/i, text: /\b(our products|product range|catalogue)\b/i, weight: 3 },
  { type: "industries", url: /\/(industries|sectors|markets)(\/|$)/i, text: /\b(industries (we serve|served)|our sectors|markets served)\b/i, weight: 3 },
  { type: "projects", url: /\/(projects?|case-stud(y|ies)|portfolio|work|references)(\/|$)/i, text: /\b(our projects|case stud(y|ies)|portfolio|project references)\b/i, weight: 3 },
  { type: "clients", url: /\/(clients?|customers?|partners?)(\/|$)/i, text: /\b(our clients|our customers|trusted by)\b/i, weight: 2 },
  { type: "certifications", url: /\/(certification|accreditation|iso|quality|compliance)(\/|$)/i, text: /\b(certifications?|accreditations?|ISO \d+|quality management)\b/i, weight: 3 },
  { type: "sustainability", url: /\/(sustainab|esg|environment|csr)(\/|$)/i, text: /\b(sustainability|ESG|environmental|corporate social responsibility)\b/i, weight: 2 },
  { type: "hse_quality", url: /\/(hse|health-safety|hseq|qhse|safety)(\/|$)/i, text: /\b(health,? safety|HSE|QHSE|HSEQ)\b/i, weight: 2 },
  { type: "locations", url: /\/(locations?|offices?|where-we-are|global-presence)(\/|$)/i, text: /\b(our (offices|locations)|global presence|where we are)\b/i, weight: 2 },
  { type: "contact", url: /\/(contact|contact-us|get-in-touch|enquir(y|ies))(\/|$)/i, text: /\b(contact us|get in touch|send us a message|our address)\b/i, weight: 3 },
  { type: "leadership", url: /\/(leadership|team|management|our-people|board|executives?)(\/|$)/i, text: /\b(leadership team|our (team|people|management)|board of directors|executive team)\b/i, weight: 3 },
  { type: "careers", url: /\/(careers?|jobs|vacancies|work-with-us|join-us)(\/|$)/i, text: /\b(careers|current (vacancies|openings)|join our team)\b/i, weight: 2 },
  { type: "news", url: /\/(news|press|media|blog|insights?|updates?|newsroom)(\/|$)/i, text: /\b(latest news|press releases?|newsroom|media centre)\b/i, weight: 2 },
  { type: "investor", url: /\/(investor|shareholders?|financials?|annual-report)(\/|$)/i, text: /\b(investor relations|shareholders|annual report|financial results)\b/i, weight: 2 },
  { type: "supplier_registration", url: /\/(supplier|vendor|procurement)[-/]?(registration|register|portal|onboarding)?(\/|$)/i, text: /\b(supplier registration|vendor onboarding|register as a supplier|become a supplier)\b/i, weight: 3 },
  { type: "legal", url: /\/(privacy|terms|legal|cookie|disclaimer|sitemap)[a-z-]*(\/|$)/i, text: /\b(privacy policy|terms (of|and) (use|service|conditions)|cookie policy)\b/i, weight: 2 },
  { type: "search", url: /\/(search|results)(\/|\?|$)/i, text: /\bsearch results\b/i, weight: 2 },
];

export interface PageTypeResult {
  pageType: CompanyPageType;
  confidence: number;
  evidence: string;
  scores: Partial<Record<CompanyPageType, number>>;
}

export function classifyPageType(input: { url: string; title?: string; headings?: string[]; navLabels?: string[]; jsonLdTypes?: string[] }): PageTypeResult {
  let path = "/";
  try { path = new URL(input.url).pathname; } catch { /* keep default */ }
  const text = `${input.title ?? ""} ${(input.headings ?? []).join(" ")}`.slice(0, 2000);
  const scores: Partial<Record<CompanyPageType, number>> = {};
  let evidence = "";

  // Homepage: root path.
  if (path === "/" || path === "" || /^\/(index|home)(\.\w+)?$/i.test(path)) { scores.homepage = 5; evidence = "root path"; }

  for (const r of RULES) {
    let s = 0;
    if (r.url?.test(path)) { s += r.weight; }
    if (r.text?.test(text)) { s += Math.max(1, r.weight - 1); }
    if (s > 0) scores[r.type] = (scores[r.type] ?? 0) + s;
  }
  // JSON-LD signals.
  const ldTypes = (input.jsonLdTypes ?? []).map(t => t.toLowerCase());
  if (ldTypes.includes("aboutpage")) scores.about = (scores.about ?? 0) + 2;
  if (ldTypes.includes("contactpage")) scores.contact = (scores.contact ?? 0) + 2;
  if (ldTypes.some(t => t === "product")) scores.products = (scores.products ?? 0) + 2;

  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (!best) return { pageType: "unknown", confidence: 0, evidence: "", scores };
  const [type, score] = best as [CompanyPageType, number];
  if (!evidence) { const r = RULES.find(x => x.type === type); evidence = r?.url && r.url.test(path) ? `url:${path}` : `text-match`; }
  return { pageType: type, confidence: Math.min(1, score / 5), evidence, scores };
}
