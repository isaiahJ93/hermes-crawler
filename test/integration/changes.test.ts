import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { pingDb, closeDb } from "../../src/db/pg";
import { _truncate, _countEvents } from "../../src/changes/store";
import { recordAndDiff, getChanges, getHistory } from "../../src/changes/detect";
import type { ScrapeResult } from "../../src/types";

/**
 * Change detection against the Postgres system-of-record. Skips (loudly) if no DB
 * is reachable, so the suite still runs on hosts without Postgres.
 */
let dbUp = false;

function makeResult(url: string, cleanedText: string, status: ScrapeResult["status"] = "success"): ScrapeResult {
  return {
    sourceUrl: url,
    extractedLinks: [],
    discoveredDocuments: [],
    cleanedText,
    cleanedMarkdown: cleanedText,
    contentHash: "sha256:" + Buffer.from(cleanedText).toString("hex").slice(0, 16),
    extractionMethod: "fetch",
    rendered: false,
    crawlTimestamp: new Date().toISOString(),
    status,
    metadata: {},
    provenance: { sourceUrl: url, engine: "fetch", proxyUsed: false, rendered: false, fetchedAt: new Date().toISOString() },
  };
}

const BODY = "Acme supplies chilled-water CRAC units for hyperscale data centres across the region. ".repeat(4);

describe("change detection (Postgres SoR)", () => {
  beforeAll(async () => {
    dbUp = await pingDb();
    if (!dbUp) {
      console.warn("[changes.test] Postgres unreachable — skipping DB change-detection tests.");
      return;
    }
    await _truncate();
  });
  afterAll(async () => {
    if (dbUp) await closeDb();
  });

  it("new → same → changed with change events recorded", async () => {
    if (!dbUp) return;
    const url = "https://supplier.example/products/cooling";

    const first = await recordAndDiff(makeResult(url, BODY + " v1 unique content here"));
    expect(first.changeStatus).toBe("new");

    const second = await recordAndDiff(makeResult(url, BODY + " v1 unique content here"));
    expect(second.changeStatus).toBe("same");
    expect(second.previousContentHash).toBeDefined();

    const third = await recordAndDiff(makeResult(url, "Totally different: modular UPS and switchgear for hospitals."));
    expect(third.changeStatus).toBe("changed");

    const rec = await getChanges(url);
    // history holds the 'new' + the 'changed' events (not the unchanged 'same')
    const kinds = (await getHistory(url)).map(h => h.kind);
    expect(kinds).toEqual(["new", "changed"]);
    expect(rec?.lastChangedAt).toBeDefined();
  });

  it("BOILERPLATE-ONLY change is classified 'same' (not a false 'changed')", async () => {
    if (!dbUp) return;
    const url = "https://gov.example/tenders/list";
    const v1 = `${BODY}\nLast updated 12 June 2026. 4,201 results. © 2026 Dept.`;
    const v2 = `${BODY}\nLast updated 3 July 2026. 4,233 results. © 2026 Dept.`;

    expect((await recordAndDiff(makeResult(url, v1))).changeStatus).toBe("new");
    const second = await recordAndDiff(makeResult(url, v2));
    expect(second.changeStatus).toBe("same"); // only dates/counters changed
  });

  it("INVARIANT: a 'same' verdict emits NO reprocess event (cost guard)", async () => {
    if (!dbUp) return;
    const url = "https://supplier.example/invariant";
    await recordAndDiff(makeResult(url, BODY + " stable body"));
    expect(await _countEvents(url)).toBe(1); // the initial 'new'
    // Two more identical + a boilerplate-only variant — none should add an event.
    await recordAndDiff(makeResult(url, BODY + " stable body"));
    await recordAndDiff(makeResult(url, BODY + " stable body\nUpdated 9 September 2026. 7,777 views."));
    expect(await _countEvents(url)).toBe(1);
  });

  it("collapses www/protocol variants to one tracked source", async () => {
    if (!dbUp) return;
    const a = await recordAndDiff(makeResult("https://www.acme.example/x", BODY + " same"));
    expect(a.changeStatus).toBe("new");
    const b = await recordAndDiff(makeResult("http://acme.example/x", BODY + " same"));
    expect(b.changeStatus).toBe("same");
  });

  it("does not track failed scrapes", async () => {
    if (!dbUp) return;
    const r = await recordAndDiff(makeResult("https://x.example/gone", "", "failed"));
    expect(r.changeStatus).toBeUndefined();
    expect(await getChanges("https://x.example/gone")).toBeUndefined();
  });
});
