// D3 — jurisdiction partitioning: id namespacing + the cross-jurisdiction edge
// hard guard (pure checks; the column stamps are proven against the real DB in
// leads:eval-au). Gulf/legacy ids are unprefixed and must behave exactly as
// before the overlay.

import { describe, expect, it } from "vitest";
import { entityIdFor, idJurisdiction, upsertEdge } from "../../../src/leads/graph/store";
import { JurisdictionScopeError } from "../../../src/leads/jurisdiction";

describe("D3 — jurisdiction-partitioned graph ids", () => {
  it("Gulf/legacy ids are unprefixed (unchanged behaviour)", () => {
    expect(entityIdFor("Company", "Alpha Contracting LLC")).toBe("company.alpha_contracting_llc");
    expect(entityIdFor("Company", "Alpha Contracting LLC", "alpha.ae", "gulf")).toBe("company.alpha_ae");
    expect(idJurisdiction("company.alpha_contracting_llc")).toBe("gulf");
  });

  it("NEW Australian ids carry the au: namespace", () => {
    expect(entityIdFor("Company", "Acme Civil Pty Ltd", undefined, "australia")).toBe("au:company.acme_civil_pty_ltd");
    expect(idJurisdiction("au:company.acme_civil_pty_ltd")).toBe("australia");
  });

  it("a cross-jurisdiction edge is REFUSED loudly, before any write", async () => {
    const edge = {
      fromId: "au:company.acme_civil_pty_ltd",
      rel: "WORKED_FOR" as const,
      toId: "buyer.adnoc",
      provenance: [],
      confidence: 0.9,
      firstSeenAt: "2026-07-07T00:00:00Z",
      lastConfirmedAt: "2026-07-07T00:00:00Z",
    };
    await expect(upsertEdge(edge)).rejects.toThrowError(JurisdictionScopeError);
    await expect(upsertEdge(edge)).rejects.toThrowError(/cross-jurisdiction edges are never written/);
  });

  it("a mis-declared edge jurisdiction is refused even when endpoints agree", async () => {
    await expect(
      upsertEdge({
        fromId: "au:company.a", rel: "MENTIONED_IN" as const, toId: "au:document.b",
        jurisdiction: "gulf", provenance: [], confidence: 0.9,
        firstSeenAt: "2026-07-07T00:00:00Z", lastConfirmedAt: "2026-07-07T00:00:00Z",
      }),
    ).rejects.toThrowError(/contradicts its endpoints/);
  });
});
