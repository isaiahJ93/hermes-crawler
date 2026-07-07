// Australian capability taxonomy overlay (Phase C4 — see
// docs/AUSTRALIAN_ENTITY_AND_CAPABILITY_AUDIT.md). The SHARED taxonomy frame
// is reused; this overlay adds (a) Australian trade phrasings for existing
// nodes, (b) three AU-relevant nodes absent from the Gulf corpus (rail,
// defence industry, facilities management), and (c) the AusTender UNSPSC
// exact-code activation set. Selected by jurisdiction — the shared
// matchTaxonomy and the Gulf synonym corpus are untouched.

import { CAPABILITY_TAXONOMY, GENERIC_TOKENS, type CapabilityDef, type TaxonomyHit } from "../enrich/taxonomy";

export const AU_TAXONOMY_VERSION = "au-capability-taxonomy-v1.0";

/** AU-only nodes (additive; ids stay in the cap-tax.* namespace). */
export const AU_EXTRA_NODES: CapabilityDef[] = [
  { id: "cap-tax.rail", label: "Rail", parent: "cap-tax.civil_works", synonyms: ["rail construction", "rail maintenance", "track works", "trackwork", "rail systems", "signalling", "overhead wiring", "level crossing", "rolling stock maintenance"] },
  { id: "cap-tax.defence_industry", label: "Defence industry", synonyms: ["defence industry", "defence sustainment", "defence estate", "military infrastructure", "defence base services"] },
  { id: "cap-tax.facilities_management", label: "Facilities management", parent: "cap-tax.industrial_maintenance", synonyms: ["facilities management", "facility management", "fm services", "integrated facilities management", "building maintenance services", "grounds maintenance"] },
];

/** Australian phrasings for EXISTING nodes (merged only in the AU matcher). */
export const AU_SYNONYM_EXTENSIONS: Record<string, string[]> = {
  "cap-tax.civil_works": ["civil infrastructure", "road construction", "bridge works", "pavement", "subdivision works", "bulk earthworks"],
  "cap-tax.water": ["water infrastructure", "sewer rehabilitation", "water mains", "pump stations", "recycled water", "stormwater"],
  "cap-tax.power": ["transmission", "hv transmission", "grid connection", "wind farm", "solar farm", "battery energy storage", "bess", "renewables"],
  "cap-tax.utilities": ["utility services", "network maintenance", "poles and wires"],
  "cap-tax.industrial_maintenance": ["mining services", "fixed plant maintenance", "mobile plant maintenance", "shutdowns and turnarounds"],
  "cap-tax.environmental": ["contaminated land", "land remediation", "environmental remediation", "acid sulfate", "environmental approvals support"],
  "cap-tax.systems_integration": ["telecommunications carrier works", "nbn works", "fibre rollout", "radio networks"],
  "cap-tax.specialist_technical": ["professional engineering services", "engineering consultancy", "geotechnical", "survey services"],
  "cap-tax.hvac": ["mechanical services (hvac)"],
  "cap-tax.electrical": ["electrical services", "switchboard", "hv installation"],
  "cap-tax.fire_systems": ["fire services", "essential safety measures"],
  "cap-tax.data_centre": ["data centre construction", "data centre fit-out", "hyperscale"],
};

function synonymRegex(syn: string): RegExp {
  return new RegExp(
    `(?:^|[^a-z0-9])${syn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s-]+").replace(/s$/, "s?")}s?(?:[^a-z0-9]|$)`,
    "i",
  );
}

const AU_INDEX: Array<{ re: RegExp; def: CapabilityDef; synonym: string }> = [
  // Shared nodes with their shared synonyms (transferable) …
  ...CAPABILITY_TAXONOMY.flatMap((def) => def.synonyms.map((syn) => ({ re: synonymRegex(syn), def, synonym: syn }))),
  // … plus AU extensions on those nodes …
  ...CAPABILITY_TAXONOMY.flatMap((def) =>
    (AU_SYNONYM_EXTENSIONS[def.id] ?? []).map((syn) => ({ re: synonymRegex(syn), def, synonym: syn }))),
  // … plus the AU-only nodes.
  ...AU_EXTRA_NODES.flatMap((def) => def.synonyms.map((syn) => ({ re: synonymRegex(syn), def, synonym: syn }))),
];

/** AU taxonomy matcher — same contract as the shared matchTaxonomy (specific
 *  synonyms only; generic tokens never map alone). */
export function matchAuTaxonomy(text: string): TaxonomyHit[] {
  const lower = text.toLowerCase();
  if (lower.split(/[^a-z0-9]+/).every((t) => !t || GENERIC_TOKENS.has(t))) return [];
  const hits = new Map<string, TaxonomyHit>();
  for (const { re, def, synonym } of AU_INDEX) {
    if (hits.has(def.id)) continue;
    if (re.test(text)) hits.set(def.id, { capabilityId: def.id, label: def.label, matchedSynonym: synonym });
  }
  return [...hits.values()];
}

export function auTaxonomyOf(id: string): CapabilityDef | undefined {
  return AU_EXTRA_NODES.find((d) => d.id === id) ?? CAPABILITY_TAXONOMY.find((d) => d.id === id);
}
