/**
 * 監査上の主要な検討事項 across companies (JCE-415). Titles are matched by the words printed in them; nothing is sorted into
 * a category of ours, because one title often covers several.
 */
export type AuditMattersData = {
  /** Company id, name, main industry id, year-end and titles, in securities-code order. */
  companies: { id: string; name: string; industry: string | null; periodEnd: string; titles: string[] }[];
};

/** Words that stand in many titles, to start from. */
export const AUDIT_WORDS = ["のれん", "減損", "繰延税金資産", "棚卸資産", "売上高", "工事", "貸倒引当金", "継続企業", "ソフトウエア", "不動産"];

/** ソフトウエア and ソフトウェア are one word to a reader. */
const fold = (text: string) => text.normalize("NFKC").toLowerCase().replaceAll("ェ", "エ");

/** The companies with a title containing every word, with those titles alone; all of them when no word is given. */
export function matchMatters(data: AuditMattersData["companies"], query: string, industry: string | null) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return data
    .filter((c) => !industry || c.industry === industry)
    .map((c) => ({ ...c, titles: c.titles.filter((t) => { const folded = fold(t); return words.every((w) => folded.includes(w)); }) }))
    .filter((c) => c.titles.length > 0);
}
