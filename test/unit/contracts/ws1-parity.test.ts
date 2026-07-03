// WS1 enum parity — GATE test (M1).
//
// The tenderready app file is the single source of truth for RequirementKind,
// SourceTier, VerificationStatus, EvidenceStrength and SupplierClass. This test
// parses that source and compares member-for-member (exact order) against the
// contracts mirror. ANY drift is a gate failure — do not weaken this test; fix
// the mirror (or stop, if the app changed under you).

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EVIDENCE_STRENGTHS,
  REQUIREMENT_KINDS,
  SOURCE_TIERS,
  SUPPLIER_CLASSES_MIRROR,
  VERIFICATION_STATUSES,
  WS1_SOURCE_FILE,
} from "../../../src/contracts/ws1-mirror";

const sourcePath = process.env.TENDERREADY_TYPES ?? WS1_SOURCE_FILE;

function unionMembers(source: string, typeName: string): string[] {
  // Terminate on `";` (closing quote + semicolon) — a bare `;` appears inside
  // the app file's inline comments and would truncate the union.
  const match = source.match(new RegExp(`export type ${typeName} =([\\s\\S]*?";)`));
  const body = match?.[1];
  if (!body) throw new Error(`type ${typeName} not found in ${sourcePath}`);
  const literals = body.match(/"([^"]+)"/g);
  if (!literals) throw new Error(`no literals found for ${typeName}`);
  return literals.map((l) => l.replace(/"/g, ""));
}

describe("WS1 enum parity (LOCKED in tenderready app)", () => {
  const source = readFileSync(sourcePath, "utf8");

  it("RequirementKind matches verbatim", () => {
    expect([...REQUIREMENT_KINDS]).toEqual(unionMembers(source, "RequirementKind"));
  });

  it("SourceTier matches verbatim", () => {
    expect([...SOURCE_TIERS]).toEqual(unionMembers(source, "SourceTier"));
  });

  it("VerificationStatus matches verbatim", () => {
    expect([...VERIFICATION_STATUSES]).toEqual(unionMembers(source, "VerificationStatus"));
  });

  it("EvidenceStrength matches verbatim", () => {
    expect([...EVIDENCE_STRENGTHS]).toEqual(unionMembers(source, "EvidenceStrength"));
  });

  it("SupplierClass matches verbatim", () => {
    expect([...SUPPLIER_CLASSES_MIRROR]).toEqual(unionMembers(source, "SupplierClass"));
  });

  it("app still deliberately excludes a fused readiness score on BuyerProfile", () => {
    expect(source).toMatch(/DELIBERATELY no fused readiness score/);
  });
});
