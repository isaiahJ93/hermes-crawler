// M2 transformer tests — the "schemas compile against the ADGPG + Bahrain
// fixtures" gate, plus gulf-map mapping-table completeness over the REAL CSV
// and the P1-conservative demotion behaviour.

import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lintArtifact } from "../../../src/contracts/lint";
import { transformAdapterRun } from "../../../src/contracts/transform/opportunity";
import {
  parseCsv,
  transformGulfMap,
  type ReverifyMap,
} from "../../../src/contracts/transform/gulfmap";
import type { AdapterRunResult } from "../../../src/adapters/types";

const ADGPG = ".data/adapters/abudhabi_adgpg.json";
const BAHRAIN = ".data/adapters/bahrain_tenderboard.json";
const GULF_CSV = "/Users/isaiah/tenderready/lib/evidence-maps/gulf-general.source.csv";

describe("adapter → OpportunityPackage (real fixtures)", () => {
  for (const file of [ADGPG, BAHRAIN]) {
    it(`transforms ${file} and every artifact lints clean`, () => {
      expect(existsSync(file), `${file} missing — run the adapter first`).toBe(true);
      const run = JSON.parse(readFileSync(file, "utf8")) as AdapterRunResult;
      const { packages, bundles, coverage } = transformAdapterRun(run, "job.test");
      expect(packages.length).toBe(run.records.length);
      for (const pkg of packages) {
        const result = lintArtifact("opportunity_package", pkg);
        expect(result.errors, `${pkg.opportunityId}: ${JSON.stringify(result.errors)}`).toEqual([]);
      }
      for (const bundle of bundles) {
        expect(lintArtifact("source_document_bundle", bundle).ok).toBe(true);
      }
      expect(lintArtifact("coverage_report", coverage).ok).toBe(true);
    });
  }

  it("render-mode records get browser_retrieval, api/fetch get headless_fetch", () => {
    const run = JSON.parse(readFileSync(BAHRAIN, "utf8")) as AdapterRunResult;
    const { packages } = transformAdapterRun(run, "job.test");
    const byMode = new Map(
      run.records.map((r, i) => [packages[i]!.opportunityId, r.extractionMode]),
    );
    for (const pkg of packages) {
      const mode = byMode.get(pkg.opportunityId);
      const expected = mode === "render" ? "browser_retrieval" : "headless_fetch";
      expect(pkg.buyer.source.retrievalTier).toBe(expected);
    }
  });
});

const CSV_HEADER =
  "region,country,sector,vertical,buyer_environment,buyer_or_program,evidence_category,document_or_evidence,description,required_level,expiry_applicable,typical_expiry_or_renewal_period,internal_owner,evidence_use_case,Vaultry_can_manage,requires_external_adviser_or_certifier,source_type,source_url,source_name,source_date,source_confidence,notes,date_researched";

function csvOf(rows: string[]): string {
  return [CSV_HEADER, ...rows].join("\n");
}

const NOW = "2026-07-03T06:00:00Z";

