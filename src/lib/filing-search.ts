import { bucketOf, fold, pairs, readPair } from "@/lib/filing-text-format";

/**
 * Searching the text of the annual securities reports in the reader's browser (JCE-372). The files are static
 * (scripts/filing-text/build.mjs) and no server sees the words: the browser asks only for numbered index files.
 */
export type FilingSection = "business" | "issues" | "risks" | "analysis" | "research" | "contracts";
export const FILING_SECTIONS: Record<FilingSection, { ja: string; en: string }> = {
  business: { ja: "事業の内容", en: "Business" },
  issues: { ja: "経営方針と課題", en: "Policy and issues" },
  risks: { ja: "リスク", en: "Risks" },
  analysis: { ja: "経営成績の分析", en: "Management analysis" },
  research: { ja: "研究開発", en: "R&D" },
  contracts: { ja: "重要な契約等", en: "Material contracts" },
};
export type FilingMeta = {
  sections: FilingSection[];
  paragraphs: number;
  /** `starts`: the number of the first paragraph of each section, in the order of `sections`. */
  companies: { id: string; name: string; industry: string | null; docId: string; pdf: string; periodEnd: string; starts: number[] }[];
};
export type FilingText = Record<FilingSection, string[]>;
export type FilingHit = { company: FilingMeta["companies"][number]; paragraphs: { section: FilingSection; at: number }[] };

/** The words of a query, folded as the index is. A paragraph must hold every one. */
export const termsOf = (query: string): string[] => [...new Set(query.split(/[\s　]+/).map(fold).filter(Boolean))];

/** Whether the index can look a word up: at least one pair that is not two hiragana. */
export const searchable = (term: string): boolean => pairs(term).size > 0;

export function intersect(lists: number[][]): number[] {
  const [first, ...rest] = [...lists].sort((a, b) => a.length - b.length);
  const sets = rest.map((l) => new Set(l));
  return (first ?? []).filter((n) => sets.every((s) => s.has(n)));
}

/** Candidates by company, those with the most paragraphs first; the text confirms each before it is shown. */
export function hitsOf(meta: FilingMeta, numbers: number[], sections: ReadonlySet<FilingSection>, industry: string | null): FilingHit[] {
  const hits: FilingHit[] = [];
  let c = 0;
  for (const n of numbers) {
    while (c + 1 < meta.companies.length && meta.companies[c + 1].starts[0] <= n) c++;
    const company = meta.companies[c];
    if (industry !== null && company.industry !== industry) continue;
    let s = company.starts.length - 1;
    while (company.starts[s] > n) s--;
    const section = meta.sections[s];
    if (!sections.has(section)) continue;
    let current = hits.at(-1);
    if (current?.company !== company) hits.push((current = { company, paragraphs: [] }));
    current.paragraphs.push({ section, at: n - company.starts[s] });
  }
  return hits.sort((a, b) => b.paragraphs.length - a.paragraphs.length || a.company.name.localeCompare(b.company.name, "ja"));
}

export type Piece = { text: string; mark: boolean };

/** The part of a paragraph around its first match, with every match marked; null when a word is not in it after all. */
export function excerpt(paragraph: string, terms: string[], width = 150): Piece[] | null {
  // Where each folded character came from: 「㈱」 folds into three, a space into none.
  const from: number[] = [];
  let folded = "";
  for (let i = 0; i < paragraph.length; i++) {
    const part = fold(paragraph[i]);
    for (let k = 0; k < part.length; k++) from.push(i);
    folded += part;
  }
  const ranges: [number, number][] = [];
  for (const term of terms) {
    let at = folded.indexOf(term);
    if (at === -1) return null;
    for (; at !== -1; at = folded.indexOf(term, at + term.length)) ranges.push([from[at], from[at + term.length - 1] + 1]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const start = Math.max(0, Math.min(ranges[0][0] - Math.floor(width / 3), paragraph.length - width));
  const end = Math.min(paragraph.length, start + width);
  const pieces: Piece[] = start > 0 ? [{ text: "…", mark: false }] : [];
  let at = start;
  for (const [a, b] of ranges) {
    if (a < at || b > end) continue;
    if (a > at) pieces.push({ text: paragraph.slice(at, a), mark: false });
    pieces.push({ text: paragraph.slice(a, b), mark: true });
    at = b;
  }
  if (at < end) pieces.push({ text: paragraph.slice(at, end), mark: false });
  if (end < paragraph.length) pieces.push({ text: "…", mark: false });
  return pieces;
}

const BASE = "/filing-text";
const get = async (path: string) => {
  const response = await fetch(`${BASE}/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
};
export const loadMeta = async (): Promise<FilingMeta> => (await get("meta.json")).json() as Promise<FilingMeta>;
export const loadText = async (id: string): Promise<FilingText> => (await get(`text/${id}.json`)).json() as Promise<FilingText>;

/** Two years' filings set side by side (JCE-376, scripts/filing-text/changes.mjs). */
export type FilingChanges = {
  before: { pdf: string; periodEnd: string };
  after: { pdf: string; periodEnd: string };
  sections: Partial<Record<FilingSection, { same: number; added: string[]; removed: string[]; rewritten: { before: string; after: string }[] }>>;
};
/** Null when there is no earlier filing to compare with. */
export async function loadChanges(id: string): Promise<FilingChanges | null> {
  const response = await fetch(`${BASE}/changes/${id}.json`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`changes/${id}.json: ${response.status}`);
  return response.json() as Promise<FilingChanges>;
}

/** The paragraphs that hold every pair of every word. */
export async function lookUp(terms: string[]): Promise<number[]> {
  const wanted = [...new Set(terms.flatMap((t) => [...pairs(t)]))];
  const buckets = new Map<number, Promise<Uint8Array>>();
  for (const pair of wanted) {
    const b = bucketOf(pair);
    if (!buckets.has(b)) buckets.set(b, get(`index/${b}.bin`).then(async (r) => new Uint8Array(await r.arrayBuffer())));
  }
  return intersect(await Promise.all(wanted.map(async (pair) => readPair(await buckets.get(bucketOf(pair))!, pair))));
}
