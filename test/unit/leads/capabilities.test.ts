// Move 2 — capability extraction tests (spec test list).

import { describe, expect, it } from "vitest";
import { extractCapabilities } from "../../../src/leads/enrich/capabilities";
import { isGenericOnly, matchTaxonomy } from "../../../src/leads/enrich/taxonomy";
import type { SemanticPage, TypedBlock } from "../../../src/intel/types";

const NOW = "2026-07-04T04:00:00.000Z";

function pageOf(over: Partial<SemanticPage>): SemanticPage {
  return {
    sourceUrl: "https://acme.ae/services",
    pageType: "services",
    sectionTree: [],
    typedBlocks: [],
    metadata: {},
    jsonLd: [],
    provenance: { crawlTimestamp: NOW, extractionRoute: "fetch" },
    ...over,
  } as SemanticPage;
}

function block(type: TypedBlock["type"], text: string, links: string[] = []): TypedBlock {
  return {
    id: "b1", type, text, rawEvidence: text, extractionMethod: "heuristic",
    confidence: 0.8, links,
  } as TypedBlock;
}

describe("capability taxonomy", () => {
  it("maps specific synonyms and normalises to canonical ids", () => {
    expect(matchTaxonomy("District cooling and chiller plant O&M")[0]!.capabilityId).toBe("cap-tax.hvac");
    expect(matchTaxonomy("Storage tank fabrication to API 650").map((h) => h.capabilityId)).toContain("cap-tax.mechanical");
    expect(matchTaxonomy("Tier III data center fit-out").map((h) => h.capabilityId)).toContain("cap-tax.data_centre");
  });

  it("generic marketing words never map (services/solutions/engineering...)", () => {
    expect(matchTaxonomy("Engineering Services and Solutions")).toHaveLength(0);
    expect(matchTaxonomy("Leading general contracting company")).toHaveLength(0);
    expect(isGenericOnly("Quality Services and Solutions")).toBe(true);
    expect(isGenericOnly("HVAC maintenance services")).toBe(false);
  });
});

