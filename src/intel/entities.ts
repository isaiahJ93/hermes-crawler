/**
 * Evidence-anchored entity + commercial-event extraction (Phase 5 WS6).
 * Deterministic pattern extraction with EXACT evidence spans — no LLM assertion.
 * Every entity/event carries the span it was read from + a confidence. An optional
 * LLM could enrich this later, but never as the sole basis for a fact.
 */
import { evidenceHash } from "./provenance";
import type { ExtractedEntity, CommercialEvent, EventType, EntityType } from "./types";

// Organisation: a Capitalized name run ending in a legal/entity suffix.
const ORG_RE = /\b([A-Z][A-Za-z0-9&.,'-]*(?:\s+[A-Z][A-Za-z0-9&.,'-]*){0,5}\s+(?:Ltd|Limited|LLC|L\.L\.C\.|Inc|Incorporated|PLC|Corp|Corporation|Company|Co|Group|Holdings|Industries|Contracting|Engineering|Consultants?|Technologies|Systems|Solutions|Services|Partners|Associates|Enterprises|International|LLP|GmbH|S\.A\.|Pte\.?\s?Ltd)\.?)\b/g;
const MONEY_RE = /(?:(?:US)?\$|€|£|AED|SAR|QAR|USD|EUR|GBP)\s?([\d,]+(?:\.\d+)?)\s?(billion|million|bn|m|k|thousand)?|\b([\d,]+(?:\.\d+)?)\s?(billion|million)\s+(?:dollars|dirhams|riyals|euros|pounds)\b/gi;
const CURRENCY_MAP: Record<string, string> = { "$": "USD", "us$": "USD", usd: "USD", "€": "EUR", eur: "EUR", "£": "GBP", gbp: "GBP", aed: "AED", sar: "SAR", qar: "QAR" };

interface Pattern { type: EventType; re: RegExp; }
const EVENT_PATTERNS: Pattern[] = [
  { type: "contract_awarded", re: /\b(?:awarded|wins?|won|secured|clinch(?:ed|es)?)\b[^.]{0,80}?\b(?:contract|deal|order|project)\b/i },
  { type: "contract_awarded", re: /\bcontract\b[^.]{0,60}?\b(?:awarded to|won by|secured by)\b/i },
  { type: "tender_announced", re: /\b(?:tender|RFP|RFQ|invitation to bid|EOI)\b[^.]{0,60}?\b(?:announced|issued|launched|opened|invited)\b/i },
  { type: "project_launched", re: /\b(?:launch(?:ed|es)?|inaugurat(?:ed|es)?|breaks? ground|commenc(?:ed|es)?)\b[^.]{0,60}?\bproject\b/i },
  { type: "project_delayed", re: /\bproject\b[^.]{0,60}?\b(?:delayed|postponed|pushed back|behind schedule)\b/i },
  { type: "facility_opened", re: /\b(?:opens?|opened|inaugurat(?:ed|es)?)\b[^.]{0,60}?\b(?:facility|plant|factory|office|centre|center|hub|warehouse)\b/i },
  { type: "supplier_appointed", re: /\b(?:appointed|selected|named|chosen)\b[^.]{0,60}?\b(?:supplier|vendor|contractor|partner)\b/i },
  { type: "executive_appointed", re: /\b(?:appointed|named|hire[ds]?|promoted)\b[^.]{0,60}?\b(?:CEO|CFO|COO|CTO|chief|director|president|head of|managing director)\b/i },
  { type: "funding_raised", re: /\b(?:raised|secured|closed)\b[^.]{0,40}?(?:\$|€|£|AED|SAR)[^.]{0,40}?\b(?:funding|round|investment|series [A-E])\b/i },
  { type: "acquisition_merger", re: /\b(?:acqui(?:red|res|sition)|merg(?:ed|er|es)|takeover|buys?|bought)\b[^.]{0,60}?\b(?:company|firm|business|stake|shares)\b/i },
  { type: "partnership_formed", re: /\b(?:partner(?:ed|ship)?|joint venture|JV|teamed up|collaborat(?:ed|ion))\b[^.]{0,60}?\bwith\b/i },
  { type: "certification_change", re: /\b(?:achieved|gained|obtained|awarded|lost|renewed)\b[^.]{0,40}?\b(?:ISO\s?\d+|certification|accreditation)\b/i },
  { type: "product_launch", re: /\b(?:launch(?:ed|es)?|unveil(?:ed|s)?|introduc(?:ed|es)?|releases?)\b[^.]{0,50}?\b(?:product|platform|service|solution|range)\b/i },
  { type: "financial_result", re: /\b(?:reported|posted|announced)\b[^.]{0,50}?\b(?:revenue|profit|earnings|loss|results?)\b/i },
  { type: "market_expansion", re: /\b(?:expand(?:ed|s|ing)?|enters?|entered)\b[^.]{0,50}?\b(?:market|region|country|GCC|Gulf|Middle East|Europe|Asia)\b/i },
];

