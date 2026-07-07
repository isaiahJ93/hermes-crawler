/**
 * Company entity resolution + deduplication (Phase 5 WS12). Merges only on STRONG
 * keys (domain, exact normalized name, registration number, phone, LinkedIn URL) —
 * NEVER on fuzzy name similarity alone. Every merge preserves its rationale and
 * source records. Similarly-named unrelated firms are kept distinct.
 */
export interface CompanyKeys {
  id: string;
  domain?: string;
  legalName?: string;
  tradingNames?: string[];
  registrationNumber?: string;
  /** Australian Business Number — 11 digits, check-digit validated at the AU
   *  overlay boundary (src/leads/au/entities.ts). Registration-grade strong key. */
  abn?: string;
  /** Australian Company Number — 9 digits. Registration-grade strong key. */
  acn?: string;
  phones?: string[];
  linkedinCompanyUrl?: string;
}

const normName = (s: string | undefined): string =>
  (s ?? "").toLowerCase()
    .replace(/\b(ltd|limited|llc|l\.l\.c\.|inc|incorporated|plc|corp|corporation|co|company|group|holdings|llp|gmbh|s\.a\.|pte|pty|proprietary)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
const rootDomain = (d: string | undefined): string => (d ?? "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0] ?? "";
// Match on the subscriber portion (last 8 digits) so international vs national
// formats of the same number agree — e.g. "+971 4 123 4567" and "00971 04 123 4567"
// both reduce to "41234567" despite the trunk-0 difference in the area code.
const normPhone = (p: string): string => p.replace(/\D/g, "").slice(-8);
const normLinkedin = (u: string | undefined): string => { if (!u) return ""; try { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "").toLowerCase()}`; } catch { return u.toLowerCase(); } };

interface MatchResult { match: boolean; key?: string; rationale?: string; }

/** Do two company records refer to the same entity? STRONG keys only. */
export function sameCompany(a: CompanyKeys, b: CompanyKeys): MatchResult {
  if (a.domain && b.domain && rootDomain(a.domain) && rootDomain(a.domain) === rootDomain(b.domain)) return { match: true, key: "domain", rationale: `same domain ${rootDomain(a.domain)}` };
  // ABN/ACN are registration-grade strong keys (AU overlay; absent on Gulf records).
  if (a.abn && b.abn && a.abn.replace(/\D/g, "") === b.abn.replace(/\D/g, "")) return { match: true, key: "abn", rationale: `same ABN ${a.abn.replace(/\D/g, "")}` };
  if (a.acn && b.acn && a.acn.replace(/\D/g, "") === b.acn.replace(/\D/g, "")) return { match: true, key: "acn", rationale: `same ACN ${a.acn.replace(/\D/g, "")}` };
  if (a.registrationNumber && b.registrationNumber && a.registrationNumber.replace(/\W/g, "") === b.registrationNumber.replace(/\W/g, "")) return { match: true, key: "registration", rationale: "same registration number" };
  if (a.linkedinCompanyUrl && b.linkedinCompanyUrl && normLinkedin(a.linkedinCompanyUrl) === normLinkedin(b.linkedinCompanyUrl)) return { match: true, key: "linkedin", rationale: "same LinkedIn company URL" };
  // Exact normalized legal/trading name is a strong key ONLY when corroborated by a
  // shared phone (name alone is never sufficient — similarly-named firms exist).
  const namesA = [a.legalName, ...(a.tradingNames ?? [])].map(normName).filter(Boolean);
  const namesB = [b.legalName, ...(b.tradingNames ?? [])].map(normName).filter(Boolean);
  const nameMatch = namesA.some(n => namesB.includes(n));
  const phonesA = (a.phones ?? []).map(normPhone).filter(p => p.length >= 8);
  const phonesB = (b.phones ?? []).map(normPhone).filter(p => p.length >= 8);
  const phoneMatch = phonesA.some(p => phonesB.includes(p));
  if (nameMatch && phoneMatch) return { match: true, key: "name+phone", rationale: "identical normalized name AND shared phone" };
  if (phoneMatch) return { match: true, key: "phone", rationale: "shared public phone number" };
  return { match: false };
}

export interface MergeGroup {
  canonicalId: string;
  memberIds: string[];
  keysUsed: string[];
  rationale: string[];
}

/**
 * Resolve a set of company records into merge groups. Transitive via strong keys;
 * a fuzzy-only name similarity NEVER merges. Preserves the rationale per merge.
 */
export function resolveCompanies(records: CompanyKeys[]): MergeGroup[] {
  const parent = new Map<string, string>(records.map(r => [r.id, r.id]));
  const find = (x: string): string => { let p = parent.get(x) ?? x; while (p !== parent.get(p)) { parent.set(p, parent.get(parent.get(p)!)!); p = parent.get(p)!; } return p; };
  const rationale = new Map<string, string[]>();
  const keys = new Map<string, Set<string>>();
  for (let i = 0; i < records.length; i++) for (let j = i + 1; j < records.length; j++) {
    const m = sameCompany(records[i]!, records[j]!);
    if (!m.match) continue;
    const ra = find(records[i]!.id), rb = find(records[j]!.id);
    if (ra !== rb) parent.set(ra, rb);
    const root = find(records[j]!.id);
    (rationale.get(root) ?? rationale.set(root, []).get(root)!).push(`${records[i]!.id}↔${records[j]!.id}: ${m.rationale}`);
    (keys.get(root) ?? keys.set(root, new Set()).get(root)!).add(m.key!);
  }
  const groups = new Map<string, string[]>();
  for (const r of records) { const root = find(r.id); (groups.get(root) ?? groups.set(root, []).get(root)!).push(r.id); }
  return [...groups.entries()].map(([root, memberIds]) => ({
    canonicalId: root,
    memberIds,
    keysUsed: [...(keys.get(root) ?? [])],
    rationale: rationale.get(root) ?? [],
  }));
}
