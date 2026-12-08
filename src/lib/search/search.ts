import { normalizeForSearch } from "./normalize";

/*
 * The client-safe half of search: types and matching only. It must never
 * import a repository — this module is bundled into the /search page's
 * JavaScript, and a repository import would ship every entry to the browser.
 */

export type SearchKind = "company" | "industry" | "term" | "feature";

export type SearchEntry = {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  /** A short identifying line shown beside the title: a company's code and industry (2026-11-23). */
  meta?: string;
  href: string;
  /** Pre-normalised text the query is matched against. */
  haystack: string;
  /** Pre-normalised fields that count as an exact hit, ranked first. */
  keys: string[];
  /**
   * What the entry sorts by in 50音順: a kana reading where the content has one (terms, industries), else the
   * name. Company entries carry no reading, so a name in kanji sorts by Japanese collation of the characters,
   * which follows the kanji's 音読み order rather than the company's own reading.
   */
  sortKey: string;
};

const collator = new Intl.Collator("ja", { sensitivity: "base", numeric: true });

/**
 * Four tiers, each in 50音順 (2026-11-23 redesign, revising the 2026-10-22 index order): an exact key — typing
 * "7203" or a full name goes straight to it; a name or code that starts with the query; a name that contains it;
 * then text that merely mentions it (a business, a product). In the index order a query like トヨタ listed
 * カメイ — whose business text mentions Toyota — above トヨタ自動車, because both were "matches" sorted by reading.
 * Within a tier the list still reads like an index, not a guess at relevance.
 */
export function searchEntries(entries: SearchEntry[], rawQuery: string): SearchEntry[] {
  // Space-separated words are an AND search (JCE-242): 「自動車 部品」 keeps only entries matching both
  // words somewhere in their name, business, industry or process text, so a reader who does not know a
  // company name can narrow by what the company does. A single word keeps the four tiers unchanged; with
  // several words the tier is set by the weakest word, so an exact name still leads.
  const words = rawQuery.split(/[\s　]+/).map(normalizeForSearch).filter(Boolean);
  if (words.length === 0) return [];
  const tierOf = (entry: SearchEntry, q: string): number => {
    if (entry.keys.includes(q)) return 0;
    if (entry.keys.some((k) => k.startsWith(q))) return 1;
    if (entry.keys.some((k) => k.includes(q))) return 2;
    if (entry.haystack.includes(q)) return 3;
    return -1;
  };
  const tiers: SearchEntry[][] = [[], [], [], []];
  for (const entry of entries) {
    let tier = 0;
    for (const q of words) {
      const t = tierOf(entry, q);
      if (t < 0) { tier = -1; break; }
      tier = Math.max(tier, t);
    }
    if (tier >= 0) tiers[tier]!.push(entry);
  }
  const byReading = (a: SearchEntry, b: SearchEntry) => collator.compare(a.sortKey, b.sortKey);
  return tiers.flatMap((tier) => tier.sort(byReading));
}