describe("gulf map → RequirementPackage", () => {
  it("mandatory + buyer-portal + retrievable ⇒ mandatory_gate; regulator-sourced mandatory is demoted with a gate_promotion queue item", () => {
    const csv = csvOf([
      `Gulf,UAE,General,ADNOC suppliers,ADNOC Supplier Hub registration,ADNOC Supplier Hub,Company / legal entity,Trade licence,desc,mandatory,yes,annual,PRO,reg,yes,yes,Official buyer portal,https://a.example/reg,ADNOC Hub,UNKNOWN,high,notes,2026-06-27`,
      `Gulf,UAE,General,UAE suppliers,Tax registration,Federal Tax Authority,Financial / tax / admin,TRN certificate,desc,mandatory,no,,Finance,tax,yes,yes,Official government portal,https://b.example/tax,FTA,UNKNOWN,high,notes,2026-06-27`,
    ]);
    const reverify: ReverifyMap = {
      "https://a.example/reg": { retrievalTier: "headless_fetch", fetchedAt: NOW },
      "https://b.example/tax": { retrievalTier: "headless_fetch", fetchedAt: NOW },
    };
    const [pkgAdnoc, pkgGulf] = [
      ...transformGulfMap(csv, reverify, { jobId: "job.t" }),
    ].sort((a, b) => a.buyerId.localeCompare(b.buyerId));
    expect(pkgAdnoc!.buyerId).toBe("buyer.adnoc.general");
    expect(pkgAdnoc!.requirements[0]!.requirementStrength).toBe("mandatory_gate");
    expect(pkgAdnoc!.requirements[0]!.requirementLayer).toBe("portal_registration");
    expect(lintArtifact("requirement_package", pkgAdnoc!).ok).toBe(true);

    expect(pkgGulf!.buyerId).toBe("buyer.gulf.general");
    const demoted = pkgGulf!.requirements[0]!;
    expect(demoted.requirementStrength).toBe("common_expectation");
    expect(demoted.sourceTier).toBe("inferred_from_similar");
    expect(demoted.changeHistory.length).toBe(1);
    expect(pkgGulf!.humanReviewQueue.some((q) => q.kind === "gate_promotion")).toBe(true);
    expect(lintArtifact("requirement_package", pkgGulf!).ok).toBe(true);
  });

  it("blocked-now sources stay honest: blocked tier, no gate, queue item, unverified", () => {
    const csv = csvOf([
      `Gulf,UAE,General,ADNOC suppliers,ADNOC Supplier Hub registration,ADNOC Supplier Hub,Company / legal entity,Ownership details,desc,mandatory,no,,Legal,reg,yes,no,Official buyer PDF,https://c.example/manual.pdf,Manual,UNKNOWN,high,notes,2026-06-27`,
    ]);
    const reverify: ReverifyMap = {
      "https://c.example/manual.pdf": {
        retrievalTier: "blocked",
        fetchedAt: NOW,
        blockSignature: "imperva_tspd_200",
      },
    };
    const [pkg] = transformGulfMap(csv, reverify, { jobId: "job.t" });
    const req = pkg!.requirements[0]!;
    expect(req.requirementStrength).toBe("common_expectation"); // P1 demotion
    expect(req.retrievalTier).toBe("blocked");
    expect(req.exactSourceWording).toBe("UNKNOWN");
    expect(req.humanReviewRequired).toBe(true);
    expect(req.verificationStatus).toBe("unverified");
    expect(pkg!.humanReviewQueue[0]!.kind).toBe("blocked_source");
    expect(pkg!.humanReviewQueue[0]!.source?.blockSignature).toBe("imperva_tspd_200");
    expect(lintArtifact("requirement_package", pkg!).ok).toBe(true);
  });

  it("ICV rows land in local_content as competitive_advantage unless buyer-backed mandatory (P5)", () => {
    const csv = csvOf([
      `Gulf,UAE,General,ADNOC suppliers,ICV programme,ADNOC ICV Program,UAE ICV / local content,UAE National ICV certificate,desc,mandatory,yes,annual,Finance,icv,yes,yes,Official program-owner webpage,https://d.example/icv,MoIAT,UNKNOWN,high,ICV cert,2026-06-27`,
    ]);
    const reverify: ReverifyMap = {
      "https://d.example/icv": { retrievalTier: "headless_fetch", fetchedAt: NOW },
    };
    const [pkg] = transformGulfMap(csv, reverify, { jobId: "job.t" });
    const req = pkg!.requirements[0]!;
    expect(req.requirementCategory).toBe("local_content");
    expect(req.requirementStrength).toBe("competitive_advantage");
    expect(req.applicability.jurisdiction).toBe("UAE");
    expect(lintArtifact("requirement_package", pkg!).ok).toBe(true);
  });

  it("refuses to run when a source_url has no reverification entry (no silent defaults)", () => {
    const csv = csvOf([
      `Gulf,UAE,General,x,y,ADNOC Supplier Hub,Company / legal entity,Doc,desc,common,no,,Owner,use,yes,no,Official buyer portal,https://e.example/,S,UNKNOWN,high,n,2026-06-27`,
    ]);
    expect(() => transformGulfMap(csv, {}, { jobId: "job.t" })).toThrow(/reverification map missing/);
  });

  it("REAL CSV: mapping tables are complete over all 79 rows and output lints clean (stub reverify)", () => {
    expect(existsSync(GULF_CSV), `${GULF_CSV} missing`).toBe(true);
    const csv = readFileSync(GULF_CSV, "utf8");
    const rows = parseCsv(csv);
    expect(rows.length).toBe(79);
    const reverify: ReverifyMap = Object.fromEntries(
      [...new Set(rows.map((r) => (r.source_url ?? "").trim()).filter(Boolean))].map((u) => [
        u,
        { retrievalTier: "headless_fetch" as const, fetchedAt: NOW },
      ]),
    );
    const packages = transformGulfMap(csv, reverify, { jobId: "job.t" });
    expect(packages.length).toBeGreaterThanOrEqual(2);
    let total = 0;
    for (const pkg of packages) {
      total += pkg.requirements.length;
      const result = lintArtifact("requirement_package", pkg);
      expect(result.errors, `${pkg.buyerId}: ${JSON.stringify(result.errors.slice(0, 3))}`).toEqual([]);
      for (const req of pkg.requirements) {
        expect(req.exactSourceWording).toBe("UNKNOWN"); // never fabricated
      }
    }
    expect(total).toBe(79);
  });
});
