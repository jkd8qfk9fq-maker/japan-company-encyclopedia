import type { Message } from "@/lib/i18n";

/** The research panel's rules (JCE-444), apart from its drawing: the keys, and what it lifts from the page. */
export const GO_KEYS: { key: string; href: string; label: Message }[] = [
  { key: "s", href: "/screening", label: { ja: "財務で探す", en: "Screener" } },
  { key: "c", href: "/compare", label: { ja: "比較", en: "Compare" } },
  { key: "i", href: "/industries/compare", label: { ja: "業界の中で比べる", en: "Within an industry" } },
  { key: "e", href: "/indicators", label: { ja: "経済指標", en: "Economic indicators" } },
  { key: "f", href: "/filing-search", label: { ja: "有報の本文を検索", en: "Filing search" } },
  { key: "d", href: "/disclosures", label: { ja: "直近の開示", en: "Recent filings" } },
  { key: "n", href: "/notebook", label: { ja: "分析ノート", en: "Notebook" } },
];

export type KeyAct = { type: "search" } | { type: "panel" } | { type: "pin" } | { type: "wait" } | { type: "go"; href: string } | null;

/** What a key does. `waiting`: G was pressed just before. A key held with Ctrl, Alt or Command is the browser's own. */
export function actOf(key: string, waiting: boolean, held: boolean): KeyAct {
  if (held) return null;
  const k = key.toLowerCase();
  if (waiting) {
    const go = GO_KEYS.find((g) => g.key === k);
    return go ? { type: "go", href: go.href } : null;
  }
  return k === "/" ? { type: "search" } : k === "p" ? { type: "panel" } : k === "a" ? { type: "pin" } : k === "g" ? { type: "wait" } : null;
}

/** The company a page is about, from its address: /companies/toyota and everything under it. */
export const companyOf = (pathname: string): string | null => /^\/companies\/([a-z0-9-]+)(?:\/|$)/.exec(pathname)?.[1] ?? null;

/** Where a source document is read: the filing itself, or its publisher. Kept to primary sources by host. */
const PRIMARY = [/(^|\.)edinet-fsa\.go\.jp$/, /\.go\.jp$/, /(^|\.)boj\.or\.jp$/, /(^|\.)stlouisfed\.org$/, /(^|\.)jpx\.co\.jp$/];
export function isPrimarySource(href: string): boolean {
  try {
    const { protocol, hostname } = new URL(href);
    return protocol === "https:" && PRIMARY.some((p) => p.test(hostname));
  } catch {
    return false;
  }
}

/**
 * A table's cells as a spreadsheet takes them: a merged cell's text stands first and its other places stay blank, so
 * that every figure lands under its own heading. `text` reads a cell as the reader sees it, in their language.
 */
export function cellsOf(rows: { text: string; colSpan: number; rowSpan: number }[][]): string[][] {
  const grid: string[][] = rows.map(() => []);
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of row) {
      while (grid[r]![c] !== undefined) c++;
      for (let y = 0; y < Math.max(1, cell.rowSpan) && r + y < grid.length; y++) for (let x = 0; x < Math.max(1, cell.colSpan); x++) grid[r + y]![c + x] = y === 0 && x === 0 ? cell.text : "";
      c += Math.max(1, cell.colSpan);
    }
  });
  return grid.map((row) => Array.from(row, (v) => v ?? ""));
}
