// Phase-6 Moves 5+7 — document body acquisition + project-chain completion tests.

import { describe, expect, it } from "vitest";
import { documentJobKey, fetchDocumentSafely } from "../../../src/leads/discovery/documentBody";
import { completeProjectChain, type ChainEdgeInput } from "../../../src/leads/graph/projectChainCompletion";

const NOW = "2026-07-04T23:00:00.000Z";

describe("document body acquisition (Move 5)", () => {
  it("accepts a valid PDF, rejects unsupported type, oversized, encrypted archive", () => {
    expect(fetchDocumentSafely({ url: "https://x/a.pdf", declaredType: "pdf", now: NOW, raw: { httpStatus: 200, contentType: "application/pdf", byteLength: 5000 }, maxBytes: 10_000_000 }).ok).toBe(true);
    expect(fetchDocumentSafely({ url: "https://x/a.exe", now: NOW, raw: { httpStatus: 200, contentType: "application/octet-stream", byteLength: 100 }, maxBytes: 10_000_000 }).ok).toBe(false);
    expect(fetchDocumentSafely({ url: "https://x/big.pdf", now: NOW, raw: { httpStatus: 200, contentType: "application/pdf", byteLength: 999_999_999 }, maxBytes: 10_000_000 }).ok).toBe(false);
    const enc = fetchDocumentSafely({ url: "https://x/p.zip", now: NOW, raw: { httpStatus: 200, contentType: "application/zip", byteLength: 100, encryptedArchive: true }, maxBytes: 10_000_000 });
    expect(enc.ok).toBe(false);
    if (!enc.ok) expect(enc.reason).toBe("encrypted_archive");
  });

  it("rejects a type-spoof (extension ≠ served MIME) and dedups by hash", () => {
    const spoof = fetchDocumentSafely({ url: "https://x/a.pdf", declaredType: "pdf", now: NOW, raw: { httpStatus: 200, contentType: "application/zip", byteLength: 100 }, maxBytes: 10_000_000 });
    expect(spoof.ok).toBe(false);
    if (!spoof.ok) expect(spoof.reason).toBe("type_mismatch");
    const seen = new Set<string>(["h1"]);
    const dup = fetchDocumentSafely({ url: "https://x/a.pdf", declaredType: "pdf", now: NOW, raw: { httpStatus: 200, contentType: "application/pdf", byteLength: 100 }, maxBytes: 10_000_000, contentHash: "h1", seenHashes: seen });
    expect(dup.ok).toBe(false);
  });

  it("documentJobKey is deterministic", () => {
    expect(documentJobKey("https://x/a.pdf")).toBe(documentJobKey("https://x/a.pdf"));
  });
});

describe("project-chain completion (Move 7)", () => {
  function edge(role: string, status: ChainEdgeInput["status"] = "accepted_direct", freshDays = 30): ChainEdgeInput { return { role, status, freshDays }; }

  it("fills slots from accepted edges; direct beats inferred; nothing invented", () => {
    const chain = completeProjectChain("project.dc1", [edge("owner"), edge("epc"), edge("consultant", "accepted_inferred"), edge("consultant", "accepted_direct")], { staleDays: 180, maxResearchActions: 3 });
    expect(chain.owner).toBe("direct");
    expect(chain.epc).toBe("direct");
    expect(chain.consultant).toBe("direct"); // direct upgraded over inferred
    expect(chain.suppliers).toBe("unknown"); // not invented
    expect(chain.completeness).toBeGreaterThan(0);
  });

  it("reports missing links + ONE bounded research action per highest-value gap (capped)", () => {
    const chain = completeProjectChain("project.dc2", [edge("owner")], { staleDays: 180, maxResearchActions: 3 });
    expect(chain.missingLinks).toContain("epc");
    expect(chain.nextBestResearchActions.length).toBeLessThanOrEqual(3);
    expect(chain.nextBestResearchActions[0]).toMatch(/epc/i); // highest-value first
  });

  it("empty chain is all-unknown with 0 completeness (no fabrication)", () => {
    const chain = completeProjectChain("project.empty", [], { staleDays: 180, maxResearchActions: 3 });
    expect(chain.completeness).toBe(0);
    expect(chain.owner).toBe("unknown");
  });

  it("evidence freshness reflects the freshest edge vs staleness window", () => {
    expect(completeProjectChain("p", [edge("owner", "accepted_direct", 10)], { staleDays: 180, maxResearchActions: 2 }).evidenceFreshness).toBe("direct");
    expect(completeProjectChain("p", [edge("owner", "accepted_direct", 400)], { staleDays: 180, maxResearchActions: 2 }).evidenceFreshness).toBe("inferred");
  });
});
