// Phase-7 Move 12 — monitoring field normalisation.
//
// Reduces FALSE material-change classifications from dynamic landing-page
// content (the Phase-6 Pilot-C issue: 10/15 "material" on landing pages).
// Strips timestamps, rotating banners, carousels, counters, cookie/session/ad/
// social widgets and dynamic ordering; prefers STRUCTURED commercial fields.
// Must NOT suppress real commercial changes (recall preserved).

import { normalizeForDiff } from "../../changes/normalize";

// Noise patterns removed before hashing (beyond the base normalizeForDiff).
const NOISE_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\b\d{1,2}:\d{2}(?::\d{2})?\s?(?:am|pm|gmt|utc|\+\d{2}:?\d{2})?\b/gi, label: "timestamp" },
  { re: /\b(?:updated|published|posted|last modified)\s*:?\s*[^.<\n]{0,40}/gi, label: "update_stamp" },
  { re: /\bviews?\s*:?\s*[\d,]+|\b[\d,]+\s*(?:views|reads|shares|likes|comments)\b/gi, label: "social_counter" },
  { re: /\bsession[_-]?id\s*[:=]\s*[a-z0-9\-]+/gi, label: "session_id" },
  { re: /\b(?:csrf|nonce|request[_-]?id|trace[_-]?id)\s*[:=]\s*[a-z0-9\-]+/gi, label: "request_id" },
  { re: /\baccept (?:all )?cookies\b|we use cookies[^.<\n]{0,80}/gi, label: "cookie_banner" },
  { re: /\b(?:sponsored|advertisement|ad)\b\s*[:•|][^.<\n]{0,40}/gi, label: "ad_slot" },
  { re: /\b(?:trending|most read|latest|recommended|you may also like)\b[^.<\n]{0,120}/gi, label: "dynamic_block" },
  { re: /\b[a-f0-9]{16,}\b/gi, label: "random_id" },
];

// Structured commercial fields we DO care about (used for field-level diff).
export const STRUCTURED_FIELDS = [
  "tenderStatus", "deadline", "awardee", "buyer", "projectStage", "category",
  "lot", "documentVersion", "registrationStatus", "prequalificationStatus", "awardValue", "amendmentNumber",
] as const;

export interface NormalizeProfile {
  sourceId: string;
  extraNoisePatterns?: RegExp[];
}

/** Strip dynamic noise on top of the base meaningful-diff normalization. */
export function normalizeForMonitoring(text: string, profile?: NormalizeProfile): { normalized: string; strippedLabels: string[] } {
  let out = text;
  const strippedLabels: string[] = [];
  for (const { re, label } of NOISE_PATTERNS) {
    if (re.test(out)) { strippedLabels.push(label); out = out.replace(re, " "); }
  }
  for (const re of profile?.extraNoisePatterns ?? []) out = out.replace(re, " ");
  return { normalized: normalizeForDiff(out), strippedLabels: [...new Set(strippedLabels)] };
}

function djb2(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16); }

export interface NormalizedChangeResult {
  rawChanged: boolean;
  normalizedChanged: boolean;
  fieldChanged: boolean;
  changedFields: string[];
  classification: "unchanged" | "cosmetic" | "material";
}

/** Classify a change with dynamic-noise normalization + structured field diff.
 *  Cosmetic = raw changed but normalized+fields stable. Material = normalized OR
 *  a structured field changed. */
export function classifyNormalized(
  prev: { raw: string; fields?: Partial<Record<(typeof STRUCTURED_FIELDS)[number], string>> },
  curr: { raw: string; fields?: Partial<Record<(typeof STRUCTURED_FIELDS)[number], string>> },
  profile?: NormalizeProfile,
): NormalizedChangeResult {
  const rawChanged = djb2(prev.raw) !== djb2(curr.raw);
  const prevNorm = djb2(normalizeForMonitoring(prev.raw, profile).normalized);
  const currNorm = djb2(normalizeForMonitoring(curr.raw, profile).normalized);
  const normalizedChanged = prevNorm !== currNorm;

  const changedFields: string[] = [];
  if (prev.fields && curr.fields) {
    for (const f of STRUCTURED_FIELDS) if ((prev.fields[f] ?? "") !== (curr.fields[f] ?? "")) changedFields.push(f);
  }
  const fieldChanged = changedFields.length > 0;

  let classification: NormalizedChangeResult["classification"];
  if (!rawChanged) classification = "unchanged";
  else if (fieldChanged || normalizedChanged) classification = "material";
  else classification = "cosmetic"; // raw changed but meaningful content + fields stable

  return { rawChanged, normalizedChanged, fieldChanged, changedFields, classification };
}

// ── Phase-8 Move 13 — source-specific structured-field profiles ─────────────
//
// Continues reducing false material changes: per-source structured-field
// profiles + extra suppression patterns, while KEEPING injected real changes
// detectable (recall preserved, regression-covered).

export interface StructuredFieldProfile {
  sourceId: string;
  // Which structured fields this source actually exposes (the meaningful ones).
  trackedFields: Array<(typeof STRUCTURED_FIELDS)[number]>;
  // Extra dynamic-noise regexes specific to this source's template.
  extraNoise: RegExp[];
}

export function defaultStructuredProfile(sourceId: string, over: Partial<StructuredFieldProfile> = {}): StructuredFieldProfile {
  return {
    sourceId,
    trackedFields: ["tenderStatus", "deadline", "awardee", "projectStage", "category", "lot", "documentVersion", "amendmentNumber", "registrationStatus", "prequalificationStatus", "awardValue"],
    extraNoise: [/\bref\s*[:#]\s*[a-z0-9\-]+/gi, /\bpage \d+ of \d+\b/gi],
    ...over,
  };
}

export interface StructuredCycleResult {
  sourceId: string;
  rawChanged: boolean;
  normalizedChanged: boolean;
  trackedFieldChanged: boolean;
  changedFields: string[];
  classification: "unchanged" | "cosmetic" | "material";
  falseMaterialSuppressed: boolean; // raw said material, structured says cosmetic
}

/** Classify using a source's structured-field profile: material ONLY if a
 *  TRACKED field changed or the normalized meaningful hash changed. */
export function classifyStructured(
  profile: StructuredFieldProfile,
  prev: { raw: string; fields?: Partial<Record<(typeof STRUCTURED_FIELDS)[number], string>> },
  curr: { raw: string; fields?: Partial<Record<(typeof STRUCTURED_FIELDS)[number], string>> },
): StructuredCycleResult {
  const base = classifyNormalized(prev, curr, { sourceId: profile.sourceId, extraNoisePatterns: profile.extraNoise });
  // Only TRACKED field changes count as structured material.
  const trackedChanged = base.changedFields.filter((f) => profile.trackedFields.includes(f as (typeof STRUCTURED_FIELDS)[number]));
  const trackedFieldChanged = trackedChanged.length > 0;
  let classification: StructuredCycleResult["classification"];
  if (!base.rawChanged) classification = "unchanged";
  else if (trackedFieldChanged || base.normalizedChanged) classification = "material";
  else classification = "cosmetic";
  return {
    sourceId: profile.sourceId,
    rawChanged: base.rawChanged, normalizedChanged: base.normalizedChanged,
    trackedFieldChanged, changedFields: trackedChanged, classification,
    falseMaterialSuppressed: base.rawChanged && classification === "cosmetic",
  };
}
