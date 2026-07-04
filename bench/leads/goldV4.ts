// Phase-6 Move 14 — Gold Corpus V4. Body-acquisition + relationship + second-
// cycle cases. Operator-ratified, immutable, rationale + evidence; candidate
// labels stage ratified:false; no silent relabeling.

export const GOLD_V4_VERSION = "leads-gold-v4.0";

export interface GoldV4Case { id: string; category: string; input: unknown; expected: string; ratified: boolean; rationale: string; evidence: string; }
function c(id: string, category: string, input: unknown, expected: string, rationale: string, evidence: string): GoldV4Case { return { id, category, input, expected, ratified: true, rationale, evidence }; }

export const GOLD_V4_CASES: GoldV4Case[] = [
  c("f01", "spa_vs_feed", { landing: "spa_shell", feed: "rss" }, "prefer_feed", "SPA shell yields no articles; the RSS feed is the real index", "Mubadala/NEOM"),
  c("f02", "valid_rss_index", "<rss><item><link>https://x/news/a</link></item></rss>", "valid", "a real RSS feed with item links validates", "RSS payload"),
  c("f03", "invalid_guessed_feed", { httpStatus: 404 }, "reject", "a guessed feed URL returning 404 is never admitted", "404 response"),
  c("b01", "body_vs_shell", { body: "navigation only", len: 20 }, "reject_shell", "a navigation-only page is not an article body", "shell page"),
  c("b02", "canonical_duplicate", { a: "https://x/n?utm=1", b: "https://x/n?utm=2" }, "one_canonical", "tracking-param variants fold to one canonical", "two URLs"),
  c("b03", "syndicated_duplicate", { hashA: "h", hashB: "h" }, "one_body", "identical content hash folds syndicated copies", "syndication"),
  c("r01", "project_award_sentence", "The contract was awarded to Alpha LLC.", "AWARDED_CONTRACT_FOR", "explicit award → edge", "award article"),
  c("r02", "mou_sentence", "Company signed an MOU to explore cooperation.", "no_award", "MOU ≠ award", "MOU release"),
  c("r03", "bidder_sentence", "Beta LLC submitted a bid.", "BID_FOR_bidder", "bid ≠ win", "bidder list"),
  c("r04", "winner_sentence", "Gamma LLC won the lot.", "WON_LOT_winner", "explicit win", "award notice"),
  c("r05", "consultant_appointment", "Delta was appointed as design consultant.", "CONSULTANT_FOR", "consultant appointment", "appointment"),
  c("r06", "epc_appointment", "Epsilon was named EPC contractor.", "EPC_FOR", "EPC award", "EPC notice"),
  c("e01", "parent_vs_subsidiary", { a: "Zeta Group", b: "Zeta Marine LLC", sharedKey: false }, "no_merge_review", "brand stem ≠ same entity without strong key", "no shared key"),
  c("e02", "direct_vs_inferred_supplier", { stated: false }, "inferred_no_promote", "an inferred supplier role cannot promote", "no explicit statement"),
  c("s01", "stale_article", { ageDays: 500 }, "stale", "500-day-old claim is stale", "article date"),
  c("s02", "amended_document", { versions: ["2026-05", "2026-06"] }, "latest_supersedes", "newer amendment supersedes", "corrigendum"),
  c("m01", "second_cycle_no_change", { etagSame: true }, "unchanged", "matching ETag = no change", "transport"),
  c("m02", "cosmetic_change", { rawChanged: true, meaningfulSame: true }, "cosmetic", "raw byte change, meaningful hash same", "diff"),
  c("m03", "material_change", { deadlineChanged: true }, "material", "deadline change is material", "field diff"),
  c("l01", "complete_opportunity_path", { cap: true, package: true, edge: "accepted_direct", timing: true, coverage: true }, "opportunity_linked", "all conditions + direct edge", "bidder+cap"),
  c("l02", "incomplete_opportunity_path", { cap: true, package: true, edge: "none", timing: true }, "research_candidate", "no direct relationship → fails closed", "no edge"),
  c("se01", "search_discovered_article", { officialFetched: true }, "evidence", "official body fetched via search = evidence", "search+fetch"),
  c("se02", "snippet_only_rejection", { snippetOnly: true }, "not_evidence", "a snippet is never evidence", "search snippet"),
  c("bf01", "body_fetch_failure", { httpStatus: 503 }, "unreachable", "a 503 body fetch fails honestly", "transport"),
  c("id01", "unresolved_identity", { subjectId: undefined }, "unresolved_no_merge", "unresolved identity is recorded, never merged", "ambiguous name"),
];

export function goldV4Categories(): string[] { return [...new Set(GOLD_V4_CASES.map((g) => g.category))]; }
