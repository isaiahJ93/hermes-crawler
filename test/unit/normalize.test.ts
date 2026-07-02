import { describe, it, expect } from "vitest";
import {
  normalizeForDiff,
  fingerprint,
  simhash64,
  hammingHex,
  SIMHASH_THRESHOLD,
} from "../../src/changes/normalize";

/**
 * The meaningful-diff proof, DB-free. A raw content hash flips on any byte; these
 * assert that rotating boilerplate (dates, counters, footer years) and reordered
 * lists normalize/collapse to "same", while genuine content edits do not.
 */
describe("normalizeForDiff", () => {
  it("collapses dates, times, counters, and copyright years to placeholders", () => {
    const a = "Updated 2026-06-30 · 1,234 views · © 2026 Acme Ltd";
    const b = "Updated 2026-07-01 · 1,240 views · © 2027 Acme Ltd";
    expect(normalizeForDiff(a)).toBe(normalizeForDiff(b));
  });
});

describe("fingerprint (content-hash floor vs meaningful diff)", () => {
  const bodyA = "Acme supplies chilled-water CRAC units for hyperscale data centres across the region. ".repeat(4);

  it("boilerplate-only change ⇒ identical normalized hash ⇒ same", () => {
    const p1 = `${bodyA}\nLast updated 12 June 2026. 4,201 downloads. © 2026 Acme.`;
    const p2 = `${bodyA}\nLast updated 3 July 2026. 4,233 downloads. © 2026 Acme.`;
    const f1 = fingerprint(p1, "sha256:raw1");
    const f2 = fingerprint(p2, "sha256:raw2");
    // raw content hashes differ (the floor would say "changed")...
    expect(f1.contentHash).not.toBe(f2.contentHash);
    // ...but the meaningful-diff hashes are identical.
    expect(f1.normalizedHash).toBe(f2.normalizedHash);
  });

  it("reordered list ⇒ SimHash within threshold ⇒ same", () => {
    const p1 = "featured suppliers: alpha corp, beta industries, gamma engineering, delta systems";
    const p2 = "featured suppliers: delta systems, gamma engineering, alpha corp, beta industries";
    const f1 = fingerprint(p1);
    const f2 = fingerprint(p2);
    expect(hammingHex(f1.simhash, f2.simhash)).toBeLessThanOrEqual(SIMHASH_THRESHOLD);
  });

  it("genuine content change ⇒ different normalized hash AND large SimHash distance", () => {
    const p1 = "Acme supplies chilled-water CRAC units for hyperscale data centres.";
    const p2 = "Beta Corp offers modular UPS and switchgear for regional hospitals and universities.";
    const f1 = fingerprint(p1);
    const f2 = fingerprint(p2);
    expect(f1.normalizedHash).not.toBe(f2.normalizedHash);
    expect(hammingHex(f1.simhash, f2.simhash)).toBeGreaterThan(SIMHASH_THRESHOLD);
  });

  it("simhash is stable/deterministic", () => {
    expect(simhash64("the quick brown fox")).toBe(simhash64("the quick brown fox"));
  });
});
