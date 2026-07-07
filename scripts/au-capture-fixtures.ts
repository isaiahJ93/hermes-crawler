// Workstream F — capture the Australian fixture set (bounded, one-shot).
//
// Fetches each admitted-source page ONCE through the standard engine (fetch →
// render escalation; robots-aware; no credentials) and writes COMPACT fixtures
// (title + cleaned-text excerpt + link sample + provenance) to
// bench/leads/fixtures/au/. Raw bytes stay under .data (gitignored) as usual.
// Re-run only deliberately — this script is not a scheduler and exits.

import "./lib/dotenv";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { logger } from "../src/logger";

const OUT = path.resolve("bench/leads/fixtures/au");
mkdirSync(OUT, { recursive: true });
const quiet = logger.child({ fixtures: true });

interface FixtureSpec {
  file: string;
  url: string;
  kind: string;
  sourceId: string;
  excerptChars?: number;
}

const SPECS: FixtureSpec[] = [
  { file: "austender-atm-list.json", url: "https://www.tenders.gov.au/atm", kind: "atm_list", sourceId: "src.au.austender_atm" },
  { file: "austender-atm-detail-1.json", url: process.argv[2] ?? "", kind: "atm_detail", sourceId: "src.au.austender_atm" },
  { file: "austender-atm-detail-2.json", url: process.argv[3] ?? "", kind: "atm_detail", sourceId: "src.au.austender_atm" },
  { file: "austender-cn-search.json", url: "https://www.tenders.gov.au/cn/search", kind: "cn_list", sourceId: "src.au.austender_cn" },
  { file: "vic-tender-list.json", url: "https://www.tenders.vic.gov.au/tender/search?preset=open", kind: "state_notice_list", sourceId: "src.au.tenders_vic" },
  { file: "icn-landing.json", url: "https://gateway.icn.org.au/", kind: "icn_work_package_context", sourceId: "src.au.icn_gateway" },
  { file: "cpr-2025-pdf.json", url: "https://www.finance.gov.au/sites/default/files/2025-10/Commonwealth-Procurement-Rules-2025.pdf", kind: "procurement_plan_document", sourceId: "src.au.finance_cpr", excerptChars: 6000 },
  { file: "niaa-ipp-policy.json", url: "https://www.niaa.gov.au/indigenous-affairs/economic-development/indigenous-procurement-policy-ipp", kind: "indigenous_policy", sourceId: "src.au.niaa_ipp" },
  { file: "supplynation-public.json", url: "https://supplynation.org.au/", kind: "indigenous_context", sourceId: "src.au.supplynation_public" },
  { file: "company-monadelphous.json", url: "https://www.monadelphous.com.au/what-we-do", kind: "company_capability", sourceId: "src.au.monadelphous" },
  { file: "company-monadelphous-home.json", url: "https://www.monadelphous.com.au/", kind: "company_capability", sourceId: "src.au.monadelphous" },
  { file: "tenders-wa-list.json", url: "https://www.tenders.wa.gov.au/watenders/", kind: "state_notice_list", sourceId: "src.au.tenders_wa" },
];

// CN details are discovered from the CN search page at run time (never guessed).
const CN_DETAIL_TARGET = 2;

async function capture(spec: FixtureSpec): Promise<string[]> {
  if (!spec.url) {
    console.log(`SKIP ${spec.file}: no url provided`);
    return [];
  }
  const r = await scrapeUrl(spec.url, {}, quiet);
  const fixture = {
    fixtureKind: spec.kind,
    sourceId: spec.sourceId,
    url: spec.url,
    fetchedAt: new Date().toISOString(),
    engine: r.extractionMethod,
    httpStatus: r.provenance.httpStatus,
    title: r.title ?? null,
    textExcerpt: (r.cleanedText ?? "").slice(0, spec.excerptChars ?? 3000),
    textLength: r.cleanedText?.length ?? 0,
    linkSample: r.extractedLinks.slice(0, 30),
    provenance: { sourceTier: "portal_sourced", retrievalTier: r.extractionMethod === "playwright" ? "browser_retrieval" : "headless_fetch" },
  };
  writeFileSync(path.join(OUT, spec.file), JSON.stringify(fixture, null, 2));
  console.log(`WROTE ${spec.file} engine=${r.extractionMethod} text=${fixture.textLength} title=${JSON.stringify(r.title ?? null)}`);
  return r.extractedLinks;
}

async function main() {
  let cnLinks: string[] = [];
  for (const spec of SPECS) {
    const links = await capture(spec);
    if (spec.kind === "cn_list") {
      cnLinks = links.filter((l) => /\/Cn\/Show\//i.test(l)).slice(0, CN_DETAIL_TARGET);
    }
  }
  for (const [i, url] of cnLinks.entries()) {
    await capture({ file: `austender-cn-detail-${i + 1}.json`, url, kind: "cn_detail_award", sourceId: "src.au.austender_cn", excerptChars: 5000 });
  }
  console.log("done");
  process.exit(0);
}

void main();
