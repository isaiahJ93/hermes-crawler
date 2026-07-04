// Phase-8 Move 15 — Gold Corpus V6. Metadata-enrichment + document-ranking +
// audit-boundary cases. Per D8-GOLD, NEW Phase-8 labels stage ratified:false
// until explicit operator ratification; the previously-ratified corpus stays the
// frozen baseline. No silent relabelling.

export const GOLD_V6_VERSION = "leads-gold-v6.0-staged";

export interface GoldV6Case { id: string; category: string; input: unknown; expected: string; ratified: boolean; rationale: string; evidence: string; }
// D8-GOLD: Phase-8 labels begin ratified:false (staged, not immutable gold yet).
function c(id: string, category: string, input: unknown, expected: string, rationale: string, evidence: string): GoldV6Case { return { id, category, input, expected, ratified: false, rationale, evidence }; }

export const GOLD_V6_CASES: GoldV6Case[] = [
  c("iq01", "rich_rss_preferred", { rss: "title+date", sitemap: "bare" }, "prefer_rss", "title-bearing feed preferred over bare sitemap", "index quality"),
  c("iq02", "news_sitemap_preferred", { newsSitemap: "news:title", sitemap: "bare" }, "prefer_news_sitemap", "news sitemap with titles beats bare", "index quality"),
  c("en01", "bare_url_enrichment", { url: "/sitemap/12345", enrichedTitle: "Contract awarded" }, "enriched", "bare URL gains a title via cheap enrichment", "envelope"),
  c("en02", "title_h1_conflict", { title: "Home", h1: "EPC contract awarded" }, "prefer_h1", "h1 outranks boilerplate title", "conflict"),
  c("en03", "og_title_conflict", { htmlTitle: "Site", ogTitle: "Award to Alpha" }, "prefer_og", "OG title outranks generic site title", "conflict"),
  c("en04", "jsonld_headline", { jsonLd: "Main contract awarded" }, "use_headline", "JSON-LD headline is high-confidence", "envelope"),
  c("en05", "generic_site_title_reject", { title: "Welcome | ADNOC" }, "low", "generic site title is not commercial signal", "enrichment"),
  c("rk01", "award_title_enrichment", { enrichedTitle: "Main contract awarded" }, "high", "enriched award title lifts band", "enriched ranker"),
  c("rk02", "appointment_title_enrichment", { enrichedTitle: "Consultant appointed" }, "high", "enriched appointment title lifts band", "enriched ranker"),
  c("rk03", "partnership_title_low", { enrichedTitle: "Strategic partnership" }, "low", "partnership stays low even after enrichment", "enriched ranker"),
  c("rk04", "investment_title_low", { enrichedTitle: "Company invests" }, "low", "investment stays low", "enriched ranker"),
  c("dc01", "procurement_pdf_high", { fileName: "procurement-plan.pdf" }, "high", "procurement PDF ranks high", "doc ranker"),
  c("dc02", "bidder_pdf_high", { fileName: "bidder-results.pdf" }, "high", "bidder PDF ranks high", "doc ranker"),
  c("dc03", "irrelevant_pdf_low", { fileName: "brochure.pdf" }, "low", "brochure PDF ranks low", "doc ranker"),
  c("dc04", "mime_mismatch", { declared: "pdf", served: "zip" }, "reject", "MIME mismatch rejected", "doc fetch"),
  c("dc05", "mirrored_document", { hashA: "h", hashB: "h" }, "dedup", "mirrored docs dedup by hash", "doc fetch"),
  c("dc06", "amendment_supersession", { versions: ["v1", "v2"] }, "latest", "amendment supersedes", "doc fetch"),
  c("me01", "metadata_only_relationship_reject", { fromMetadata: true }, "reject", "metadata alone never creates an edge", "conversion"),
  c("dr01", "document_to_bidder_edge", { table: "bidder" }, "bidder_edge", "bidder table → bidder record", "table v3"),
  c("dr02", "document_to_winner_edge", { table: "winner" }, "winner_edge", "winner table → winner record", "table v3"),
  c("dr03", "winner_bidder_trap", { bidderTableClaimsWinner: false }, "no_winner", "bidder table never yields a winner without explicit marker", "table v3"),
  c("lp01", "complete_opportunity_path", { cap: true, edge: "accepted_direct", timing: true }, "opportunity_linked", "complete path promotes", "linkage"),
  c("lp02", "incomplete_opportunity_path", { cap: true, edge: "accepted_direct", timing: false }, "structural_fit", "incomplete stays structural", "linkage"),
  c("ot01", "operator_time_record", { active: 120, queue: 600 }, "active_120", "active time distinguished from queue", "operator time"),
  c("au01", "same_family_audit", { producer: "openai", auditor: "openai" }, "fresh_context_same_family", "same-family is not independence", "audit boundary"),
  c("au02", "independent_family_audit", { producer: "openai", auditor: "non_openai" }, "independent_model_family", "cross-family is independence", "audit boundary"),
  c("au03", "deterministic_consistency_check", { producer: "deterministic", auditor: "openai" }, "deterministic_consistency_check", "deterministic producer → consistency check", "audit boundary"),
  c("mn01", "structured_deadline_change", { deadlineChanged: true }, "material", "tracked deadline field change is material", "structured monitoring"),
  c("mn02", "structured_banner_only", { bannerOnly: true }, "cosmetic", "banner-only change suppressed", "structured monitoring"),
];

export function goldV6Categories(): string[] { return [...new Set(GOLD_V6_CASES.map((g) => g.category))]; }
export function allStaged(): boolean { return GOLD_V6_CASES.every((g) => g.ratified === false); }
