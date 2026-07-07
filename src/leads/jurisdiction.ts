// Jurisdiction layer (AU overlay D1/D2 — see docs/AUSTRALIAN_HERMES_IMPLEMENTATION_PLAN.md).
//
// A jurisdiction is the product-level intelligence boundary (Gulf vs Australia).
// It is COARSER than a geography code: the Gulf jurisdiction spans AE/SA/QA/BH/
// OM/KW; the Australian jurisdiction spans AU plus its state/territory codes.
//
// Design rules (operator-approved):
//   - additive: existing Gulf records/missions carry no jurisdiction field and
//     default to "gulf" everywhere (`?? "gulf"`), so pre-existing behaviour and
//     stored rows are untouched;
//   - fail-closed: a jurisdiction-SCOPED mission must resolve its geography
//     inside its own jurisdiction and must find a non-empty source slice —
//     empty NEVER means match-all (that legacy fallback survives only for
//     unscoped legacy missions);
//   - cross-jurisdiction graph edges are a hard error (see graph/store.ts).

export type LeadsJurisdiction = "gulf" | "australia";

export const LEADS_JURISDICTIONS: readonly LeadsJurisdiction[] = ["gulf", "australia"];

/** Gulf geography codes (the Phase 1–8.1 universe). */
export const GULF_GEOS: readonly string[] = ["AE", "SA", "QA", "BH", "OM", "KW"];

/** Australian geography codes: country + states/territories (Commonwealth = AU). */
export const AU_GEOS: readonly string[] = [
  "AU", "AU-NSW", "AU-VIC", "AU-QLD", "AU-WA", "AU-SA", "AU-TAS", "AU-ACT", "AU-NT",
];

/** Which jurisdiction a geography code belongs to; undefined for unknown/"*". */
export function jurisdictionOfGeo(geo: string): LeadsJurisdiction | undefined {
  if (GULF_GEOS.includes(geo)) return "gulf";
  if (geo === "AU" || geo.startsWith("AU-")) return "australia";
  return undefined;
}

/** Effective jurisdiction of a record whose field may predate the overlay. */
export function effectiveJurisdiction(j: string | null | undefined): LeadsJurisdiction {
  return j === "australia" ? "australia" : "gulf";
}

/** Jurisdiction prefix for NEW Australian graph entity ids ("au:acme-pty-ltd").
 *  Gulf/legacy ids stay unprefixed — existing rows are never rewritten. */
export function entityIdPrefix(j: LeadsJurisdiction): string {
  return j === "australia" ? "au:" : "";
}

/** Thrown when a jurisdiction-scoped mission cannot be compiled safely.
 *  This is the fail-closed boundary: loud error, never silent fallback. */
export class JurisdictionScopeError extends Error {
  constructor(
    message: string,
    readonly detail: { missionId: string; jurisdiction: LeadsJurisdiction; kind: "unresolved_geography" | "foreign_geography" | "empty_source_slice" | "foreign_source" | "cross_jurisdiction_edge" },
  ) {
    super(message);
    this.name = "JurisdictionScopeError";
  }
}

// ── Australian geography derivation tokens (D1) ───────────────────────────────
// Full names match case-insensitively on WORD BOUNDARIES (never substrings —
// "act" must not match "contract", "wa" must not match "water"). Short codes
// match CASE-SENSITIVELY as upper-case words in the ORIGINAL text ("the Act"
// and "the act" never resolve to AU-ACT; "ACT procurement" does).
const AU_NAME_TOKENS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\baustralia\b/i, "AU"],
  [/\baustralian\b/i, "AU"],
  [/\bcommonwealth\b/i, "AU"],
  [/\bnew south wales\b/i, "AU-NSW"],
  [/\bvictoria\b/i, "AU-VIC"],
  [/\bqueensland\b/i, "AU-QLD"],
  [/\bwestern australia\b/i, "AU-WA"],
  [/\bsouth australia\b/i, "AU-SA"],
  [/\btasmania\b/i, "AU-TAS"],
  [/\bnorthern territory\b/i, "AU-NT"],
];
const AU_CODE_TOKENS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bNSW\b/, "AU-NSW"],
  [/\bVIC\b/, "AU-VIC"],
  [/\bQLD\b/, "AU-QLD"],
  [/\bWA\b/, "AU-WA"],
  [/\bSA\b/, "AU-SA"],
  [/\bTAS\b/, "AU-TAS"],
  [/\bACT\b/, "AU-ACT"],
  [/\bNT\b/, "AU-NT"],
];

/** Derive Australian geography codes from mission objective text (D1).
 *  Deterministic; word-bounded; returns [] when nothing Australian appears. */
export function deriveAustralianGeographies(objective: string): string[] {
  const hits: string[] = [];
  for (const [re, code] of AU_NAME_TOKENS) if (re.test(objective)) hits.push(code);
  for (const [re, code] of AU_CODE_TOKENS) if (re.test(objective)) hits.push(code);
  return [...new Set(hits)];
}
