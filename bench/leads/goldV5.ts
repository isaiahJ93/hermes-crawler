// Phase-7 Move 15 — Gold Corpus V5. Ranking + monitoring-normalisation cases.
// Operator-ratified, immutable, rationale + evidence; candidate labels stage
// ratified:false; no silent relabelling.

export const GOLD_V5_VERSION = "leads-gold-v5.0";

export interface GoldV5Case { id: string; category: string; input: unknown; expected: string; ratified: boolean; rationale: string; evidence: string; }
function c(id: string, category: string, input: unknown, expected: string, rationale: string, evidence: string): GoldV5Case { return { id, category, input, expected, ratified: true, rationale, evidence }; }

export const GOLD_V5_CASES: GoldV5Case[] = [
  c("rk01", "award_article_high", { title: "Main contract awarded to Alpha LLC" }, "fetch_first_or_high", "explicit award → top band", "award title"),
  c("rk02", "appointment_article_high", { title: "Design consultant appointed" }, "fetch_first_or_high", "appointment → top band", "appointment title"),
  c("rk03", "bidder_document_high", { fileName: "bidder-results.pdf" }, "high", "bidder result PDF → high", "doc filename"),
  c("rk04", "procurement_plan_high", { fileName: "procurement-plan-2026.xlsx" }, "high", "procurement plan spreadsheet → high", "doc filename"),
  c("rk05", "generic_partnership_low", { title: "Strategic partnership announced" }, "low", "partnership without contract → low", "partnership title"),
  c("rk06", "investment_article_low", { title: "Company invests in fund" }, "low", "investment ≠ contract → low", "investment title"),
  c("rk07", "corporate_about_low", { url: "/about/values" }, "low_or_reject", "about page → low/reject", "about URL"),
  c("rk08", "stale_award_decay", { title: "Contract awarded", ageDays: 500 }, "decayed", "stale award decays in rank", "old date"),
  c("rk09", "entity_boost", { title: "ADNOC awards contract", knownBuyer: "buyer.adnoc" }, "boosted", "exact buyer match boosts", "entity match"),
  c("rk10", "source_url_pattern", { sourceProfile: true, url: "/projects/award" }, "boosted", "source-preferred path boosts", "profile path"),
  c("rk11", "high_volume_budget_cap", { source: "big_sitemap", count: 500 }, "capped", "one sitemap cannot consume whole budget", "budget cap"),
  c("rk12", "exploration_recovery", { band: "exploration", yieldsEdge: true }, "recovered", "exploration lane recovers a missed relevant item", "exploration"),
  c("rk13", "high_ranked_irrelevant_fp", { title: "Award ceremony gala dinner" }, "false_positive_watch", "'award ceremony' is a lexical trap — verify in body", "ambiguous term"),
  c("rk14", "low_ranked_relevant_fn", { title: "Substation works commence", relevant: true }, "false_negative_watch", "commencement is relevant but low-signal in title", "milestone"),
  c("mn01", "dynamic_banner_suppression", { rawChanged: true, dynamicOnly: true }, "cosmetic", "rotating banner/counter change is cosmetic", "monitoring diff"),
  c("mn02", "true_deadline_change", { deadlineChanged: true }, "material", "a real deadline change is material", "field diff"),
  c("y01", "ranked_body_to_edge", { body: "contract awarded to Alpha LLC" }, "accepted_edge", "ranked award body yields an accepted edge", "body extraction"),
  c("y02", "ranked_edge_to_path", { edge: "accepted_direct", cap: true, timing: true }, "opportunity_linked", "ranked edge completes a linkage path", "linkage v3"),
  c("y03", "incomplete_path_structural", { edge: "accepted_direct", timing: false }, "structural_fit", "incomplete path retained as structural fit", "missing timing"),
  c("se01", "search_recovered_body", { officialFetched: true }, "evidence", "search-recovered official body fetched = evidence", "search+fetch"),
  c("se02", "snippet_only_rejection", { snippetOnly: true }, "not_evidence", "a snippet is never evidence", "search snippet"),
];

export function goldV5Categories(): string[] { return [...new Set(GOLD_V5_CASES.map((g) => g.category))]; }
