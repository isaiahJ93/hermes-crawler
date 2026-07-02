import { bahrainTenderBoardAdapter } from "./bahrain-tenderboard";
import { abuDhabiAdgpgAdapter } from "./abudhabi-adgpg";
import type { SourceAdapter } from "./types";

export * from "./types";

/** Registry of source adapters, keyed by name. */
export const ADAPTERS: Record<string, SourceAdapter> = {
  [bahrainTenderBoardAdapter.name]: bahrainTenderBoardAdapter,
  [abuDhabiAdgpgAdapter.name]: abuDhabiAdgpgAdapter,
};

export function getAdapter(name: string): SourceAdapter | undefined {
  return ADAPTERS[name];
}
