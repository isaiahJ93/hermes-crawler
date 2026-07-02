/**
 * OPTIONAL blinded LLM judge — a SECONDARY signal only. It never feeds the
 * deterministic scores (score.ts) or the head-to-head class (classify.ts); it is
 * reported alongside them so a reader can see whether a model agrees.
 *
 * Blinding protocol:
 *  - The judge sees the gold requirements + Output A + Output B.
 *  - Which of A/B is Hermes vs Firecrawl is RANDOMIZED per URL and withheld.
 *  - The mapping is un-blinded only AFTER the judge returns its scores.
 *
 * Default OFF. Enabled only when JUDGE_API_URL (+ JUDGE_API_KEY) is set — e.g.
 * an Anthropic-compatible /v1/messages endpoint or the local Claude Max proxy.
 * If unconfigured, judgeAvailable() is false and the runner skips it cleanly.
 */
import { redactBenchSecrets } from "./redact";
import { stripMarkdown } from "./normalize";
import type { GoldReference } from "./gold";
import type { NormalizedResult, ProviderName } from "./types";

export interface JudgeVerdict {
  completenessA: number; // 0..1
  cleanlinessA: number;
  usabilityA: number;
  completenessB: number;
  cleanlinessB: number;
  usabilityB: number;
  preferred: "A" | "B" | "tie";
  rationaleRedacted: string;
}

export interface JudgeResult {
  available: true;
  /** True identities, revealed only after scoring. */
  mapping: { A: ProviderName; B: ProviderName };
  verdict: JudgeVerdict;
  /** Preference translated back to provider identity. */
  preferredProvider: ProviderName | "tie";
}

export type JudgeOutcome = JudgeResult | { available: false; reason: string };

export function judgeAvailable(): boolean {
  return !!process.env.JUDGE_API_URL;
}

/** Injectable model call — returns raw model text. Default: Anthropic /v1/messages shape. */
export type JudgeCall = (prompt: string) => Promise<string>;

const CAP = 6000; // chars of each output shown to the judge (keeps prompt bounded)

function buildPrompt(gold: GoldReference | undefined, a: string, b: string, url: string): string {
  const reqs = gold
    ? [
        gold.requiredTitleSubstr ? `- Title should include: ${gold.requiredTitleSubstr}` : "",
        gold.expectedHeadings.length ? `- Expected headings: ${gold.expectedHeadings.join("; ")}` : "",
        gold.keyFacts.length ? `- Key facts that should appear: ${gold.keyFacts.join("; ")}` : "",
        gold.mustNotOmit.length ? `- Must NOT be omitted: ${gold.mustNotOmit.join("; ")}` : "",
        gold.isChallenge ? "- NOTE: this URL is a known bot-challenge wall. The CORRECT output is to report a challenge and NOT fabricate content." : "",
      ].filter(Boolean).join("\n")
    : "- No gold reference; judge on general completeness, cleanliness, and usability of the extracted content.";

  return `You are a blinded evaluator of web-content extraction. Two systems (A and B) extracted the same URL. You do NOT know which system is which. Score each on completeness, cleanliness, and usability from 0.0 to 1.0.

URL: ${url}

Requirements / gold reference:
${reqs}

--- OUTPUT A (first ${CAP} chars) ---
${a.slice(0, CAP)}

--- OUTPUT B (first ${CAP} chars) ---
${b.slice(0, CAP)}

Respond with ONLY compact JSON, no prose:
{"completenessA":0.0,"cleanlinessA":0.0,"usabilityA":0.0,"completenessB":0.0,"cleanlinessB":0.0,"usabilityB":0.0,"preferred":"A|B|tie","rationale":"one sentence"}`;
}

/** Default judge call: Anthropic-compatible messages endpoint (env-driven). */
export const defaultJudgeCall: JudgeCall = async (prompt: string) => {
  const url = process.env.JUDGE_API_URL!;
  const model = process.env.JUDGE_MODEL ?? "claude-sonnet-5";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.JUDGE_API_KEY) {
    headers["x-api-key"] = process.env.JUDGE_API_KEY;
    headers["anthropic-version"] = "2023-06-01";
  }
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ model, max_tokens: 400, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json()) as { content?: Array<{ text?: string }>; completion?: string };
  return json.content?.map(c => c.text ?? "").join("") ?? json.completion ?? "";
}

/**
 * Judge one pair. `coinFlip` (0/1) decides the A/B assignment deterministically
 * from the caller (the runner derives it from the URL, avoiding Math.random()).
 */
export async function judgePair(
  url: string,
  gold: GoldReference | undefined,
  hermes: NormalizedResult,
  firecrawl: NormalizedResult,
  coinFlip: 0 | 1,
  call: JudgeCall = defaultJudgeCall,
): Promise<JudgeOutcome> {
  if (!judgeAvailable()) return { available: false, reason: "JUDGE_API_URL not set" };

  const mapping: { A: ProviderName; B: ProviderName } = coinFlip === 0
    ? { A: "hermes", B: "firecrawl" }
    : { A: "firecrawl", B: "hermes" };
  const textOf = (p: ProviderName) => stripMarkdown((p === "hermes" ? hermes : firecrawl).markdown) || "(no content extracted)";
  const prompt = buildPrompt(gold, textOf(mapping.A), textOf(mapping.B), url);

  try {
    const raw = await call(prompt);
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return { available: false, reason: "judge returned no JSON" };
    const p = JSON.parse(match[0]) as Record<string, unknown>;
    const num = (k: string) => Math.max(0, Math.min(1, Number(p[k] ?? 0)));
    const preferred = (p["preferred"] === "A" || p["preferred"] === "B" || p["preferred"] === "tie") ? (p["preferred"] as "A" | "B" | "tie") : "tie";
    const verdict: JudgeVerdict = {
      completenessA: num("completenessA"),
      cleanlinessA: num("cleanlinessA"),
      usabilityA: num("usabilityA"),
      completenessB: num("completenessB"),
      cleanlinessB: num("cleanlinessB"),
      usabilityB: num("usabilityB"),
      preferred,
      rationaleRedacted: redactBenchSecrets(String(p["rationale"] ?? "")).slice(0, 300),
    };
    const preferredProvider = preferred === "tie" ? "tie" : mapping[preferred];
    return { available: true, mapping, verdict, preferredProvider };
  } catch (e) {
    return { available: false, reason: redactBenchSecrets(e instanceof Error ? e.message : String(e)) };
  }
}
