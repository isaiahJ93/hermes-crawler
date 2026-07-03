/**
 * Intelligence-layer benchmark (Phase 5, step 14). Runs the frozen gold set and
 * reports the success-bar metrics, including the 0-fabricated-fields invariant
 * (every extracted material field must trace to evidence). Deterministic, offline.
 *
 *   npm run intel:bench
 */
import { classifyPageType } from "../src/intel/company/pagetype";
import { resolveCanonical } from "../src/intel/news/article";
import { buildCompanyProfile } from "../src/intel/company/profile";
import { extractSemanticPage } from "../src/intel/semantic";
import { clusterStories } from "../src/intel/news/cluster";
import { load } from "cheerio";
import { createHash } from "node:crypto";
import type { NewsArticle } from "../src/intel/types";
import { GOLD_PAGETYPES, GOLD_CANONICAL, GOLD_COMPANIES, GOLD_CLUSTERS } from "../bench/intel/gold";

const TS = "2026-07-03T00:00:00Z";
const pct = (n: number, d: number) => (d === 0 ? 100 : Math.round((n / d) * 1000) / 10);

function benchPageTypes() {
  let ok = 0;
  for (const c of GOLD_PAGETYPES) if (classifyPageType({ url: c.url, title: c.title, headings: c.headings }).pageType === c.expected) ok++;
  return { metric: "page-type accuracy", value: pct(ok, GOLD_PAGETYPES.length), n: GOLD_PAGETYPES.length, ok };
}

function benchCanonical() {
  let ok = 0;
  for (const c of GOLD_CANONICAL) {
    const $ = load(c.html);
    const ld: Record<string, unknown>[] = [];
    $('script[type="application/ld+json"]').each((_, s) => { try { ld.push(JSON.parse($(s).contents().text())); } catch { /* */ } });
    if (resolveCanonical($, ld, c.sourceUrl).canonicalUrl === c.expected) ok++;
  }
  return { metric: "canonical resolution", value: pct(ok, GOLD_CANONICAL.length), n: GOLD_CANONICAL.length, ok };
}

function benchCompanies() {
  let fieldOk = 0, fieldTotal = 0, contactTP = 0, contactFP = 0, fabricated = 0, provCovered = 0, provTotal = 0;
  for (const c of GOLD_COMPANIES) {
    const pages = c.pages.map(p => extractSemanticPage({ html: p.html, sourceUrl: p.url, crawlTimestamp: TS, extractionRoute: "fetch" }));
    const profile = buildCompanyProfile({ domain: c.domain, pages, crawlTimestamp: TS });
    const check = (present: boolean) => { fieldTotal++; if (present) fieldOk++; };
    if (c.expect.legalName !== undefined) check(profile.legalName?.value === c.expect.legalName);
    if (c.expect.companyType !== undefined) check(profile.companyType === c.expect.companyType);
    if (c.expect.certifications) for (const cert of c.expect.certifications) check(profile.certifications.includes(cert));
    if (c.expect.linkedin) check(!!profile.linkedinCompanyUrl);
    const emails = profile.publicContacts.filter(x => x.kind === "email").map(x => x.value);
    if (c.expect.publicEmails) for (const e of c.expect.publicEmails) check(emails.includes(e));
    // Contact precision: every extracted email should be a real public one (TP), none forbidden (FP).
    for (const e of emails) { if (c.mustNotContain?.emails?.includes(e)) contactFP++; else contactTP++; }
    // Fabrication: every material profile field must have provenance evidence.
    const material: [string, unknown][] = [["legalName", profile.legalName?.value], ["companyType", profile.companyType === "unknown" ? undefined : profile.companyType]];
    for (const [f, v] of material) { if (v === undefined) continue; provTotal++; const has = profile.provenance.some(p => p.fieldPath === f); if (has) provCovered++; else fabricated++; }
    for (const cert of profile.certifications) { provTotal++; const has = profile.provenance.some(p => p.fieldPath === `certifications[${cert}]`); if (has) provCovered++; else fabricated++; }
  }
  return {
    fieldRecall: { metric: "company field recall", value: pct(fieldOk, fieldTotal), n: fieldTotal, ok: fieldOk },
    contactPrecision: { metric: "contact precision", value: pct(contactTP, contactTP + contactFP), n: contactTP + contactFP, ok: contactTP },
    provenance: { metric: "provenance coverage", value: pct(provCovered, provTotal), n: provTotal, ok: provCovered },
    fabricated: { metric: "fabricated fields", value: fabricated, n: provTotal },
  };
}

