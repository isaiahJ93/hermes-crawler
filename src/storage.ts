import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { config } from "./config";

/**
 * Persist raw bytes (HTML or a downloaded document) to local storage and return
 * the absolute path. Replaces Firecrawl's GCS storage. rawHtmlPath in the output
 * points here so provenance always survives.
 */
export async function persistRaw(
  sourceUrl: string,
  ext: string,
  data: Buffer | string,
  stampMs: number,
): Promise<string> {
  const dir = path.resolve(config.STORAGE_DIR, "raw");
  await mkdir(dir, { recursive: true });
  const hash = createHash("sha256").update(sourceUrl).digest("hex").slice(0, 32);
  const filePath = path.join(dir, `${hash}-${stampMs}${ext}`);
  await writeFile(filePath, data);
  return filePath;
}
