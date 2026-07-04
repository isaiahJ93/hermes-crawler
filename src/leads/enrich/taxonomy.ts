// Move 2 — canonical capability taxonomy for Vaultry's ICP.
//
// Each capability carries synonyms/aliases (incl. common Gulf trade phrasings)
// and NEGATIVE guards. Matching REQUIRES a specific synonym hit — the generic
// words (services, solutions, engineering, construction, maintenance, supply)
// can never map on their own (spec Move 3 guard, enforced here at the source).

export interface CapabilityDef {
  id: string; // cap-tax.<slug>
  label: string;
  synonyms: string[]; // lowercase; matched as whole words/phrases
  parent?: string;
}

export const CAPABILITY_TAXONOMY: CapabilityDef[] = [
  { id: "cap-tax.civil_works", label: "Civil works", synonyms: ["civil works", "civil construction", "earthworks", "roadworks", "road maintenance", "infrastructure works", "concrete works", "marine works", "dredging"] },
  { id: "cap-tax.mep", label: "MEP", synonyms: ["mep", "mechanical electrical and plumbing", "mechanical, electrical and plumbing", "electromechanical", "electro-mechanical", "building services"] },
  { id: "cap-tax.electrical", label: "Electrical", parent: "cap-tax.mep", synonyms: ["electrical contracting", "electrical installation", "switchgear", "transformers", "lv panels", "mv panels", "cabling", "wiring", "electrical works"] },
  { id: "cap-tax.mechanical", label: "Mechanical", parent: "cap-tax.mep", synonyms: ["mechanical works", "piping", "pipework", "welding", "rotating equipment", "pumps", "compressors", "static equipment", "pressure vessels", "storage tanks", "tank fabrication", "tank construction"] },
  { id: "cap-tax.hvac", label: "HVAC", parent: "cap-tax.mep", synonyms: ["hvac", "air conditioning", "air-conditioning", "chillers", "district cooling", "ventilation", "ducting", "ahu", "vrf"] },
  { id: "cap-tax.fire_systems", label: "Fire systems", synonyms: ["fire fighting", "firefighting", "fire protection", "fire alarm", "fire suppression", "sprinkler", "fm200", "fire safety systems"] },
  { id: "cap-tax.controls_bms", label: "Controls / BMS", synonyms: ["bms", "building management system", "scada", "plc", "instrumentation", "control systems", "automation systems", "ics", "dcs"] },
  { id: "cap-tax.data_centre", label: "Data-centre infrastructure", synonyms: ["data centre", "data center", "datacentre", "datacenter", "colocation", "server room", "ups systems", "uninterruptible power", "precision cooling", "raised floor", "tier iii", "tier iv"] },
  { id: "cap-tax.utilities", label: "Utilities", synonyms: ["utilities", "substations", "transmission lines", "distribution networks", "pipelines", "pumping stations", "sewerage", "drainage"] },
  { id: "cap-tax.power", label: "Power", parent: "cap-tax.utilities", synonyms: ["power generation", "power plants", "generators", "genset", "solar pv", "photovoltaic", "renewable energy", "energy storage", "diesel generators"] },
  { id: "cap-tax.water", label: "Water", parent: "cap-tax.utilities", synonyms: ["water treatment", "desalination", "reverse osmosis", "wastewater", "sewage treatment", "stp", "water networks", "irrigation"] },
  { id: "cap-tax.oil_gas", label: "Oil & gas", synonyms: ["oil and gas", "oil & gas", "oilfield", "petrochemical", "refinery", "upstream", "downstream", "epc oil", "flowlines", "wellhead", "gas processing"] },
  { id: "cap-tax.industrial_maintenance", label: "Industrial maintenance", synonyms: ["industrial maintenance", "plant maintenance", "shutdown", "turnaround", "asset integrity", "condition monitoring", "predictive maintenance", "facilities maintenance", "operation and maintenance", "o&m"] },
  { id: "cap-tax.fabrication", label: "Fabrication", synonyms: ["steel fabrication", "metal fabrication", "structural steel", "sheet metal", "machining", "cnc", "welding services", "fabrication workshop", "skids"] },
  { id: "cap-tax.logistics", label: "Logistics", synonyms: ["logistics", "freight", "warehousing", "supply chain services", "heavy lift", "transportation services", "3pl", "customs clearance"] },
  { id: "cap-tax.specialist_technical", label: "Specialist technical services", synonyms: ["ndt", "non-destructive testing", "inspection services", "calibration", "lifting equipment", "scaffolding", "insulation", "coating", "blasting", "corrosion protection", "cathodic protection", "rope access"] },
  { id: "cap-tax.systems_integration", label: "Technology & systems integration", synonyms: ["systems integration", "it infrastructure", "elv", "extra low voltage", "security systems", "cctv", "access control", "telecommunications", "structured cabling", "smart building", "iot"] },
  { id: "cap-tax.environmental", label: "Environmental & sustainability services", synonyms: ["environmental services", "waste management", "recycling", "hazardous waste", "environmental consulting", "sustainability services", "esg services", "remediation", "air quality monitoring"] },
];

// Generic words that can NEVER map alone (spec list + close variants).
export const GENERIC_TOKENS = new Set([
  "services", "solutions", "engineering", "construction", "maintenance",
  "supply", "trading", "contracting", "general", "company", "group",
  "quality", "excellence", "leading", "innovative", "professional",
]);

export interface TaxonomyHit {
  capabilityId: string;
  label: string;
  matchedSynonym: string;
}

const SYNONYM_INDEX: Array<{ re: RegExp; def: CapabilityDef; synonym: string }> = CAPABILITY_TAXONOMY.flatMap(
  (def) =>
    def.synonyms.map((syn) => ({
      re: new RegExp(`(?:^|[^a-z0-9])${syn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s-]+").replace(/s$/, "s?")}s?(?:[^a-z0-9]|$)`, "i"),
      def,
      synonym: syn,
    })),
);

/** Map free text to taxonomy capabilities. Specific synonyms only — text made
 *  entirely of generic tokens can never hit. */
export function matchTaxonomy(text: string): TaxonomyHit[] {
  const hits = new Map<string, TaxonomyHit>();
  for (const { re, def, synonym } of SYNONYM_INDEX) {
    if (re.test(text) && !hits.has(def.id)) {
      hits.set(def.id, { capabilityId: def.id, label: def.label, matchedSynonym: synonym });
    }
  }
  return [...hits.values()];
}

/** True when the text carries ONLY generic marketing tokens — such text must
 *  never produce a capability. */
export function isGenericOnly(text: string): boolean {
  const tokens = text.toLowerCase().split(/[^a-z&]+/).filter((t) => t.length > 2);
  return tokens.length > 0 && tokens.every((t) => GENERIC_TOKENS.has(t) || t === "and" || t === "the");
}

export function taxonomyOf(id: string): CapabilityDef | undefined {
  return CAPABILITY_TAXONOMY.find((d) => d.id === id);
}
