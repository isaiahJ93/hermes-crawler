// Contracts lint CLI (M1) — the fail-closed gate every team artifact passes
// before a kanban task may move to `review`.
//
//   npm run contracts:lint -- <file.json> --type <artifactType>
//   npm run contracts:lint -- <file.json>            (type inferred from filename)
//
// Exit codes: 0 = lint-clean, 1 = findings (fix-and-relint, never bypass),
// 2 = usage/read error.

import { readFileSync } from "node:fs";
import { lintArtifact } from "../src/contracts/lint";
import type { ArtifactType } from "../src/contracts/schemas";
import { SCHEMAS } from "../src/contracts/schemas";

function inferType(file: string): ArtifactType | undefined {
  const base = file.toLowerCase();
  const candidates = Object.keys(SCHEMAS) as ArtifactType[];
  // Longest-name-first so "requirement_package" wins over "requirement".
  candidates.sort((a, b) => b.length - a.length);
  return candidates.find((t) => base.includes(t));
}

function main(): number {
  const args = process.argv.slice(2);
  const typeIdx = args.indexOf("--type");
  const explicit = typeIdx >= 0 ? (args[typeIdx + 1] as ArtifactType) : undefined;
  const files = args.filter((a, i) => a !== "--type" && i !== typeIdx + 1);
  if (files.length === 0) {
    console.error("usage: contracts-lint <file.json> [...files] [--type <artifactType>]");
    console.error(`artifact types: ${Object.keys(SCHEMAS).join(", ")}`);
    return 2;
  }
  let failed = false;
  for (const file of files) {
    const type = explicit ?? inferType(file);
    if (!type || !SCHEMAS[type]) {
      console.error(`${file}: cannot infer artifact type — pass --type <artifactType>`);
      return 2;
    }
    let value: unknown;
    try {
      value = JSON.parse(readFileSync(file, "utf8"));
    } catch (err) {
      console.error(`${file}: unreadable/unparseable — ${(err as Error).message}`);
      return 2;
    }
    const items: Array<[unknown, string]> = Array.isArray(value)
      ? (value as unknown[]).map((v, i) => [v, `${file}[${i}]`] as [unknown, string])
      : [[value, file]];
    for (const [item, label] of items) {
      const result = lintArtifact(type, item);
      if (result.ok) {
        console.log(`PASS  ${label}  (${type})`);
      } else {
        failed = true;
        console.log(`FAIL  ${label}  (${type}) — ${result.errors.length} finding(s)`);
        for (const e of result.errors) {
          console.log(`      [${e.rule}] ${e.path}: ${e.message}`);
        }
      }
    }
  }
  return failed ? 1 : 0;
}

process.exit(main());