describe("capability extraction", () => {
  it("extracts menu-borne capabilities from nav link slugs", () => {
    const page = pageOf({
      typedBlocks: [
        block("list", "Our divisions", [
          "https://acme.ae/services/hvac-maintenance",
          "https://acme.ae/services/fire-fighting-systems",
          "https://acme.ae/about-us",
        ]),
      ],
    });
    const r = extractCapabilities([page], NOW);
    const ids = r.capabilities.map((c) => c.capabilityId);
    expect(ids).toContain("cap-tax.hvac");
    expect(ids).toContain("cap-tax.fire_systems");
    const hvac = r.capabilities.find((c) => c.capabilityId === "cap-tax.hvac")!;
    expect(hvac.direct).toBe(true); // nav_link is a direct offering claim
    expect(hvac.evidence[0]!.kind).toBe("nav_link");
    expect(hvac.provenance[0]!.sourceTier).toBe("document_sourced"); // never official
  });

  it("extracts from service cards and headings with preserved wording", () => {
    const page = pageOf({
      sectionTree: [{ title: "Substation Construction & Testing", children: [] }] as never,
      typedBlocks: [block("serviceCard", "Design and installation of LV panels and switchgear for industrial clients")],
    });
    const r = extractCapabilities([page], NOW);
    const elec = r.capabilities.find((c) => c.capabilityId === "cap-tax.electrical")!;
    expect(elec).toBeDefined();
    expect(elec.originalWording.some((w) => w.includes("LV panels"))).toBe(true);
    expect(r.capabilities.some((c) => c.capabilityId === "cap-tax.utilities")).toBe(true); // substations
  });

  it("capability documents count as direct high-quality evidence", () => {
    const page = pageOf({
      typedBlocks: [block("downloadableDocument", "Company Profile — NDT and inspection services capability statement")],
    });
    const r = extractCapabilities([page], NOW);
    const cap = r.capabilities.find((c) => c.capabilityId === "cap-tax.specialist_technical")!;
    expect(cap.direct).toBe(true);
    expect(cap.confidence).toBeGreaterThanOrEqual(0.85);
  });

  it("project references are INFERRED, lower-confidence evidence", () => {
    const page = pageOf({
      typedBlocks: [block("projectCard", "Completed wastewater treatment plant expansion for client X")],
    });
    const r = extractCapabilities([page], NOW);
    const water = r.capabilities.find((c) => c.capabilityId === "cap-tax.water")!;
    expect(water.direct).toBe(false);
    expect(water.confidence).toBeLessThan(0.85);
  });

  it("rejects weak marketing copy and records the rejection", () => {
    const page = pageOf({
      typedBlocks: [
        block("serviceCard", "Quality Solutions"),
        block("serviceCard", "Professional Engineering Services"),
      ],
    });
    const r = extractCapabilities([page], NOW);
    expect(r.capabilities).toHaveLength(0);
    expect(r.rejectedGeneric.length).toBeGreaterThan(0);
  });

  it("supports multiple capabilities and rolls children up to inferred parents", () => {
    const page = pageOf({
      typedBlocks: [
        block("serviceCard", "HVAC and district cooling maintenance"),
        block("serviceCard", "Fire alarm and suppression systems"),
        block("serviceCard", "Structured cabling and CCTV installation"),
      ],
    });
    const r = extractCapabilities([page], NOW);
    const ids = r.capabilities.map((c) => c.capabilityId);
    expect(ids).toContain("cap-tax.hvac");
    expect(ids).toContain("cap-tax.fire_systems");
    expect(ids).toContain("cap-tax.systems_integration");
    const mep = r.capabilities.find((c) => c.capabilityId === "cap-tax.mep");
    expect(mep).toBeDefined(); // inferred parent of HVAC
    expect(mep!.direct).toBe(false);
  });

  it("multi-kind corroboration raises confidence", () => {
    const page = pageOf({
      sectionTree: [{ title: "HVAC Services", children: [] }] as never,
      typedBlocks: [block("serviceCard", "Chiller plant maintenance and AHU overhaul")],
    });
    const single = extractCapabilities([pageOf({ typedBlocks: [block("list", "chillers")] })], NOW);
    const multi = extractCapabilities([page], NOW);
    const a = single.capabilities.find((c) => c.capabilityId === "cap-tax.hvac")!;
    const b = multi.capabilities.find((c) => c.capabilityId === "cap-tax.hvac")!;
    expect(b.confidence).toBeGreaterThan(a.confidence);
  });
});

// ── Move-4: contact validation ───────────────────────────────────────────────
import { validateContacts } from "../../../src/leads/enrich/contacts";

describe("contact validation (Move-4)", () => {
  it("drops ZIP+4 and too-short values ingested as phones, keeps real ones", () => {
    const { valid, dropped } = validateContacts([
      { kind: "phone", value: "34626-3065", evidenceText: "", sourceUrl: "https://x.ae", confidence: 0.5 },
      { kind: "phone", value: "+971 4 347 2648", evidenceText: "", sourceUrl: "https://x.ae", confidence: 0.9 },
      { kind: "email", value: "info@x.ae", evidenceText: "", sourceUrl: "https://x.ae", confidence: 0.9 },
    ]);
    expect(dropped.map((d) => d.value)).toEqual(["34626-3065"]);
    expect(valid.map((v) => v.value)).toEqual(["+971 4 347 2648", "info@x.ae"]);
  });

  it("dedupes same-number-different-format phones (Move-4 round 2)", () => {
    const { valid } = validateContacts([
      { kind: "phone", value: "+971 2 634 4435", evidenceText: "", sourceUrl: "https://x.ae", confidence: 0.9 },
      { kind: "phone", value: "+971 2 6344435", evidenceText: "", sourceUrl: "https://x.ae", confidence: 0.9 },
    ]);
    expect(valid).toHaveLength(1);
  });
});

