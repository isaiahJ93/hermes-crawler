/**
 * Story clustering (Phase 5 WS5). Two DISTINCT concepts:
 *   duplicate  — the same article via multiple URLs/representations (same canonical
 *                / content hash / publisher article id).
 *   syndicated — separate publisher pages derived from the same underlying report
 *                (high body overlap, shared quotes/entities, wire attribution).
 * Topic similarity ALONE never merges articles. Deterministic signals only.
 */
import type { NewsArticle, StoryCluster } from "../types";

const norm = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Word shingles for overlap (paragraph-order-preserving n-grams). */
function shingles(text: string, n = 5): Set<string> {
  const words = norm(text).split(" ").filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(" "));
  return out;
}
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const s of a) if (b.has(s)) inter++;
  return inter / (a.size + b.size - inter);
}
function domainOf(a: NewsArticle): string {
  return a.publisherDomain ?? "";
}

export interface ClusterInput {
  articles: NewsArticle[];
  duplicateOverlap?: number; // default 0.9
  syndicationOverlap?: number; // default 0.55
}

/** UnionFind helper. */
function unionFind(ids: string[]) {
  const parent = new Map<string, string>(ids.map(i => [i, i]));
  const find = (x: string): string => { let p = parent.get(x) ?? x; while (p !== parent.get(p)) { parent.set(p, parent.get(parent.get(p)!)!); p = parent.get(p)!; } return p; };
  const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const groups = () => { const m = new Map<string, string[]>(); for (const i of ids) { const r = find(i); (m.get(r) ?? m.set(r, []).get(r)!).push(i); } return [...m.values()]; };
  return { find, union, groups };
}

/**
 * Two-phase clustering: (1) fold DUPLICATES (same article via multiple URLs) into
 * one logical article; (2) cluster the deduped representatives into SYNDICATION
 * groups by cross-publisher body overlap. Both cluster kinds are emitted. Topic
 * similarity alone never merges anything.
 */
export function clusterStories(input: ClusterInput): StoryCluster[] {
  const dupT = input.duplicateOverlap ?? 0.9;
  const synT = input.syndicationOverlap ?? 0.55;
  const arts = input.articles;
  const byId = new Map(arts.map(a => [a.articleId, a]));
  const sc = new Map<string, Set<string>>();
  const sh = (a: NewsArticle) => { let s = sc.get(a.articleId); if (!s) { s = shingles(a.articleBody ?? a.headline ?? ""); sc.set(a.articleId, s); } return s; };

  // ── Phase 1: duplicates (same canonical / content hash / headline+publisher+body) ──
  const dupUF = unionFind(arts.map(a => a.articleId));
  for (let i = 0; i < arts.length; i++) for (let j = i + 1; j < arts.length; j++) {
    const a = arts[i]!, b = arts[j]!;
    const sameDomain = domainOf(a) && domainOf(a) === domainOf(b);
    // A duplicate is the SAME article via multiple URLs. Same canonical is decisive.
    // Identical body / same headline count as duplicate ONLY within one publisher —
    // byte-identical bodies across DIFFERENT publishers are syndication, not duplicates.
    if ((a.canonicalUrl && a.canonicalUrl === b.canonicalUrl) ||
        (sameDomain && a.contentHash && a.contentHash === b.contentHash) ||
        (sameDomain && norm(a.headline) && norm(a.headline) === norm(b.headline) && jaccard(sh(a), sh(b)) >= dupT)) {
      dupUF.union(a.articleId, b.articleId);
    }
  }
  const dupGroups = dupUF.groups();

  const clusters: StoryCluster[] = [];
  let cid = 0;
  const emit = (type: "duplicate" | "syndicated", members: NewsArticle[], conf: number, why: string) => {
    const rep = members.slice().sort((a, b) => (a.publishedAt ?? "9999").localeCompare(b.publishedAt ?? "9999"))[0]!;
    clusters.push({
      clusterId: `cluster-${cid++}`, clusterType: type, representativeArticleId: rep.articleId,
      articleIds: members.map(m => m.articleId), publishers: [...new Set(members.map(domainOf).filter(Boolean))],
      earliestPublishedAt: members.map(m => m.publishedAt).filter(Boolean).sort()[0],
      latestUpdatedAt: members.map(m => m.updatedAt ?? m.publishedAt).filter(Boolean).sort().slice(-1)[0],
      sharedEntities: sharedEntities(members), confidence: Math.round(conf * 100) / 100, rationale: why,
    });
  };

  // Emit duplicate clusters; pick one representative per duplicate group for phase 2.
  const representatives: NewsArticle[] = [];
  for (const g of dupGroups) {
    const members = g.map(id => byId.get(id)!);
    const rep = members.slice().sort((a, b) => (a.publishedAt ?? "9999").localeCompare(b.publishedAt ?? "9999"))[0]!;
    representatives.push(rep);
    if (members.length >= 2) emit("duplicate", members, 1, "same article via multiple URLs/representations");
  }

  // ── Phase 2: syndication among representatives (cross-publisher body overlap) ──
  const synUF = unionFind(representatives.map(a => a.articleId));
  const repById = new Map(representatives.map(a => [a.articleId, a]));
  for (let i = 0; i < representatives.length; i++) for (let j = i + 1; j < representatives.length; j++) {
    const a = representatives[i]!, b = representatives[j]!;
    if (domainOf(a) && domainOf(b) && domainOf(a) !== domainOf(b) && jaccard(sh(a), sh(b)) >= synT) synUF.union(a.articleId, b.articleId);
  }
  for (const g of synUF.groups()) {
    if (g.length < 2) continue;
    const members = g.map(id => repById.get(id)!);
    if (new Set(members.map(domainOf)).size < 2) continue; // require ≥2 distinct publishers
    const ov = jaccard(sh(members[0]!), sh(members[1]!));
    emit("syndicated", members, Math.min(0.99, 0.5 + ov / 2), "distinct publishers derived from the same underlying report (body overlap)");
  }

  return clusters;
}

function sharedEntities(members: NewsArticle[]): string[] {
  const counts = new Map<string, number>();
  for (const m of members) for (const e of [...m.organisations, ...m.people, ...m.projects]) counts.set(e, (counts.get(e) ?? 0) + 1);
  return [...counts].filter(([, c]) => c >= 2).map(([e]) => e).slice(0, 20);
}
