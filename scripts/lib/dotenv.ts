// Side-effect .env loader for CLI scripts (same convention as h2h-bench.ts /
// h2h-domain.ts: no dependency, real environment ALWAYS wins, quotes stripped).
// Import this FIRST — before anything that reads src/config.ts at module init
// (e.g. src/db/pg.ts constructs its Pool from config.DATABASE_URL on import).
// This is how the approved DATABASE_URL pin (.env) reaches the leads CLIs
// without hard-coding a port in source.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const f = path.resolve(".env");
if (existsSync(f)) {
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m) continue;
    const [, k, vRaw] = m;
    if (process.env[k!] === undefined) process.env[k!] = vRaw!.replace(/^["']|["']$/g, "");
  }
}
