// M4 — cross-model QA independence lint (HARD RULE).
//
// An auditor must run a different model FAMILY from every producer it reviews.
// A same-family pairing is a lint failure. Reads the live profile configs —
// deterministic, no LLM.
//
//   npm run team:model-lint

import { existsSync, readFileSync } from "node:fs";

const PROFILES = "/Users/isaiah/.hermes/profiles";
const PRODUCERS = [
  "tenderreadyevidence",
  "regcomplianceintel",
  "deepseekresearch",
  // Jurisdiction-separated Vaultry intelligence producers (profile rename +
  // AU creation, workstream A): both reviewed by the Anthropic audit lane.
  "vaultrygulfintelligence",
  "vaultryaustraliaintelligence",
];
// auditor → { reviews, family? }
//   reviews: producers this auditor reviews
//   family:  set ONLY for external audit lanes that are not hermes profiles
//            (no config.yaml to read) — e.g. Claude Code CLI on Anthropic OAuth
//            spawned via ACP. When absent, the family is read from the
//            auditor's live profile config like any producer.
const AUDITORS: Record<string, { reviews: string[]; family?: string }> = {
  chiefresearcher: { reviews: ["regcomplianceintel", "deepseekresearch"] },
  requirementauditor: { reviews: ["tenderreadyevidence"] },
  "claude-code-audit": {
    reviews: ["vaultrygulfintelligence", "vaultryaustraliaintelligence"],
    family: "anthropic",
  },
};

function modelOf(profile: string): { model: string; family: string } {
  const path = `${PROFILES}/${profile}/config.yaml`;
  // A profile without its own config inherits the root default (gpt-5.5/codex).
  const text = existsSync(path)
    ? readFileSync(path, "utf8")
    : readFileSync("/Users/isaiah/.hermes/config.yaml", "utf8");
  const modelMatch = text.match(/^model:\s*$[\s\S]*?^\s+default:\s*(\S+)/m) ?? text.match(/^\s*default:\s*(\S+)/m);
  const model = modelMatch?.[1] ?? "unknown";
  const family = model.startsWith("claude")
    ? "anthropic"
    : model.startsWith("gpt")
      ? "openai"
      : model.startsWith("qwen")
        ? "qwen"
        : model.startsWith("deepseek")
          ? "deepseek"
          : `unknown(${model})`;
  return { model, family };
}

function main(): number {
  let failed = false;
  for (const producer of PRODUCERS) {
    const { model, family } = modelOf(producer);
    console.log(`producer  ${producer.padEnd(22)} ${model} [${family}]`);
  }
  for (const [auditor, spec] of Object.entries(AUDITORS)) {
    const a = spec.family
      ? { model: `${auditor} (external lane)`, family: spec.family }
      : modelOf(auditor);
    console.log(`auditor   ${auditor.padEnd(22)} ${a.model} [${a.family}]`);
    for (const producer of spec.reviews) {
      const p = modelOf(producer);
      if (a.family === p.family) {
        failed = true;
        console.log(`  FAIL  ${auditor} [${a.family}] audits ${producer} [${p.family}] — same model family`);
      } else {
        console.log(`  ok    reviews ${producer} [${p.family}] — independent`);
      }
    }
  }
  console.log(failed ? "\nFAIL — same-family QA pairing detected" : "\nPASS — cross-model QA independence holds");
  return failed ? 1 : 0;
}

process.exit(main());
