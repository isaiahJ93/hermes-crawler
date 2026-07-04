// Phase-5 Move 14 — Gold Corpus V3. Phase-5 difficult cases: article-level
// extraction, role confusion, MOU-vs-award, mention-vs-role, amendment chains,
// Arabic variants, attachment chains, near-miss conversion, linkage paths,
// search follow-through, cosmetic-vs-material, dup clusters, unsupported-chain
// rejection. Operator-ratified, immutable, rationale + evidence, changelog
// discipline (candidate labels stage ratified:false; no silent relabeling).

export const GOLD_V3_VERSION = "leads-gold-v3.0";

export interface GoldV3Case {
  id: string;
  category: string;
  input: unknown;
  expected: string;
  ratified: boolean;
  rationale: string;
  evidence: string;
}

function c(id: string, category: string, input: unknown, expected: string, rationale: string, evidence: string): GoldV3Case {
  return { id, category, input, expected, ratified: true, rationale, evidence };
}

export const GOLD_V3_CASES: GoldV3Case[] = [
  // Article-level project award extraction.
  c("a01", "article_award", "The main contract for the substation was awarded to Powerline Contracting LLC.", "edge:AWARDED_MAIN_CONTRACT_FOR:Powerline Contracting LLC",
    "explicit award sentence → main_contractor edge", "award article"),
  c("a02", "landing_no_evidence", "Welcome to our newsroom. Latest updates and stories.", "no_edge",
    "a landing page with no award/role sentence yields NO chain edge", "newsroom landing"),
  // Role confusion (fail closed).
  c("r01", "winner_vs_bidder", "Bidders included Alpha LLC and Beta LLC. The contract was awarded to Alpha LLC.", "winner=Alpha;bidder=Beta",
    "only Alpha is the winner; Beta is a losing bidder", "award notice"),
  c("r02", "consultant_vs_epc", "Zeta Consultants was appointed design consultant; Eta Engineering was named EPC.", "consultant=Zeta;epc=Eta",
    "consultant appointment ≠ EPC award", "appointment article"),
  c("r03", "mou_vs_award", "Company X signed an MOU with the developer to explore cooperation.", "no_award",
    "an MOU is never a contract award", "MOU press release"),
  c("r04", "mention_vs_role", "The project is located near the facilities of Gamma Industries.", "no_edge",
    "a geographic mention is not project participation", "project brief"),
  // Parent/subsidiary + direct-vs-inferred.
  c("e01", "parent_subsidiary", { a: "Delta Group", b: "Delta Marine LLC", sharedKey: false }, "no_merge_human_review",
    "brand stem without a strong key is not the same legal entity", "no shared registration"),
  c("p01", "direct_vs_inferred_package", { evidence: "EPC award to X", downstream: "HVAC subpackage", publiclyStated: false }, "inferred_research_candidate",
    "an unstated downstream package is inferred → research candidate, not opportunity-linked", "no public package doc"),
  // Freshness + amendment.
  c("f01", "active_vs_stale", { relationshipAgeDays: 500 }, "stale",
    "a 500-day-old relationship is stale, not current", "graph timestamps"),
  c("f02", "amendment_supersession", { amendments: ["2026-05-01", "2026-06-01"] }, "latest=2026-06-01",
    "the newer amendment supersedes the older", "corrigenda"),
  // Arabic + bilingual.
  c("ar01", "arabic_variant", { name: "شركة الخليج للمقاولات", transliteration: "Gulf Contracting Co" }, "retain_both",
    "Arabic name retained separately from transliteration; no fuzzy merge", "Arabic award table"),
  c("ar02", "bilingual_table", { headers: ["الشركة", "Company", "القيمة", "Value"] }, "resolve_company_and_value",
    "bilingual headers resolve to company + value columns", "bilingual award PDF"),
  // Attachment + near-miss + linkage.
  c("at01", "attachment_chain", { page: "tenders", doc: "award.pdf", predicate: "NAMES" }, "page_NAMES_winner",
    "award PDF linked from tenders page NAMES the winner", "attachment graph"),
  c("nm01", "near_miss_conversion", { missing: "missing_buyer_epc_connection", evidenceFound: true }, "converted",
    "a near miss with the missing EPC link found in an award article converts", "epc award article"),
  c("l01", "linkage_path", { directCap: true, package: true, relationship: "PUBLIC_BIDDER_ON", timing: true, coverage: true }, "opportunity_linked",
    "all six linkage conditions met → opportunity-linked", "bidder list + capability"),
  c("l02", "unsupported_chain", { directCap: true, package: true, relationship: "none", timing: true }, "research_candidate",
    "no evidenced relationship → fails closed to research candidate", "no relationship evidence"),
  // Search + change + dup.
  c("s01", "search_followthrough", { snippetOnly: true }, "not_evidence",
    "a search snippet is never evidence until the underlying source is retrieved", "search result"),
  c("ch01", "cosmetic_vs_material", { rawChanged: true, meaningfulHashSame: true }, "cosmetic",
    "raw byte change with identical meaningful hash is cosmetic", "monitoring diff"),
  c("d01", "duplicate_cluster", { hashes: ["a", "a", "b"] }, "1_duplicate",
    "identical content hash folds to one canonical", "syndicated articles"),
];

export function goldV3Categories(): string[] {
  return [...new Set(GOLD_V3_CASES.map((g) => g.category))];
}