function mkArticle(a: { id: string; publisherDomain: string; headline: string; body: string; canonical?: string }): NewsArticle {
  return { articleId: a.id, canonicalUrl: a.canonical, publisherDomain: a.publisherDomain, headline: a.headline, articleBody: a.body, contentHash: createHash("sha256").update(a.body).digest("hex").slice(0, 32), authors: [], sections: [], categories: [], tags: [], entities: [], locations: [], organisations: [], people: [], products: [], projects: [], events: [], outboundLinks: [], citedSources: [], images: [], paywallStatus: "fully_public", consentStatus: "none", extractionConfidence: 1, provenance: [], sourceVariants: [], firstSeenAt: TS, lastSeenAt: TS, version: 1, publishedCandidates: [], updatedCandidates: [] };
}

function benchClusters() {
  let dupTP = 0, dupFN = 0, synTP = 0, synFN = 0, wrongMerges = 0;
  for (const c of GOLD_CLUSTERS) {
    const clusters = clusterStories({ articles: c.articles.map(mkArticle) });
    const dupClusters = clusters.filter(x => x.clusterType === "duplicate").map(x => new Set(x.articleIds));
    const synClusters = clusters.filter(x => x.clusterType === "syndicated").map(x => new Set(x.articleIds));
    for (const [x, y] of c.expectedDuplicatePairs) { if (dupClusters.some(s => s.has(x) && s.has(y))) dupTP++; else dupFN++; }
    for (const g of c.expectedSyndicationGroups) { if (synClusters.some(s => g.every(id => s.has(id) || dupClusters.some(d => d.has(id))))) synTP++; else synFN++; }
    // A wrong merge: the unrelated story pulled into any cluster.
    if (clusters.some(x => x.articleIds.includes("unrelated"))) wrongMerges++;
  }
  return {
    dup: { metric: "duplicate recall", value: pct(dupTP, dupTP + dupFN), n: dupTP + dupFN, ok: dupTP },
    syn: { metric: "syndication recall", value: pct(synTP, synTP + synFN), n: synTP + synFN, ok: synTP },
    wrongMerges: { metric: "wrong topic merges", value: wrongMerges },
  };
}

function main() {
  console.log("\n=== Hermes Intelligence Benchmark (frozen gold, offline) ===\n");
  const rows: { metric: string; value: number; n?: number; ok?: number }[] = [];
  rows.push(benchPageTypes());
  rows.push(benchCanonical());
  const co = benchCompanies();
  rows.push(co.fieldRecall, co.contactPrecision, co.provenance, co.fabricated);
  const cl = benchClusters();
  rows.push(cl.dup, cl.syn, cl.wrongMerges);
  for (const r of rows) {
    const unit = r.metric === "fabricated fields" || r.metric === "wrong topic merges" ? "" : "%";
    const detail = r.n !== undefined ? `  (${r.ok ?? r.value}/${r.n})` : "";
    console.log(`  ${r.metric.padEnd(24)} ${String(r.value).padStart(6)}${unit}${detail}`);
  }
  const fabricated = (co.fabricated.value as number) + (cl.wrongMerges.value as number);
  console.log(`\n  INVARIANT — fabricated fields + wrong merges: ${fabricated} (must be 0)`);
  console.log(fabricated === 0 ? "  ✓ zero fabrication\n" : "  ✗ FABRICATION DETECTED\n");
  if (fabricated !== 0) process.exit(1);
}

main();
