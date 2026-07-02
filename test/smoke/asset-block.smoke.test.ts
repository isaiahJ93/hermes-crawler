import { describe, it, expect, beforeAll } from "vitest";
import { config, renderAvailable } from "../../src/config";
import { resolveRenderUrl } from "../../src/scrape/engines/render";

/**
 * Asset blocking is a COST control: blocking images/media/fonts/trackers cuts
 * proxy bandwidth (= dollars), not just latency. This asserts bytesTransferred
 * with the blocklist ON is materially lower than OFF on a media-heavy page.
 * Requires the render service (RENDER_SERVICE_URL) up.
 */
const MEDIA_HEAVY = "https://en.wikipedia.org/wiki/Lion";

async function renderBytes(blockAssets: boolean): Promise<number> {
  const res = await fetch(resolveRenderUrl(config.RENDER_SERVICE_URL!), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: MEDIA_HEAVY, timeout: 30000, block_assets: blockAssets }),
  });
  const json = (await res.json()) as { bytesTransferred?: number; content?: string };
  return json.bytesTransferred ?? 0;
}

describe("render asset blocking cuts bytes transferred", () => {
  beforeAll(() => {
    if (!renderAvailable()) throw new Error("RENDER_SERVICE_URL not set — start the render service for this test.");
  });

  it("bytes with blocking ON are materially lower than OFF", async () => {
    const off = await renderBytes(false);
    const on = await renderBytes(true);
    expect(off).toBeGreaterThan(0);
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThan(off); // strictly fewer bytes
    // material: at least a 25% reduction on a media-heavy page
    expect(on).toBeLessThan(off * 0.75);
  }, 90000);
});
