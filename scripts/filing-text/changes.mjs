/**
 * What a company wrote differently from the year before (JCE-376): the paragraphs of two 有価証券報告書 set side by side.
 * No judgment and no summary — a paragraph is new, gone, or rewritten, and both wordings are shown as printed.
 *
 * Paragraphs that differ only in figures or dates count as the same: every report moves its years on, and listing those
 * would bury the sentences that changed. The figures themselves are on the company page.
 */
import { fold } from "../../src/lib/filing-text-format.ts";

/** Below this two paragraphs are different texts; above it one is the other rewritten. */
const REWRITTEN = 0.55;

const bare = (/** @type {string} */ text) => fold(text).replace(/[0-9０-９一二三四五六七八九十]+|前(連結)?会計年度|当(連結)?会計年度|令和|平成/g, "").replace(/[^\p{L}]/gu, "");
const grams = (/** @type {string} */ text) => {
  /** @type {Set<string>} */
  const set = new Set();
  for (let i = 0; i + 1 < text.length; i++) set.add(text.slice(i, i + 2));
  return set;
};

/**
 * @param {string[]} before @param {string[]} after
 * @returns {{ same: number; added: string[]; removed: string[]; rewritten: { before: string; after: string }[] }}
 */
export function compareParagraphs(before, after) {
  /** @type {Map<string, number[]>} */
  const byText = new Map();
  before.forEach((text, i) => { const k = bare(text); byText.set(k, [...(byText.get(k) ?? []), i]); });
  const used = new Set();
  const left = [];
  let same = 0;
  for (const text of after) {
    const at = byText.get(bare(text))?.find((i) => !used.has(i));
    if (at === undefined) left.push(text);
    else { used.add(at); same++; }
  }
  const rest = before.map((text, i) => ({ text, i, grams: grams(bare(text)) })).filter((x) => !used.has(x.i));
  // The closest pairs first, so a paragraph is matched with its own earlier wording and not with a look-alike.
  const scored = left.flatMap((text, a) => {
    const g = grams(bare(text));
    return rest.flatMap((b) => {
      const small = Math.min(g.size, b.grams.size), sum = g.size + b.grams.size;
      if (sum === 0 || (2 * small) / sum < REWRITTEN) return [];
      let common = 0;
      for (const x of g) if (b.grams.has(x)) common++;
      const score = (2 * common) / sum;
      return score >= REWRITTEN ? [{ a, b: b.i, score }] : [];
    });
  }).sort((x, y) => y.score - x.score || x.a - y.a);
  /** @type {Map<number, number>} */
  const pairOf = new Map();
  for (const { a, b } of scored) if (!pairOf.has(a) && !used.has(b)) { pairOf.set(a, b); used.add(b); }
  return {
    same,
    added: left.filter((_, a) => !pairOf.has(a)),
    removed: before.filter((_, i) => !used.has(i)),
    rewritten: left.flatMap((after, a) => { const b = pairOf.get(a); return b === undefined ? [] : [{ before: before[b], after }]; }),
  };
}