const sentences = (text: string): string[] => text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z0-9])/).filter(s => s.length > 15).slice(0, 400);

export function extractOrganisations(text: string, confidence = 0.75): ExtractedEntity[] {
  const out = new Map<string, ExtractedEntity>();
  for (const m of text.matchAll(ORG_RE)) {
    const name = m[1]!.replace(/\s+/g, " ").trim();
    if (name.length < 4 || out.has(name.toLowerCase())) continue;
    const span = text.slice(Math.max(0, m.index! - 20), m.index! + name.length + 20).trim();
    out.set(name.toLowerCase(), { type: "company", name, evidenceText: span, evidenceHash: evidenceHash(span), confidence });
  }
  return [...out.values()].slice(0, 50);
}

function parseMoney(sentence: string): { value?: number; currency?: string } {
  const m = MONEY_RE.exec(sentence);
  MONEY_RE.lastIndex = 0;
  if (!m) return {};
  const numStr = (m[1] ?? m[3])!.replace(/,/g, "");
  const unit = (m[2] ?? m[4] ?? "").toLowerCase();
  let value = parseFloat(numStr);
  if (/b(n|illion)?/.test(unit)) value *= 1e9;
  else if (/m(illion)?/.test(unit)) value *= 1e6;
  else if (/k|thousand/.test(unit)) value *= 1e3;
  const curKey = (sentence.match(/(?:US)?\$|€|£|AED|SAR|QAR|USD|EUR|GBP/i)?.[0] ?? "").toLowerCase();
  return { value: Number.isFinite(value) ? value : undefined, currency: CURRENCY_MAP[curKey] };
}

/** Extract commercial events, each with exact evidence spans (WS6). */
export function extractEvents(text: string, dateHint?: string): CommercialEvent[] {
  const out: CommercialEvent[] = [];
  for (const s of sentences(text)) {
    for (const p of EVENT_PATTERNS) {
      const m = p.re.exec(s);
      if (!m) continue;
      const orgs = extractOrganisations(s, 0.7).map(o => o.name);
      const money = parseMoney(s);
      out.push({
        eventType: p.type,
        eventDate: dateHint,
        organisations: orgs,
        people: [],
        projects: [],
        locations: [],
        value: money.value,
        currency: money.currency,
        summary: s.slice(0, 300),
        evidenceFields: [{ field: "trigger", evidenceText: m[0], evidenceHash: evidenceHash(m[0]) }, { field: "sentence", evidenceText: s, evidenceHash: evidenceHash(s) }],
        confidence: orgs.length ? 0.7 : 0.55, // stronger when at least one org anchors the event
      });
      break; // one event type per sentence (the first, strongest match)
    }
  }
  return out.slice(0, 100);
}

/** Merge JSON-LD @type entities with pattern-extracted ones (dedup by name). */
export function mergeEntities(...lists: ExtractedEntity[][]): ExtractedEntity[] {
  const byKey = new Map<string, ExtractedEntity>();
  for (const list of lists) for (const e of list) {
    const k = `${e.type}:${e.name.toLowerCase()}`;
    const existing = byKey.get(k);
    if (!existing || e.confidence > existing.confidence) byKey.set(k, e);
  }
  return [...byKey.values()];
}

export function entitiesFromJsonLd(objs: unknown[]): ExtractedEntity[] {
  const out: ExtractedEntity[] = [];
  const typeMap: Record<string, EntityType> = { organization: "company", corporation: "company", person: "person", place: "location", governmentorganization: "government_entity", product: "product" };
  for (const o of objs) {
    if (!o || typeof o !== "object") continue;
    const obj = o as Record<string, unknown>;
    const t = String(obj["@type"] ?? "").toLowerCase();
    const et = typeMap[t];
    if (et && typeof obj.name === "string") {
      out.push({ type: et, name: obj.name.trim(), evidenceText: `jsonld:${t}`, evidenceHash: evidenceHash(`${t}:${obj.name}`), confidence: 0.95 });
    }
  }
  return out;
}
