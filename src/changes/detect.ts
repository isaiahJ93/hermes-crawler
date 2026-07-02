import { getSource, upsert, getRecord } from "./store";
import { fingerprint, hammingHex, SIMHASH_THRESHOLD } from "./normalize";
import type { ChangeRecord, ChangeStatus, ScrapeResult } from "../types";

/**
 * Record a scrape and decide its change verdict with a MEANINGFUL-DIFF layer, not
 * a raw content-hash floor:
 *   1. normalized-hash equal  → "same"  (date/counter/footer/whitespace noise)
 *   2. SimHash within threshold → "same" (a few tokens / reordered lists)
 *   3. otherwise → "changed"
 * This keeps false-positive "changed" (and the Hermes reprocessing they trigger)
 * down at monitoring volume.
 */
export async function recordAndDiff(result: ScrapeResult): Promise<ScrapeResult> {
  if (result.status === "failed") return result;

  const cleaned = result.cleanedText || result.cleanedMarkdown || "";
  const fp = fingerprint(cleaned, result.contentHash);
  const atMs = Date.parse(result.crawlTimestamp) || Date.now();

  const prev = await getSource(result.sourceUrl);

  let changeStatus: ChangeStatus;
  if (!prev) {
    changeStatus = "new";
  } else if (prev.normalizedHash === fp.normalizedHash) {
    changeStatus = "same";
  } else if (prev.simhash && hammingHex(prev.simhash, fp.simhash) <= SIMHASH_THRESHOLD) {
    changeStatus = "same"; // difference is below the meaningful threshold
  } else {
    changeStatus = "changed";
  }

  await upsert(result.sourceUrl, fp, changeStatus, atMs);

  return {
    ...result,
    changeStatus,
    previousContentHash: prev?.contentHash,
    normalizedContentHash: fp.normalizedHash,
  };
}

export async function getChanges(url: string): Promise<ChangeRecord | undefined> {
  return getRecord(url);
}

export async function getHistory(url: string): Promise<ChangeRecord["history"]> {
  const rec = await getRecord(url);
  return rec?.history ?? [];
}
