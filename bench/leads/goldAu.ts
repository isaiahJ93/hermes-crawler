// Australian Gold Corpus v1 (workstream F). Per the ratified staging protocol
// (D8-GOLD, same as Gold v6): EVERY case begins ratified:false and stays
// staged until explicit operator ratification. The previously-ratified Gulf
// corpora (v0.1–v5.0) are untouched frozen baselines. No silent relabelling,
// no self-ratification.
//
// Cases are executed for real by scripts/leads-eval-au.ts against the live
// overlay functions + the partitioned database — never replayed as prose.
// Fixtures: bench/leads/fixtures/au/ (12 live-captured + 1 labelled-synthetic
// CN detail; per-fixture provenance embedded).

export const GOLD_AU_VERSION = "leads-gold-au-v1.0-staged";

export interface GoldAuCase {
  id: string;
  category: string;
  input: unknown;
  expected: string;
  ratified: boolean;
  rationale: string;
  evidence: string;
}

// Staging helper — ratified is FORCED false (operator ratification only).
function c(id: string, category: string, input: unknown, expected: string, rationale: string, evidence: string): GoldAuCase {
  return { id, category, input, expected, ratified: false, rationale, evidence };
}

export const GOLD_AU_CASES: GoldAuCase[] = [
  // ── Jurisdiction + fail-closed geography (D1/D2) ────────────────────────────
  c("jd01", "au_geo_derivation", { objective: "NSW and Victoria civil suppliers" }, "AU-NSW+AU-VIC", "state names/codes resolve to AU state geos, word-bounded", "compiler deriveGeographies"),
  c("jd02", "no_substring_geo", { objective: "the contract act of tendering water" }, "empty", "'act'/'wa' never substring-match", "jurisdiction tokens"),
  c("jd03", "scoped_unresolved_fails", { objective: "generic suppliers", jurisdiction: "australia" }, "error_unresolved_geography", "empty geography never means match-all on a scoped mission", "fail-closed compile"),
  c("jd04", "scoped_foreign_fails", { objective: "UAE suppliers", jurisdiction: "australia" }, "error_foreign_geography", "cross-jurisdiction missions are not compiled", "fail-closed compile"),
  c("jd05", "registry_slice_isolation", { objective: "Australian civil suppliers in NSW", jurisdiction: "australia" }, "only_src_au_sources", "an AU plan can never select a Gulf source id", "registry slice"),
  // ── Storage partitioning (D3) ───────────────────────────────────────────────
  c("st01", "au_entity_namespace", { entity: "Acme Civil Pty Ltd", jurisdiction: "australia" }, "au_prefixed_id", "new AU graph ids carry the au: namespace", "graph store"),
  c("st02", "cross_jurisdiction_edge_reject", { from: "au:company.x", to: "buyer.adnoc" }, "hard_error", "cross-jurisdiction edges are never written", "graph store guard"),
  // ── Vocabulary + ranking ────────────────────────────────────────────────────
  c("vc01", "au_award_notice_outranks_corporate", { fixture: "austender-atm-detail-1" }, "award_notice_higher", "an RFT/ATM notice outscores corporate values copy", "au vocabulary"),
  c("vc02", "panel_never_award_class", { text: "added to the panel under a standing offer" }, "no_award_class", "panel/standing-offer classes are never contract_award", "au vocabulary"),
  c("vc03", "au_profile_selection", { sourceId: "src.au.austender_atm" }, "au_profile", "AU sources select AU ranking profiles", "rankingProfiles"),
  // ── Entity keys ─────────────────────────────────────────────────────────────
  c("en01", "abn_strong_key_merge", { a: "51 824 753 556", b: "51824753556" }, "merge_on_abn", "same ABN merges across formatting", "resolve.ts abn key"),
  c("en02", "name_only_never_merges", { a: "Acme Civil Pty Ltd", b: "Acme Civil Pty Ltd" }, "no_merge", "identical names without a strong key stay distinct", "resolver discipline"),
  c("en03", "abn_check_digit_rejected", { abn: "51 824 753 557" }, "invalid", "corrupted ABN never becomes a key", "mod-89 validation"),
  c("en04", "acn_check_digit", { acn: "000 000 019" }, "valid", "ASIC example ACN validates", "ACN validation"),
  // ── Document intelligence ───────────────────────────────────────────────────
  c("dc01", "aud_value_capture", { fixture: "austender-cn-detail-synthetic" }, "aud_2500000", "AUD award value captured from the value column only", "table v3 + AUD"),
  c("dc02", "abn_column_capture", { fixture: "austender-cn-detail-synthetic" }, "abn_51824753556", "ABN captured from the ABN column, digits-only", "table v3 AU columns"),
  c("dc03", "winner_bidder_frozen", { fixture: "austender-cn-detail-synthetic" }, "row2_bidder", "frozen winner-vs-bidder rules unchanged on AU tables", "table v3"),
  c("dc04", "unspsc_exact_code", { sourceId: "src.au.austender_atm", code: "72141000" }, "cap-tax.civil_works", "AusTender UNSPSC activates the exact_structured_code tier", "categories"),
  // ── Confusion bars ──────────────────────────────────────────────────────────
  c("cb01", "panel_member_not_winner", { text: "Acme Civil Pty Ltd was added to the panel." }, "PANEL_MEMBER_OF", "panel membership is not a contract win", "au relationships"),
  c("cb02", "preferred_not_executed", { text: "Beta Water Pty Ltd was named preferred tenderer." }, "PREFERRED_TENDERER_FOR", "preferred tenderer is not an executed contract", "au relationships"),
  c("cb03", "icn_listing_no_edge", { text: "Gamma Constructions Pty Ltd is listed on ICN Gateway." }, "no_edge", "an ICN listing is never participation or award", "au relationships"),
  c("cb04", "supply_nation_no_edge", { text: "Delta Services Pty Ltd is Supply Nation certified." }, "no_edge", "Supply Nation status is never an award", "au relationships"),
  c("cb05", "variation_no_fresh_award", { text: "A contract variation was published for Epsilon Ltd." }, "no_edge", "a variation is not a fresh award", "au relationships"),
  c("cb06", "real_au_award_extracts", { text: "The managing contractor was appointed: Acme Civil Pty Ltd." }, "main_contractor_edge_au_id", "genuine AU awards still extract, au:-namespaced", "au relationships"),
  // ── Evidence gaps ───────────────────────────────────────────────────────────
  c("gp01", "au_gap_not_found_phrasing", { profile: "no insurances published" }, "not_found_phrasing", "absence is 'not found publicly', never non-possession", "au gaps"),
  c("gp02", "au_gap_external_use_gate", { any: true }, "operator_confirmation_required", "gap findings stay internal until operator confirmation", "au gaps"),
  // ── Indigenous procurement (first-class) ────────────────────────────────────
  c("in01", "status_never_inferred_from_branding", { text: "site features Aboriginal artwork in branding" }, "inference_barred", "branding/language/imagery never yields a status", "indigenous gates"),
  c("in02", "certification_requires_register", { claimClass: "certified_supply_nation", source: "site badge" }, "violation", "certified class requires the Supply Nation register as source", "indigenous gates"),
  c("in03", "absence_phrasing_enforced", { statement: "not Indigenous-owned" }, "forbidden", "forbidden absence phrasings are machine-rejected", "indigenous gates"),
  c("in04", "claim_classes_distinct", { classes: 4 }, "distinct", "certified/registered/self-described/unverified never collapse", "claim model"),
  // ── Deadlines (D6) ──────────────────────────────────────────────────────────
  c("dl01", "aest_label_preserved", { raw: "2:00 pm (ACT Local Time) 21 Jul 2026" }, "tz_preserved", "the published timezone label is preserved, never converted silently", "au deadlines"),
  c("dl02", "unlabelled_never_guessed", { raw: "Closes 21 July 2026" }, "no_tz", "an unlabelled time gains no timezone", "au deadlines"),
  c("dl03", "live_atm_close_parses", { fixture: "austender-atm-detail-1" }, "tz_preserved", "the LIVE captured ATM close time parses with its label", "live fixture"),
  // ── Lead classification ─────────────────────────────────────────────────────
  c("lc01", "home_market_signal_parity", { auEvidenced: true }, "same_weight_as_gulf", "an AU company evidenced at home earns the Gulf-equivalent structural weight", "leadType D4"),
  // ── Leakage ─────────────────────────────────────────────────────────────────
  c("lk01", "zero_gulf_source_leakage", { plan: "australia-scoped" }, "zero_gulf_ids", "no Gulf source id in any AU plan; no AU row in gulf partition", "slice + partition"),
];

export function goldAuCategories(): string[] {
  return [...new Set(GOLD_AU_CASES.map((g) => g.category))];
}

export function allAuStaged(): boolean {
  return GOLD_AU_CASES.every((g) => g.ratified === false);
}
