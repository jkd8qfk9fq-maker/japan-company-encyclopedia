/**
 * 銀行の自己資本比率と、貸出などの資産の査定 (JCE-422): two tables every bank's 有報 carries in a form the rules fix
 * (銀行法 第14条の2, 金融再生法 第6条). Read as printed; the ratio is accepted only when the capital and the risk assets
 * printed under it give the same figure.
 */
import { gridOf } from "./filing-tables.mjs";

const plain = (/** @type {unknown} */ s) => String(s ?? "").normalize("NFKC").replace(/\s/g, "");
const number = (/** @type {string} */ s) => { const t = plain(s).replace(/%$/, ""); return /^[-－―—ー‐]$/.test(t) ? 0 : /^(\d{1,3}(,\d{3})*|\d+)(\.\d+)?$/.test(t) ? Number(t.replaceAll(",", "")) : null; };
const UNITS = /** @type {const} */ ({ 億円: 100_000_000, 百万円: 1_000_000, 千円: 1_000 });

/** 「2026年3月31日」, 「2026年3月末」, 「令和8年3月31日」. @param {string} s */
function dateOf(s) {
  const m = /(?:(令和)(\d+|元)|(\d{4}))年(\d{1,2})月(?:(\d{1,2})日|末)/.exec(plain(s));
  if (!m) return null;
  const year = m[1] ? 2018 + (m[2] === "元" ? 1 : Number(m[2])) : Number(m[3]);
  const day = m[5] ? Number(m[5]) : new Date(Date.UTC(year, Number(m[4]), 0)).getUTCDate();
  return `${year}-${String(m[4]).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** @typedef {{ type: string, text?: string, rows?: any[][] }} Block */

/**
 * The figures of a row, in order: the dump does not say how many columns a cell covers, so figures and headings are
 * matched by order, never by position. `null` when a cell is neither a figure nor a unit.
 * @param {any[]} cells
 */
const figures = (cells) => { const own = cells.map(plain).filter((c) => c !== "" && !/^[%①-⑩]$/.test(c)); const values = own.map(number); return values.includes(null) ? null : own.map((c, i) => ({ text: c.replace(/%$/, ""), value: /** @type {number} */ (values[i]) })); };
/** What heads the i-th of `n` columns, when `list` headings share them equally. @param {string[]} list @param {number} n */
const headingAt = (list, n, /** @type {number} */ i) => (list.length > 0 && n % list.length === 0 ? list[Math.floor(i / (n / list.length))] : undefined);

/** @param {Block[]} blocks @param {string} periodEnd */
export function readCapital(blocks, periodEnd) {
  const found = [];
  /** @type {string | null} */
  let basis = null;
  let heading = "";
  for (const b of blocks) {
    if (b.type !== "table") {
      const bases = new Set(plain(b.text).match(/国内基準|国際統一基準/g) ?? []);
      if (bases.size === 1) { basis = [...bases][0]; heading = plain(b.text); }
      continue;
    }
    const rows = gridOf(b.rows ?? []);
    const labelled = rows.map((r) => {
      const from = r.findIndex((c, i) => i > 0 && number(c) !== null && plain(c) !== "");
      return { label: r.slice(0, from < 0 ? r.length : from).map(plain).join("").replace(/^(\([\dA-Z]\)|[\dA-Z][.．]?)/, ""), cells: from < 0 ? [] : r.slice(from) };
    });
    const at = (/** @type {RegExp} */ re) => labelled.findIndex((r) => re.test(r.label) && r.cells.length > 0);
    const RATIO = /^(連結|単体)?総?自己資本比率\(*([2B4])\)*[/÷]\(*[3C7]/;
    const first = at(RATIO);
    const capital = labelled[at(/^(連結における|単体における)総?自己資本の額/)];
    const assets = labelled[at(/^リスク・?アセット等?の額/)];
    if (first < 0 || !capital || !assets || !basis) continue;
    const ratio = labelled[first];
    const international = RATIO.exec(ratio.label)?.[2] === "4";
    if (international !== (basis === "国際統一基準")) continue;
    const scope = /単体/.test(capital.label) ? "単体" : "連結";
    // 「連結（単体）における」 heads a table of several companies side by side.
    if (/連結.*単体|単体.*連結/.test(ratio.label + heading)) continue;
    const tier1 = international ? labelled[at(/^(連結|単体)?Tier1比率\(5\/7/i)] : undefined;
    const cet1 = international ? labelled[at(/^(連結|単体)?普通株式等Tier1比率\(6\/7/i)] : undefined;
    if (international && (!tier1 || !cet1)) continue;
    const above = rows.slice(0, first).flat().map(plain);
    const dates = above.flatMap((c) => dateOf(c) ?? []);
    const change = above.some((c) => /比較|増減/.test(c)) ? 1 : 0;
    const read = [ratio, capital, assets, ...(tier1 && cet1 ? [tier1, cet1] : [])].map((r) => figures(change ? r.cells.map((c) => String(c).replace(/^[△▲]/, "")) : r.cells));
    if (dates.length === 0 || read.some((r) => r?.length !== dates.length + change)) continue;
    const [r, c, a, t, e] = /** @type {{ text: string, value: number }[][]} */ (read);
    const periods = [];
    for (const [i, date] of dates.entries()) {
      // Cut or rounded at the second place, from amounts themselves cut to the unit.
      const again = (c[i].value / a[i].value) * 100;
      if (Math.abs(again - r[i].value) > 0.011 + (100 + r[i].value) / a[i].value) return { reason: `自己資本比率が検算と合わない ${r[i].text} / ${again.toFixed(3)}` };
      if (t && (t[i].value > r[i].value || e[i].value > t[i].value)) return { reason: "Tier1比率を読めない" };
      periods.push({ date, ratio: r[i].text, ...(t ? { tier1: t[i].text, cet1: e[i].text } : {}) });
    }
    found.push({ scope, basis, periods });
  }
  const own = found.find((f) => f.scope === "連結") ?? found[0];
  if (!own) return { reason: "自己資本比率の表がない" };
  if (!own.periods.some((p) => p.date === periodEnd)) return { reason: "自己資本比率の日付が決算日と違う" };
  return { value: /** @type {{ scope: "連結" | "単体", basis: "国内基準" | "国際統一基準", periods: { date: string, ratio: string, tier1?: string, cet1?: string }[] }} */ (own) };
}

const CLASSES = /** @type {const} */ ([["bankrupt", /^破産更生債権及びこれらに準ずる債権(額)?$/], ["doubtful", /^危険債権(額)?$/], ["special", /^要管理債権(額)?$/], ["normal", /^正常債権(額)?$/]]);

/**
 * @param {Block[]} blocks @param {string} periodEnd
 * @param {number | null | undefined} totalAssets りそな prints the table for a trust account only: one far below the balance sheet is not the bank's.
 */
export function readLoanClasses(blocks, periodEnd, totalAssets) {
  const out = [];
  /** @type {string | null} */
  let named = null;
  for (const b of blocks) {
    if (b.type !== "table") {
      // 「あいち銀行（単体）　資産の査定の額」, 「株式会社中国銀行(単体)の資産の査定の額」
      const text = plain(b.text);
      const bank = /^[(（]?\d*[.)]?((?:株式会社)?[^。、()]{1,20}?(?:銀行|金庫)(?:株式会社)?)(?:\(単体\))?(?:の)?(?:資産の査定の額)?$/.exec(text);
      if (bank && text.length < 45) named = bank[1].replace(/株式会社/g, "");
      continue;
    }
    const rows = gridOf(b.rows ?? []);
    const from = rows.findIndex((r) => CLASSES[0][1].test(plain(r[0])));
    if (from < 1 || !/債権の区分/.test(rows.slice(0, from).map((r) => plain(r[0])).join(""))) continue;
    const amounts = CLASSES.map(([key, re]) => /** @type {const} */ ([key, rows.find((r) => re.test(plain(r[0])))]));
    if (amounts.some(([, r]) => !r)) return { reason: "査定の区分がそろわない" };
    const read = amounts.map(([, r]) => figures(/** @type {any[]} */ (r).slice(1)));
    const n = read[0]?.length ?? 0;
    if (n === 0 || read.some((r) => r?.length !== n)) return { reason: "査定の額を読めない" };
    const head = rows.slice(0, from).map((r) => r.map(plain));
    const dates = head.flat().flatMap((c) => dateOf(c) ?? []);
    const heads = head.flat().filter((c) => /銀行|金庫/.test(c)).map((c) => c.replace(/株式会社|\(単体\)/g, ""));
    const units = new Set(head.flat().join(" ").match(/億円|百万円|千円/g) ?? []);
    if (units.size !== 1 || headingAt(dates, n, 0) === undefined || (heads.length > 0 && headingAt(heads, n, 0) === undefined)) return { reason: "査定の日付か単位を読めない" };
    const unit = UNITS[/** @type {keyof typeof UNITS} */ ([...units][0])];
    /** @type {Map<string, any[]>} */
    const banks = new Map();
    for (let i = 0; i < n; i++) {
      const bank = headingAt(heads, n, i) ?? named ?? "";
      const date = headingAt(dates, n, i);
      const list = banks.get(bank) ?? [];
      if (list.some((p) => p.date === date)) return { reason: "査定の同じ日付が2度ある" };
      list.push({ date, ...Object.fromEntries(amounts.map(([key], k) => [key, (read[k]?.[i].value ?? 0) * unit])) });
      banks.set(bank, list);
    }
    for (const [bank, periods] of banks) out.push({ ...(bank ? { bank } : {}), periods });
    named = null;
  }
  if (out.length === 0) return { reason: "査定の表がない" };
  if (out.length > 1 && (out.some((o) => !o.bank) || new Set(out.map((o) => o.bank)).size !== out.length)) return { reason: "どの銀行の査定か特定できない" };
  if (out.some((o) => !o.periods.some((/** @type {any} */ p) => p.date === periodEnd))) return { reason: "査定の日付が決算日と違う" };
  const covered = out.reduce((sum, o) => { const p = o.periods.find((/** @type {any} */ q) => q.date === periodEnd); return sum + p.bankrupt + p.doubtful + p.special + p.normal; }, 0);
  if (!totalAssets || covered < totalAssets * 0.01 || covered > totalAssets * 1.2) return { reason: "査定の額が総資産と釣り合わない" };
  return { value: /** @type {{ bank?: string, periods: { date: string, bankrupt: number, doubtful: number, special: number, normal: number }[] }[]} */ (out) };
}
