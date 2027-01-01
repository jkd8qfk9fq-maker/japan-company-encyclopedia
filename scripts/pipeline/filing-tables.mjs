#!/usr/bin/env node
/**
 * Four tables of the newest 有価証券報告書, read from the filing dump (JCE-365) into src/data/filing-tables-<n>.json:
 *
 *   price      最高株価・最低株価 of the 提出会社 summary, as printed, by fiscal year (JCE-342)
 *   customers  主要な顧客ごとの情報: the customers the filing names, with the revenue from each (JCE-369)
 *   holdings   特定投資株式 (政策保有株): shares held and the amount on the balance sheet, this year and last (JCE-369)
 *   orders     受注実績: 受注高・受注残高 by segment (JCE-370)
 *   borrowings 借入金等明細表: 期首・期末残高, 平均利率, 返済期限 and the repayments of the next five years (JCE-388)
 *
 *   node scripts/pipeline/filing-tables.mjs --dump <dir> [--write]
 *
 * With --write the totals of 借入金等明細表 and 社債明細表 also go into the entry itself (interestBearingDebt, JCE-407), when
 * both were read: figures computed from them run where the 8MB of tables cannot be loaded.
 *
 * A table that fails a check is left out and counted by reason, never repaired. Nothing here is computed: amounts are
 * the printed number times the printed unit.
 */
import { readCapital, readLoanClasses } from "./bank-figures.mjs";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { saysNone } from "../filing-text/notes.mjs";

const plain = (/** @type {unknown} */ s) => String(s ?? "").normalize("NFKC").replace(/\s+/g, "");
const tidy = (/** @type {unknown} */ s) => String(s ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
/** A company's name as printed, without the reference mark to a note beside it: 「㈱ミツバ (注)4」. */
const nameOf = (/** @type {unknown} */ s) => tidy(tidy(s).replace(/&amp;/g, "&").replace(/(\s*(\(\s*[注※]\s*[\d,、.\s]*\)|※|\*|\s注\s*(?=\d))\s*[\d,、.]*)+\s*$/, ""));
const DASH = /^[-－―‐–—ー]*$/;
const UNIT = { 円: 1, 千円: 1_000, 百万円: 1_000_000, 億円: 100_000_000 };

/** @param {any[]} blocks */
const rowsOf = (blocks) => blocks.flatMap((b) => (b.type === "table" ? b.rows : []));

/** @param {string} cell "2026年3月" / "令和8年3月" → "2026-03" */
export function yearMonth(cell) {
  const m = /^[^\d令]*(?:(\d{4})|令和(\d+|元))年(\d{1,2})月/.exec(plain(cell));
  if (!m) return null;
  const year = m[1] ? Number(m[1]) : 2018 + (m[2] === "元" ? 1 : Number(m[2]));
  return `${year}-${m[3].padStart(2, "0")}`;
}

/**
 * @param {any[][] | undefined} sections
 * @param {string} periodEnd the entry's newest year; the table must end there
 */
export function readPrice(sections, periodEnd) {
  if (!sections) return { reason: "表がない" };
  const rows = sections.flatMap(rowsOf);
  const header = rows.find((r) => /^決算年月/.test(plain(r[0])));
  const periods = (header ?? []).slice(1).map(yearMonth).filter(Boolean);
  if (periods.length === 0) return { reason: "決算年月を読めない" };
  if (periods.at(-1) !== periodEnd.slice(0, 7)) return { reason: "最新期が一致しない" };
  /** @param {string} name */
  const pick = (name) => {
    const found = rows.filter((r) => plain(r[0]).startsWith(name) && r.length > periods.length);
    // With several classes of shares, only the common stock's row is this company's 株価.
    return found.length === 1 ? found[0] : found.find((r) => plain(r[0]).includes("普通株式"));
  };
  const [high, low] = [pick("最高株価"), pick("最低株価")];
  if (!high || !low) return { reason: "最高・最低株価の行を特定できない" };
  const unit = plain([...high.slice(1, -periods.length), high[0]].join(""));
  if (/千円|百万円/.test(unit)) return { reason: "単位が円ではない" };
  const years = [];
  for (const [i, period] of periods.entries()) {
    const [h, l] = [high, low].map((r) => tidy(r.slice(-periods.length)[i]));
    if (DASH.test(h) && DASH.test(l)) continue; // not listed yet, as the filing prints it
    const number = (/** @type {string} */ s) => Number((/\d[\d,]*(?:\.\d+)?/.exec(s)?.[0] ?? "").replaceAll(",", ""));
    if (!(number(h) >= number(l) && number(l) > 0)) return { reason: "最高が最低より低い、または読めない" };
    years.push({ period, high: h, low: l });
  }
  return years.length > 0 ? { value: years } : { reason: "上場前の年度だけ" };
}

/** A person's name (姓 空白 名, no company word) is not carried over: the filing names them, this site need not. */
const PERSON = /^[\p{Script=Han}]{1,3}[ 　]+[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{1,4}(氏|様)?$/u;

/**
 * @param {any[][] | undefined} sections last year's block, then this year's
 * @param {number | null} revenue this year's, to check the unit and the column
 */
export function readCustomers(sections, revenue) {
  if (!sections) return { reason: "項目がない" };
  if (sections.length !== 2) return { reason: "当期の表と決められない" };
  const blocks = sections[1];
  const text = plain(blocks.map((/** @type {any} */ b) => (b.type === "table" ? b.rows.flat().join(" ") : b.text)).join(" "));
  const rows = rowsOf(blocks);
  const at = rows.findIndex((r) => /(顧客|相手先|取引先).*(名称|氏名)|^(顧客名|相手先|相手先名)$/.test(plain(r[0])) && r.length >= 2);
  if (at === -1) {
    if (rows.some((r) => r.slice(1).some((/** @type {string} */ c) => /^[\d,]{4,}$/.test(plain(c))))) return { reason: "表の形を読めない" };
    // Said in words: no customer reaches 10% of revenue. That is an answer, and different from not having read it.
    return /10(%|パーセント)|ありません|ありませんので|該当.{0,6}(ない|なし|ありません)|存在しない/.test(text) ? { value: [] } : { reason: "表の形を読めない" };
  }
  const head = rows[at].map(plain);
  const money = head.findIndex((/** @type {string} */ h, /** @type {number} */ i) => i > 0 && /売上|収益|金額|販売高/.test(h) && !/割合/.test(h));
  const segment = head.findIndex((/** @type {string} */ h) => /セグメント/.test(h));
  if (money === -1) return { reason: "金額の列がない" };
  const units = [...new Set([...`${head[money]} ${text}`.matchAll(/単位:?(百万円|千円|億円|円)|\((百万円|千円|億円|円)\)/g)].map((m) => m[1] ?? m[2]))];
  if (units.length !== 1) return { reason: "単位を決められない" };
  const customers = [];
  for (const row of rows.slice(at + 1)) {
    if (row.length !== head.length) return { reason: "列の数が合わない" };
    const name = nameOf(row[0]);
    if (!name || /^(合計|計)$/.test(plain(name))) continue;
    const printed = plain(row[money]);
    if (!/^[\d,]+$/.test(printed)) return { reason: "金額を読めない" };
    const amount = Number(printed.replaceAll(",", "")) * UNIT[/** @type {keyof typeof UNIT} */ (units[0])];
    customers.push({ name: PERSON.test(name) ? "個人" : name, amount, ...(segment > 0 && !DASH.test(plain(row[segment])) ? { segment: tidy(row[segment]) } : {}) });
  }
  if (customers.length === 0) return { reason: "行がない" };
  // The note lists customers of 10% and over, so an amount far under that, or over the whole, is a misread unit or year.
  if (revenue === null || customers.some((c) => c.amount > revenue) || !customers.some((c) => c.amount >= revenue * 0.08)) return { reason: "売上高と合わない" };
  return { value: customers };
}

/** @param {[string, string, string][]} facts */
export function readHoldings(facts) {
  const rows = new Map();
  for (const [element, context, value] of facts) {
    const m = /^(NameOfSecurities|NumberOfSharesHeld|BookValue|WhetherIssuer)\w*?ReportingCompany$/.exec(element);
    const at = /^(CurrentYear|Prior1Year)Instant_Row(\d+)Member$/.exec(context);
    if (!m || !at) continue;
    const row = rows.get(at[2]) ?? {};
    row[`${m[1]}${at[1] === "CurrentYear" ? "" : "Prior"}`] = value;
    rows.set(at[2], row);
  }
  if (rows.size === 0) return { reason: "項目がない" };
  const holdings = [];
  for (const [, r] of [...rows].sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const count = (/** @type {string | undefined} */ v) => (v !== undefined && /^\d+$/.test(v) ? Number(v) : null);
    const name = nameOf(r.NameOfSecurities);
    if (!name || DASH.test(name)) return { reason: "銘柄名がない" };
    const mutual = /^有/.test(r.WhetherIssuer ?? "") ? true : /^無/.test(r.WhetherIssuer ?? "") ? false : null;
    holdings.push({ name, shares: count(r.NumberOfSharesHeld), amount: count(r.BookValue), priorShares: count(r.NumberOfSharesHeldPrior), priorAmount: count(r.BookValuePrior), mutual });
  }
  return { value: holdings };
}

/** 「12,345」「△1」「－」; the note mark or 「※」 beside a number is not part of it. @param {unknown} cell */
const figure = (cell) => {
  const s = plain(cell).replace(/^(\(?[注※]\d*\)?)+|(\([注※]\d*\)|※\d*)+$/g, "");
  if (s !== "" && DASH.test(s)) return null;
  const m = /^([△▲-]?)(\d{1,3}(?:,\d{3})+|\d+)$/.exec(s);
  return m ? Number(m[2].replaceAll(",", "")) * (m[1] ? -1 : 1) : undefined;
};

/**
 * 「受注高 | 受注残高」 above 「金額(千円) | 前期比 | 金額(千円) | 前期比」: one header row, each 金額 under its own name.
 * @param {{ i: number; rows: string[][]; at: number }} table
 */
function twoRowHeader({ i, rows, at }) {
  const sub = rows[at + 1] ?? [];
  const names = rows[at].filter((c) => /^受注/.test(plain(c)));
  const amounts = sub.filter((c) => /^金額/.test(plain(c)));
  if (names.length !== 2 || amounts.length !== 2) return { i, rows, at };
  let n = 0;
  const joined = sub.map((c) => (/^金額/.test(plain(c)) ? plain(c).replace("金額", plain(names[n++])) : c));
  return { i, rows: [...rows.slice(0, at), rows[at], joined, ...rows.slice(at + 2)], at: at + 1 };
}

/**
 * 受注実績: 受注高 and 受注残高 by segment, of the year the filing is for (JCE-370).
 * @param {any[] | undefined} blocks 経営者による…分析, whole
 * @param {number | null} revenue
 */
export function readOrders(blocks, revenue) {
  if (!blocks) return { reason: "項目がない" };
  /** @param {unknown} c */
  const kind = (c) => (/^(期末|当期末?)?受注残高?(\(|$)/.test(plain(c)) ? "backlog" : /^(当期)?受注(高|金額|額)(\(|$)/.test(plain(c)) ? "orders" : null);
  const found = blocks.flatMap((/** @type {any} */ b, /** @type {number} */ i) => {
    const at = b.type === "table" ? b.rows.findIndex((/** @type {string[]} */ r) => r.length > 1 && r.some((c) => kind(c) === "backlog")) : -1;
    return at === -1 ? [] : [{ i, rows: b.rows, at }];
  });
  if (found.length === 0) {
    // 建設業 prints its backlog as 繰越工事高, and some tables have a shape of their own: only a report that never speaks
    // of orders on hand is known to state none.
    const said = plain(JSON.stringify(blocks));
    return /受注残|受注高|受注額|繰越/.test(said) ? { reason: "表の形を読めない" } : { value: null };
  }
  // A second table is another year, another company or another cut of the same orders: which one is the group's is a guess.
  if (found.length > 1) return { reason: "表が複数ある" };
  const { i, rows, at } = twoRowHeader(found[0]);
  // 「セグメントの名称」 spanning both header rows is printed in the upper one only, so the lower one starts at 受注高.
  const spanned = at > 0 && kind(rows[at][0]) !== null && rows.slice(at + 1).some((/** @type {string[]} */ r) => r.length === rows[at].length + 1);
  const head = spanned ? ["", ...rows[at]] : rows[at];
  const cols = head.map(kind);
  const backlogs = cols.flatMap((/** @type {string | null} */ k, /** @type {number} */ n) => (k === "backlog" ? [n] : []));
  let pick = 0;
  if (backlogs.length > 1) {
    // Two years side by side: the row above names them, one cell a year.
    const years = (at > 0 ? rows[at - 1] : []).map(plain).filter((/** @type {string} */ c) => /期|年度|増減|前年/.test(c));
    const current = years.flatMap((/** @type {string} */ c, /** @type {number} */ n) => (/^(当|当連結|当事業)/.test(c) ? [n] : []));
    if (years.length !== backlogs.length || current.length !== 1) return { reason: "当期の列を決められない" };
    pick = current[0];
  }
  const backlogCol = backlogs[pick];
  const orderCols = cols.flatMap((/** @type {string | null} */ k, /** @type {number} */ n) => (k === "orders" ? [n] : []));
  if (orderCols.length !== 0 && orderCols.length !== backlogs.length) return { reason: "列の形を読めない" };
  const orderCol = orderCols[pick];
  // The unit stands in the header, in the line above the table, or in each row's label.
  const lead = blocks.slice(Math.max(0, i - 2), i).filter((/** @type {any} */ b) => b.type !== "table").map((/** @type {any} */ b) => plain(b.text)).join(" ");
  const own = (/** @type {string} */ s) => [...s.matchAll(/[(（]?(?:単位[:：]?)?(百万円|千円|億円|(?<![千万億])円)[)）]?/g)].map((m) => m[1]);
  const inHead = [...new Set(own([head[backlogCol], orderCol === undefined ? "" : head[orderCol]].map(plain).join(" ")))];
  const leadUnits = [...new Set([...lead.matchAll(/単位[:：]?(百万円|千円|億円|円)/g), ...rows.slice(0, at).flat().map(plain).join(" ").matchAll(/単位[:：]?(百万円|千円|億円|円)/g)].map((m) => m[1]))];
  const body = rows.slice(at + 1).filter((/** @type {string[]} */ r) => r.length === head.length);
  const inRows = [...new Set(body.flatMap((/** @type {string[]} */ r) => own(plain(r[0]))))];
  const units = inHead.length > 0 ? inHead : leadUnits.length > 0 ? leadUnits : inRows;
  if (units.length !== 1) return { reason: "単位を決められない" };
  if (rows.slice(at + 1).some((/** @type {string[]} */ r) => r.length > 2 && r.length !== head.length)) return { reason: "列の数が合わない" };
  const yen = UNIT[/** @type {keyof typeof UNIT} */ (units[0])];
  /** @type {{ name: string; orders: number | null; backlog: number | null }[]} */
  const segments = [];
  let total = null;
  for (const row of body) {
    // A heading over the rows below it: every cell but the first is empty.
    if (row.slice(1).every((/** @type {string} */ c) => plain(c) === "")) continue;
    const label = nameOf(plain(row[0]).replace(/\((百万円|千円|億円|円)\)$/, ""));
    const [orders, backlog] = [orderCol === undefined ? null : figure(row[orderCol]), figure(row[backlogCol])];
    if (orders === undefined || backlog === undefined) return { reason: "金額を読めない" };
    if (!label) return { reason: "事業名がない" };
    const line = { name: label, orders: orders === null ? null : orders * yen, backlog: backlog === null ? null : backlog * yen };
    if (/^(合計|総計|計|連結計|連結合計)$/.test(plain(label))) total = line;
    else segments.push(line);
  }
  if (segments.length === 0 && !total) return { reason: "行がない" };
  if (total) {
    // The rows must add up to the printed total; if not, a subtotal or an adjustment is among them and they are left out.
    const sums = (/** @type {"orders" | "backlog"} */ k) => {
      const t = total?.[k];
      return t === null || t === undefined || Math.abs(segments.reduce((s, x) => s + (x[k] ?? 0), 0) - t) <= yen * (segments.length + 1);
    };
    if (segments.length > 0 && (!sums("orders") || !sums("backlog"))) {
      if (!segments.some((x) => /小計|^計|計$|報告セグメント|調整|消去|内訳|うち/.test(x.name))) return { reason: "合計と合わない" };
      segments.length = 0;
    }
  }
  // The same label under two headings says nothing without its heading.
  if (new Set(segments.map((x) => x.name)).size !== segments.length) {
    if (!total) return { reason: "同じ名前の行がある" };
    segments.length = 0;
  }
  const all = [...segments, ...(total ? [total] : [])];
  if (all.every((x) => x.backlog === null)) return { reason: "受注残高がない" };
  // Orders far over what the company sells, or a rounding-size figure for a large company, is a misread unit.
  if (!revenue || all.some((x) => (x.orders ?? 0) > revenue * 5 || (x.backlog ?? 0) > revenue * 20 || (x.backlog ?? 0) < 0)) return { reason: "売上高と合わない" };
  return { value: { segments, total: total && { orders: total.orders, backlog: total.backlog } } };
}

/** The amount printed in a cell: 「(207,134) 206,822」 and 「157,168 (156,943)」 carry a second figure in brackets. @param {unknown} cell */
const mainOf = (cell) => tidy(cell).replace(/^\([\d,]+\)\s*(?=\d)|(?<=\d)\s*\([\d,]+\)$/g, "");

/**
 * 建設業's own form of 受注実績 (JCE-383): 前期繰越 + 当期受注 = 計, 計 - 当期完成 = 次期繰越, by kind of work. Both sums are
 * checked on every row of the year, so a shifted column cannot pass. Most companies print it for the filing company alone,
 * which is not comparable with a group's backlog: whose figures they are is kept, and where the report does not say, not read.
 * @param {any[]} blocks @param {string} periodEnd
 */
export function readWorkInHand(blocks, periodEnd) {
  const whose = "(前期|期首|当期|期中|次期|期末|翌期|[前当](連結|事業)?会計年度|[前当]事業年度)";
  const HEAD = [`^${whose}?末?(より|の)?繰越`, `^${whose}?の?(受注|契約)`, "^計", `^${whose}?の?(完成|売上)`, `^${whose}(へ|の)?繰越`].map((s) => new RegExp(s));
  const [year, month] = periodEnd.split("-").map(Number);
  const isNow = (/** @type {string} */ s) => /^\(?当(期|事業|連結)/.test(s) || new RegExp(`至\\D*(${year}|令和${year - 2018})年${month}月`).test(s);
  const isPeriod = (/** @type {string} */ s) => /年度|第\d+期|自.*至|^[前当]期/.test(s);
  const alone = !/連結会計年度/.test(plain(JSON.stringify(blocks))); // no consolidated accounts: the company is the whole
  /** @type {any[]} */
  const read = [];
  /** @type {string[]} */
  const reasons = [];
  let seen = false;
  blocks.forEach((/** @type {any} */ b, /** @type {number} */ i) => {
    if (b.type !== "table") return;
    const at = b.rows.findIndex((/** @type {string[]} */ r) => HEAD.every((h) => r.some((c) => h.test(plain(c)))));
    if (at === -1) return;
    seen = true;
    const head = b.rows[at].map(plain);
    const from = head.findIndex((/** @type {string} */ c) => HEAD[0].test(c));
    if (!HEAD.every((h, n) => h.test(head[from + n] ?? ""))) return void reasons.push("繰越の列の並びが違う");
    const before = blocks.slice(0, i).filter((/** @type {any} */ x) => x.type !== "table").map((/** @type {any} */ x) => plain(x.text));
    const units = (/** @type {string} */ s) => [...new Set(s.match(/百万円|千円|億円/g) ?? [])];
    const own = units(b.rows.slice(0, at + 2).flat().map(plain).join(" "));
    const unit = own.length > 0 ? own : units(before.slice(-2).join(" "));
    if (unit.length !== 1) return void reasons.push("繰越の単位を決められない");
    // With no year column the year stands in the line above the table.
    // 「第109期」「第110期」 with no dates: the year the report is for is the last of them.
    const numbered = b.rows.map((/** @type {string[]} */ r) => plain(r[0])).filter((/** @type {string} */ c) => /^第\d+期$/.test(c));
    let period = before.slice(-3).reverse().find(isPeriod) ?? "";
    const lines = [];
    for (const row of b.rows.slice(at + 1)) {
      const first = row.findIndex((/** @type {string} */ c, /** @type {number} */ n) => n > 0 && plain(c) !== "" && figure(mainOf(c)) !== undefined);
      const names = (first === -1 ? row : row.slice(0, first)).map(plain).filter(Boolean);
      period = names.find(isPeriod) ?? period;
      if (first === -1 || row.length - first < 5 || !(isNow(period) || (numbered.length === 2 && period === numbered[1]))) continue;
      const raw = row.slice(first, first + 5);
      const cells = raw.map((/** @type {string} */ c) => figure(mainOf(c)));
      if (cells.includes(undefined)) return void reasons.push("繰越の行を読めない");
      const [opening, orders, sum, done, closing] = cells.map((/** @type {number | null | undefined} */ c) => c ?? 0);
      // Sales of a business that takes no orders stand in the same table with every other cell a dash.
      if ([0, 1, 2, 4].every((n) => cells[n] === null)) continue;
      // 「(589,484) 588,907」, 「157,168 (156,943)」: earlier contracts changed in the year, and the bracketed amount adds up.
      const either = (/** @type {string} */ c, /** @type {number} */ v) => [v, ...[...tidy(c).matchAll(/\(([\d,]+)\)/g)].map((m) => Number(m[1].replaceAll(",", "")))];
      const closes = either(raw[3], done).some((d) => either(raw[4], closing).some((c) => Math.abs(sum - d - c) <= 2));
      if (Math.abs(opening + orders - sum) > 2 || !closes) return void reasons.push("繰越の検算が合わない");
      lines.push({ label: names.filter((/** @type {string} */ c) => !isPeriod(c)).at(-1) ?? "", orders: cells[1], backlog: cells[4] });
    }
    if (lines.length === 0) return void reasons.push("繰越の当期を決められない");
    const totals = lines.filter((l) => /^(合計|総合計|総計|計|工事合計|)$/.test(l.label));
    const total = totals.at(-1);
    const most = (/** @type {"orders" | "backlog"} */ k) => Math.max(...lines.map((l) => l[k] ?? 0));
    if (total ? (total.orders ?? 0) < most("orders") || (total.backlog ?? 0) < most("backlog") : lines.length > 1) return void reasons.push("繰越の合計がない");
    let segments = lines.filter((l) => !totals.includes(l));
    const adds = (/** @type {"orders" | "backlog"} */ k) => Math.abs(segments.reduce((s, l) => s + (l[k] ?? 0), 0) - (total?.[k] ?? 0)) <= segments.length + 1;
    // Subtotals among the rows, or one label under two headings: the printed total alone.
    if (total && (totals.length > 1 || !adds("orders") || !adds("backlog") || new Set(segments.map((l) => l.label)).size !== segments.length)) segments = [];
    const said = before.slice(-25).join(" ");
    const company = /提出会社|当社単独|単独の|個別の|個別事業|当社個別|単体/.test(said) || /当事業年度/.test(period);
    const group = /連結/.test(period) || /当社グループの主力事業である/.test(before.slice(-6).join(" "));
    if (!alone && company === group) return void reasons.push("繰越が連結か提出会社か分からない");
    const yen = (/** @type {number | null} */ v) => (v === null ? null : v * UNIT[/** @type {keyof typeof UNIT} */ (unit[0])]);
    read.push({
      work: alone || group ? "whole" : "company",
      segments: segments.map((l) => ({ name: nameOf(l.label), orders: yen(l.orders), backlog: yen(l.backlog) })),
      total: total ? { orders: yen(total.orders), backlog: yen(total.backlog) } : null,
    });
  });
  if (!seen) return null;
  // Both the group's and the company's table may stand in one report; two of the same kind cannot be told apart.
  const whole = read.filter((r) => r.work === "whole");
  const pick = whole.length > 0 ? whole : read;
  if (pick.length === 1) return { value: pick[0] };
  return { reason: pick.length > 1 ? "繰越の表が複数ある" : reasons.find((r) => r !== "繰越の当期を決められない") ?? "繰越の当期を決められない" };
}

/** As printed, with only the line breaks and padding of the page taken out. */
const clean = (/** @type {unknown} */ s) => {
  const t = String(s ?? "").replace(/[\s　]+/g, " ").trim();
  return t.includes(" ") && t.split(" ").every((c) => /^\p{Script=Han}$/u.test(c)) ? t.replaceAll(" ", "") : t; // 売 上 高
};
const PLAN = /目標|計画/, ACTUAL = /実績/;
/** Rows CLAUDE.md 不変条件4 keeps off this section — what needs a share price, ROE and ROA — also when the company prints them as a target. */
const NOT_SHOWN = /PBR|\bPER\b|株価|時価総額|TSR|株主総利回り|配当利回り|EV\/EBITDA|ROE|ROA|(自己|株主)資本(当期)?(純)?利益率|持分.*利益率|総資産.*利益率/i;
const ANY_UNIT = /[円%倍名人件社店台棟戸床本t㎡℃]|pt|ポイント|MW|GWh|kW|ドル/i;

/**
 * 目標・計画と実績 as the company itself sets them side by side (JCE-377), whole tables as printed. Which column is the
 * target of which year is not interpreted, so only a table that reads the same without its merged cells is taken: every
 * row as wide as the first, with 目標／計画 and 実績 both in the first row. A table with a row whose unit is printed
 * nowhere near is left out: a number nobody can read.
 * @param {any[][]} sections the blocks of the sections that may hold one
 */
export function readPlans(sections) {
  /** @type {{ lead: string[]; rows: string[][]; omitted?: number }[]} */
  const found = [];
  const seen = new Set();
  let refused = false;
  for (const blocks of sections) {
    /** @type {string[]} */
    let before = [];
    for (const b of blocks) {
      if (b.type !== "table") { before = [...before, clean(b.text)].slice(-2); continue; }
      /** @type {string[][]} */
      const raw = b.rows.map((/** @type {string[]} */ r) => r.map(clean)).filter((/** @type {string[]} */ r) => r.some(Boolean));
      const top = raw.slice(0, 3).flat().join(" ");
      if (raw.length < 2 || !PLAN.test(top) || !ACTUAL.test(top)) continue;
      const width = raw[0].length;
      const lead = before.filter((t) => t && t.length <= 160);
      const table = raw.map((r) => r.filter((_, i) => raw.some((x) => x[i])));
      const [head, ...body] = table;
      const rows = body.filter((r) => !NOT_SHOWN.test(r.join(" ").normalize("NFKC").replace(/\s/g, "")));
      const cells = rows.flatMap((r) => r.slice(1));
      const near = [...lead, ...head].join(" ").normalize("NFKC");
      const readable =
        raw.every((r) => r.length === width) && head.length >= 3 && head.length <= 7 && rows.length >= 1 && rows.length <= 24 &&
        PLAN.test(head.join(" ")) && ACTUAL.test(head.join(" ")) &&
        // A second heading row under the first: its columns are the real ones.
        !rows[0].slice(1).some((c) => PLAN.test(c) || ACTUAL.test(c)) &&
        // A figure under a column with no name.
        !head.some((h, i) => i > 0 && !h && rows.some((r) => /\d/.test(r[i].normalize("NFKC")))) &&
        cells.filter((c) => /\d/.test(c.normalize("NFKC"))).length >= cells.length / 2 &&
        rows.every((r) => ANY_UNIT.test(near.replace(/目標|実績|計画/g, "")) || ANY_UNIT.test(r.join(" ").normalize("NFKC")));
      if (!readable) { refused = true; continue; }
      const key = JSON.stringify(rows);
      if (!seen.has(key)) { seen.add(key); found.push({ lead: lead.filter((t) => !NOT_SHOWN.test(t.normalize("NFKC"))), rows: [head, ...rows], ...(rows.length < body.length && { omitted: body.length - rows.length }) }); }
    }
  }
  return found.length > 0 ? { value: found.slice(0, 6) } : { reason: refused ? "表の形を読めない" : "記載なし" };
}

/** @param {any[] | undefined} blocks @param {number | null} revenue @param {string} periodEnd */
function readOrdersOrWork(blocks, revenue, periodEnd) {
  const orders = readOrders(blocks, revenue);
  if ("value" in orders || !blocks) return orders;
  const work = readWorkInHand(blocks, periodEnd);
  if (!work || "reason" in work) return work ?? orders;
  const { total, segments } = work.value;
  const { orders: taken, backlog } = total ?? segments[0];
  return !revenue || taken > revenue * 5 || backlog > revenue * 20 || backlog === null ? { reason: "売上高と合わない" } : work;
}

/**
 * The end of the period a filing prints in its title, 「有価証券報告書－第16期(2025/04/01－2026/03/31)」. The newest year on
 * file is not always the filing's: a year whose 売上高 is 「－」 may be missing (JCE-385).
 * @param {string | undefined} title
 */
export function titlePeriodEnd(title) {
  const m = /[－-]\s*(\d{4})\/(\d{2})\/(\d{2})\)/.exec(title ?? "");
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

const BORROWING_UNIT = /[((](円|千円|百万円|億円)[))]/;
const REPAYMENT_YEARS = ["1年超2年以内", "2年超3年以内", "3年超4年以内", "4年超5年以内"];

/**
 * 借入金等明細表 (JCE-388). Kept only when its rows add up to the printed total and its 短期・長期借入金 are those of the
 * balance sheet on file, which also proves the unit and that the table is the group's (or the 提出会社's) own.
 * @param {any[] | undefined} blocks
 * @param {{ role: string, amount: number }[] | undefined} balanceSheet of the same year
 */
export function readBorrowings(blocks, balanceSheet) {
  if (!blocks) return { reason: "表がない" };
  const tables = blocks.filter((b) => b.type === "table");
  const main = tables.find((t) => t.rows[0]?.some((/** @type {string} */ c) => /期首残高/.test(plain(c))));
  if (saysNone(blocks)) {
    return balanceSheet?.some((l) => /borrowings$/.test(l.role) && l.amount > 0) ? { reason: "貸借対照表には借入金がある" } : balanceSheet ? { value: NO_ITEMS } : { reason: "貸借対照表がない" };
  }
  if (!main) return { reason: "期首・期末残高の表がない" };
  const outside = plain(blocks.filter((b) => b.type !== "table").map((b) => b.text).join(" "));
  /** @param {any[]} head */
  const unitOf = (head) => {
    const own = [...new Set(head.flatMap((c) => BORROWING_UNIT.exec(plain(c))?.[1] ?? []))];
    const around = [...new Set([...outside.matchAll(/単位[::](円|千円|百万円|億円)/g)].map((m) => m[1]))];
    const found = own.length > 0 ? own : around;
    return found.length === 1 ? UNIT[/** @type {keyof typeof UNIT} */ (found[0])] : null;
  };
  /** @param {unknown} cell @param {number} unit @returns {number | null | undefined} undefined: not a printed amount */
  const amount = (cell, unit) => {
    const s = plain(cell);
    if (s !== "" && DASH.test(s)) return null;
    return /^\d[\d,]*$/.test(s) ? Number(s.replaceAll(",", "")) * unit : undefined;
  };
  const head = main.rows[0].map(plain);
  const at = (/** @type {RegExp} */ re) => head.findIndex((/** @type {string} */ c) => re.test(c));
  const [opening, closing, rate, due] = [at(/期首残高/), at(/期末残高/), at(/利率/), at(/返済期限/)];
  const unit = unitOf(main.rows[0]);
  if (closing < 0 || rate < 0 || due < 0) return { reason: "列を特定できない" };
  if (!unit) return { reason: "単位を特定できない" };
  if (main.rows.some((/** @type {string[]} */ r) => r.length !== head.length)) return { reason: "列数が違う行がある" };
  const printed = (/** @type {unknown} */ c) => (DASH.test(plain(c)) ? null : String(c).replace(/\s+/g, " ").trim());
  /** The row's name as printed, without line breaks and reference marks. */
  const named = (/** @type {unknown} */ c) => String(c ?? "").replace(/\s+/g, "").replace(/[(（][注※][\d０-９]*[)）]?|※[\d０-９]*/g, "");
  const rows = [];
  for (const r of main.rows.slice(1)) {
    const [o, c] = [amount(r[opening], unit), amount(r[closing], unit)];
    // A heading row such as 「その他有利子負債」 above its own items carries no amount at all.
    if (plain(r[opening]) === "" && plain(r[closing]) === "") continue;
    if (o === undefined || c === undefined) return { reason: "金額として読めない欄がある" };
    rows.push({ name: named(r[0]), opening: o, closing: c, rate: printed(r[rate]), due: printed(r[due]) });
  }
  const total = rows.at(-1);
  if (!total || !/^(合計|計)$/.test(total.name)) return { reason: "合計の行がない" };
  const items = rows.slice(0, -1);
  if (items.length === 0 || items.some((r) => !r.name)) return { reason: "名前のない行がある" };
  for (const k of /** @type {const} */ (["opening", "closing"])) {
    const sum = items.reduce((s, r) => s + (r[k] ?? 0), 0);
    // Each printed amount is cut to its unit, so the sum may miss the total by less than one unit a row.
    if (Math.abs(sum - (total[k] ?? 0)) > items.length * unit) return { reason: "行の合計が印字の合計と合わない" };
  }
  if ((total.opening ?? 0) === 0 && (total.closing ?? 0) === 0) return { reason: "残高がない" };
  const onSheet = (/** @type {string} */ role) => balanceSheet?.find((l) => l.role === role)?.amount;
  const inTable = (/** @type {RegExp} */ re) => items.filter((r) => re.test(plain(r.name))).reduce((s, r) => s + (r.closing ?? 0), 0);
  const CURRENT_PORTION = /^1年以?内.*長期借入金|^長期借入金.1年以?内(に?返済予定)?の?(もの)?.?$/;
  const [short, current] = [inTable(/^短期借入金/), inTable(CURRENT_PORTION)];
  const near = (/** @type {number} */ sheet, /** @type {number} */ table) => Math.abs(sheet - table) < unit;
  let agreed = 0;
  for (const [role, fits] of /** @type {[string, (amount: number) => boolean][]} */ ([
    // A balance sheet with no row for it prints the current portion of long-term loans inside 短期借入金.
    ["short-term-borrowings", (amount) => near(amount, short) || (onSheet("current-portion-of-long-term-borrowings") === undefined && Math.abs(amount - short - current) < 2 * unit)],
    ["current-portion-of-long-term-borrowings", (amount) => near(amount, current)],
    ["long-term-borrowings", (amount) => near(amount, inTable(/^長期借入金/) - inTable(/^長期借入金.1年以?内(に?返済予定)?の?(もの)?.?$/))],
  ])) {
    const sheet = onSheet(role);
    if (sheet === undefined) continue;
    if (!fits(sheet)) return { reason: "貸借対照表の借入金と合わない" };
    agreed++;
  }
  // Leases alone: neither the schedule nor the balance sheet has a loan, which is an agreement too.
  const noLoans = balanceSheet !== undefined && !items.some((r) => /借入/.test(r.name) && ((r.closing ?? 0) !== 0));
  if (agreed === 0 && !noLoans) return { reason: "貸借対照表に照らせる借入金がない" };
  const later = tables.find((t) => t !== main && REPAYMENT_YEARS.every((y, i) => plain(t.rows[0]?.[t.rows[0].length - 4 + i]).startsWith(y)));
  const laterUnit = later && unitOf(later.rows[0]);
  const repayments = later && laterUnit
    ? later.rows.slice(1).map((/** @type {string[]} */ r) => ({ name: named(r[0]), amounts: r.slice(-4).map((c) => amount(c, laterUnit)) }))
    : [];
  // The schedule is the smaller half: read whole or left out, without taking the balances with it.
  const whole = repayments.length > 0 && later.rows.every((/** @type {string[]} */ r) => r.length === 5) && repayments.every((/** @type {any} */ r) => r.name && !r.amounts.includes(undefined));
  return { value: { items, total: { opening: total.opening, closing: total.closing }, ...(whole ? { repayments } : {}) } };
}

/** Rows with every spanning cell repeated over the columns and rows it covers. @param {any[][]} rows */
export function gridOf(rows) {
  /** @type {string[][]} */
  const grid = [];
  rows.forEach((row, y) => {
    grid[y] ??= [];
    let x = 0;
    for (const cell of row) {
      const [text, across, down] = Array.isArray(cell) ? cell : [cell, 1, 1];
      while (grid[y][x] !== undefined) x++;
      for (let dy = 0; dy < down; dy++) for (let dx = 0; dx < across; dx++) (grid[y + dy] ??= [])[x + dx] = text;
      x += across;
    }
  });
  return grid.slice(0, rows.length);
}

/** A filing that answers 「該当事項はありません」: the balance is none, which is not the same as not read. */
const NO_ITEMS = { items: [], total: { opening: null, closing: null } };

/**
 * 社債明細表 (JCE-407): only the total at the start and the end of the year. Kept when the bonds add up to it and, where
 * the balance sheet on file has a row for bonds, that row agrees.
 * @param {{ blocks: any[] } | undefined} note
 * @param {{ role: string, amount: number }[] | undefined} balanceSheet of the same year
 */
export function readBonds(note, balanceSheet) {
  if (!note) return { reason: "表がない" };
  const sheet = (balanceSheet ?? []).filter((l) => l.role === "bonds" || l.role === "current-portion-of-bonds");
  const onSheet = sheet.reduce((s, l) => s + l.amount, 0);
  if (saysNone(note.blocks)) return onSheet > 0 ? { reason: "貸借対照表には社債がある" } : { value: { opening: 0, closing: 0 } };
  const tables = note.blocks.filter((b) => b.type === "table").map((t) => gridOf(t.rows));
  const main = tables.filter((g) => g[0]?.some((c) => /期末残高/.test(plain(c))));
  if (main.length !== 1) return { reason: "残高の表を特定できない" };
  // The unit may stand in a second heading row: 「当期末残高」 over 「（百万円）」.
  const column = main[0][0].findIndex((c) => /期末残高/.test(plain(c)));
  let headings = 1;
  while (headings < main[0].length && /^[((](円|千円|百万円|億円)[))]$/.test(plain(main[0][headings][column]))) headings++;
  const head = main[0][0].map((_, i) => main[0].slice(0, headings).map((r) => plain(r[i])).join(""));
  const at = (/** @type {RegExp} */ re) => head.flatMap((c, i) => (re.test(c) ? [i] : []));
  const [opening, closing] = [at(/期首残高/), at(/期末残高/)];
  if (opening.length !== 1 || closing.length !== 1) return { reason: "列を特定できない" };
  const around = plain(note.blocks.filter((b) => b.type !== "table").map((b) => b.text).join(" "));
  const units = new Set(head.flatMap((c) => BORROWING_UNIT.exec(c)?.[1] ?? []));
  if (units.size === 0) for (const m of around.matchAll(/単位[::](円|千円|百万円|億円)/g)) units.add(m[1]);
  if (units.size !== 1) return { reason: "単位を特定できない" };
  const unit = UNIT[/** @type {keyof typeof UNIT} */ ([...units][0])];
  /** 「72,000 (72,000)」: the part due within a year stands under the balance in brackets. @param {unknown} cell */
  const amount = (cell) => {
    const s = plain(cell).replace(/[(\[〔<【][^)\]〕>】]*[)\]〕>】]/g, "");
    if (DASH.test(s)) return 0;
    return /^\d[\d,]*$/.test(s) ? Number(s.replaceAll(",", "")) * unit : undefined;
  };
  const rows = main[0].slice(headings).filter((r) => amount(r[closing[0]]) !== undefined || amount(r[opening[0]]) !== undefined);
  const isTotal = (/** @type {string[]} */ r) => r.some((c) => /^(合計|計|総合計)$/.test(plain(c)));
  const totals = rows.filter(isTotal);
  // One bond alone may be printed without a total.
  if (totals.length === 0 && rows.length === 1) totals.push(rows[0]);
  if (totals.length !== 1) return { reason: "合計の行を特定できない" };
  const items = rows.length === 1 ? rows : rows.filter((r) => !isTotal(r) && !r.some((c) => /^小計$/.test(plain(c))));
  const value = { opening: amount(totals[0][opening[0]]), closing: amount(totals[0][closing[0]]) };
  if (value.opening === undefined || value.closing === undefined) return { reason: "金額として読めない欄がある" };
  for (const [k, i] of /** @type {const} */ ([["opening", opening[0]], ["closing", closing[0]]])) {
    const sum = items.reduce((s, r) => s + (amount(r[i]) ?? NaN), 0);
    if (!(Math.abs(sum - /** @type {number} */ (value[k])) <= items.length * unit)) return { reason: "行の合計が印字の合計と合わない" };
  }
  if (sheet.length > 0 && Math.abs(onSheet - value.closing) > 2 * unit) return { reason: "貸借対照表の社債と合わない" };
  return { value };
}

/**
 * 地域ごとの情報（有形固定資産） (JCE-414): the year's property, plant and equipment by where it stands, kept when the regions
 * add up to the printed total. Two answers without a table are kept as what they say: over 90% stands in Japan, so the
 * filing leaves the table out; or none stands abroad.
 * @param {{ blocks: any[] } | undefined} note
 */
export function readRegionalAssets(note) {
  if (!note) return { reason: "項目がない" };
  const text = plain(note.blocks.filter((b) => b.type !== "table").map((b) => b.text).join(" "));
  const tables = [];
  let heading = "";
  for (const b of note.blocks) {
    if (b.type !== "table") { heading = plain(b.text); continue; }
    const grid = gridOf(b.rows).filter((r) => r.some((c) => plain(c) !== "" && !/^[((]?単位[::].*$/.test(plain(c))));
    if (grid.some((r) => r.some((c) => /^[\d,]+$/.test(plain(c))))) tables.push({ grid, heading });
  }
  if (tables.length === 0) {
    const ABROAD = "(?:(?:本邦|日本|国内)以外(?:の国又は地域)?|海外)";
    if (new RegExp(`${ABROAD}(?:に(?:所在|存在|保有|所有)?(?:している|する)?|の)(?:有形)?固定資産(?:の金額|額)?(?:が|は|を)(?:ない|無い|ありません|存在しない|有していない)`).test(text) || /有形固定資産は、?(全て|すべて)(本邦|日本|国内)に(所在|存在)/.test(text)) return { value: { state: "none-abroad" } };
    if (/(本邦|日本|国内)に(所在|存在)(している|する)有形固定資産(の金額|の額|の残高|の割合|額)?(が|は).{0,40}(90|9割).{0,8}超/.test(text)) return { value: { state: "mostly-japan" } };
    return { reason: "表も決まった文もない" };
  }
  const now = tables.length === 1 ? tables : tables.filter((t) => /当(連結)?(会計|事業)年度|当期/.test(t.heading) && !/前(連結)?(会計|事業)年度/.test(t.heading));
  if (now.length !== 1) return { reason: "当期の表を特定できない" };
  const { grid } = now[0];
  const units = new Set([...plain(JSON.stringify(note.blocks)).matchAll(/[((](?:単位[::])?(円|千円|百万円|億円)[))]|単位[::](円|千円|百万円|億円)/g)].map((m) => m[1] ?? m[2]));
  if (units.size !== 1) return { reason: "単位を特定できない" };
  const unit = UNIT[/** @type {keyof typeof UNIT} */ ([...units][0])];
  const isAmount = (/** @type {unknown} */ c) => /^\d[\d,]*$/.test(plain(c));
  const values = grid.filter((r) => r.some(isAmount));
  if (values.length !== 1 || grid.at(-1) !== values[0]) return { reason: "金額の行が1つでない" };
  /** @type {Map<string, number>} */
  const columns = new Map();
  for (let x = 0; x < values[0].length; x++) {
    const heads = [...new Set(grid.slice(0, -1).map((r) => tidy(r[x]).replace(/ /g, "")).filter((c) => c && !/単位[::]|^[((](千|百万|億)?円[))]$|^([((]\d[))])?有形固定資産$/.test(c)))];
    const cell = plain(values[0][x]);
    // The row's own name, or an empty column.
    if (heads.length === 0) { if (isAmount(cell)) return { reason: "見出しのない金額がある" }; continue; }
    // 「うち韓国」 is a part of the region beside it, already counted there.
    if (/^[((]?(うち|内)/.test(/** @type {string} */ (heads.at(-1)))) continue;
    if (!isAmount(cell) && !(cell !== "" && DASH.test(cell))) return { reason: "金額として読めない欄がある" };
    const amount = isAmount(cell) ? Number(cell.replaceAll(",", "")) * unit : 0;
    const name = heads.join("／");
    // One region over two columns prints its amount once.
    if (columns.has(name) && columns.get(name) !== amount) return { reason: "同じ見出しに2つの金額がある" };
    columns.set(name, amount);
  }
  const totals = ["合計", "総計", "連結合計", "計"].filter((n) => columns.has(n));
  if (totals.length === 0) return { reason: "合計がない" };
  const total = /** @type {number} */ (columns.get(totals[0]));
  const items = [...columns].filter(([n]) => !/^(合計|総計|連結合計|計|小計)$/.test(n)).map(([name, amount]) => ({ name, amount })).filter((i) => !(i.amount === 0 && /調整|消去/.test(i.name)));
  if (items.length < 2) return { reason: "地域が1つしかない" };
  if (Math.abs(items.reduce((s, i) => s + i.amount, 0) - total) > items.length * unit) return { reason: "地域の合計が印字の合計と合わない" };
  return { value: { state: "listed", items, total } };
}

const PAY = "RemunerationEtcByCategoryOfDirectorsAndOtherOfficers";
/** The taxonomy's own categories of 【役員の報酬等】. A category a company named itself has no wording here, so its table is left out whole. */
export const OFFICER_CATEGORIES = ["DirectorsExcludingOutsideDirectorsMember", "DirectorsExcludingAuditAndSupervisoryCommitteeMembersAndOutsideDirectorsMember", "DirectorsAppointedAsAuditAndSupervisoryCommitteeMembersExcludingOutsideDirectorsMember", "CorporateAuditorsExcludingOutsideCorporateAuditorsMember", "ExecutiveOfficersMember", "OutsideDirectorsMember", "OutsideCorporateAuditorsMember", "OutsideDirectorsAndOtherOfficersMember"];

/**
 * Officers, their pay by category and the auditor's fees (JCE-410), from the figures the filing tags. Each of the three
 * parts is kept only when it agrees with itself: the share of women with the two counts, the fees with their total.
 * @param {[string, string, string][] | undefined} facts
 */
export function readGovernance(facts) {
  /** @type {Map<string, Set<string>>} */
  const values = new Map();
  for (const [element, context, value] of facts ?? []) {
    const key = `${element} ${context}`;
    values.set(key, (values.get(key) ?? new Set()).add(value));
  }
  /** null for a printed dash, undefined when absent, unreadable or tagged with two values. @param {string} element @param {string} context */
  const figure = (element, context) => {
    const found = [...(values.get(`${element} ${context}`) ?? [])];
    if (found.length !== 1) return undefined;
    return DASH.test(found[0]) ? null : /^\d+(\.\d+)?$/.test(found[0]) ? Number(found[0]) : undefined;
  };
  const at = "FilingDateInstant";
  const [men, women, share] = ["NumberOfMaleDirectorsAndOtherOfficers", "NumberOfFemaleDirectorsAndOtherOfficers", "RatioOfFemaleDirectorsAndOtherOfficers"].map((e) => figure(e, at));
  const people = (men ?? 0) + (women ?? 0);
  // Some filers cut the share off instead of rounding it: 1 of 6 is printed 16%.
  const officers = men !== undefined && women !== undefined && share !== undefined && people > 0 && Math.abs((women ?? 0) / people - (share ?? 0)) < 0.01 ? { men: men ?? 0, women: women ?? 0 } : null;

  const members = [...new Set((facts ?? []).filter(([e]) => e.endsWith(PAY)).map(([, c]) => c))];
  const pay = members.map((context) => ({ category: context.replace(/^CurrentYearDuration_/, ""), people: figure(`NumberOfDirectorsAndOtherOfficers${PAY}`, context), amount: figure(`TotalAmountOfRemunerationEtc${PAY}`, context) }));
  const payRead = pay.length > 0 && pay.every((p) => OFFICER_CATEGORIES.includes(p.category) && p.people !== undefined && p.amount !== undefined);

  /** @param {string} context */
  const fees = (context) => {
    const kind = (/** @type {string} */ k) => {
      const [company, group, total] = ["ReportingCompany", "ConsolidatedSubsidiaries", "Total"].map((s) => figure(`${k}${s}`, context));
      if (company === undefined) return undefined;
      // Each amount is rounded on its own, to millions at the coarsest.
      if (total !== undefined && Math.abs((company ?? 0) + (group ?? 0) - (total ?? 0)) > 2_000_000) return undefined;
      return total !== undefined ? total : group === undefined ? company : undefined;
    };
    const [audit, other] = [kind("AuditFees"), kind("NonAuditFees")];
    return audit === undefined || other === undefined ? null : { audit, other };
  };
  const now = fees("CurrentYearDuration");
  const before = fees("Prior1YearDuration");
  const value = { ...(officers && { officers }), ...(payRead && { pay }), ...(now && { audit: { ...now, ...(before && { previous: before }) } }) };
  return Object.keys(value).length > 0 ? { value } : { reason: "役員・報酬・監査の数値を読めない" };
}

export const eraDate = (/** @type {unknown} */ s) => {
  const m = /(令和)?(\d{1,4}|元)年(\d{1,2})月(\d{1,2})日/.exec(plain(s));
  if (m) m.splice(1, 2, String(m[1] ? 2018 + (m[2] === "元" ? 1 : Number(m[2])) : m[2]));
  return m && m[1].length === 4 ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : undefined;
};
const NUMBER = /^-?\d+(?:\.\d+)?$/;
/**
 * 配当性向 as the 提出会社's table of indicators prints it (JCE-469), newest first; `periods` are the year-ends its columns stand
 * for. A dash is null. The tag holds a fraction of one (0.373 for 37.3%), and a few filers tagged the percentage itself wrongly:
 * a value a hundred times off the same column's 1株当たり配当額 ÷ 1株当たり当期純利益 is that, and the table is left out. Any other
 * difference stands — a split restates one of the two.
 * @param {[string, string, string][] | undefined} facts @param {string[]} periods
 */
export function readPayout(facts, periods) {
  const columns = ["CurrentYearDuration", "Prior1YearDuration", "Prior2YearDuration", "Prior3YearDuration", "Prior4YearDuration"];
  const value = [];
  for (const [i, period] of periods.slice(0, columns.length).entries()) {
    const cells = (/** @type {RegExp} */ element) => [...new Set((facts ?? []).filter(([e, c]) => c === `${columns[i]}_NonConsolidatedMember` && element.test(e)).map(([, , v]) => v))];
    const printed = cells(/^PayoutRatio(IFRS)?SummaryOfBusinessResults$/);
    if (printed.length === 0 && i > 0) break;
    if (printed.length !== 1 || !(DASH.test(printed[0]) || NUMBER.test(printed[0]))) return { reason: printed.length === 0 ? "記載なし" : "値を1つに決められない" };
    if (DASH.test(printed[0])) {
      value.push({ period, ratio: null });
      continue;
    }
    const [dividend, earnings] = [cells(/^DividendPaidPerShare/), cells(/^(Basic)?EarningsLossPerShare/)].map((v) => (v.length === 1 && NUMBER.test(v[0]) ? Number(v[0]) : null));
    const own = dividend && earnings ? dividend / earnings : null;
    const ratio = Number(printed[0]);
    if (own && ratio && (Math.abs(ratio / own / 100 - 1) < 0.05 || Math.abs((ratio / own) * 100 - 1) < 0.05)) return { reason: "桁が100倍ずれている" };
    value.push({ period, ratio: (ratio * 100).toFixed(Math.max(0, (printed[0].split(".")[1] ?? "").length - 2)) });
  }
  return value.some((v) => v.ratio !== null) ? { value } : { reason: value.length > 0 ? "全期が－" : "記載なし" };
}

/**
 * 配当に関する事項 (JCE-417): each dividend whose 基準日 falls in the year, so the year's own dividends stand together whether
 * they were paid in it or after it. Left out whole when one of the year's rows cannot be read, or when the 普通株式 rows do
 * not add up to the year's 1株当たり配当額 on file: a split within the year, or a row the table does not carry.
 * @param {{ blocks: any[] } | undefined} note @param {string} periodEnd @param {number | null | undefined} annual
 */
export function readDividends(note, periodEnd, annual) {
  if (!note) return { reason: "項目がない" };
  if (annual === null || annual === undefined) return { reason: "1株配当の登録がない" };
  // By month: a year from 28 February starts after 29 February of a leap year.
  const start = `${Number(periodEnd.slice(0, 4)) - 1}${periodEnd.slice(4, 7)}`;
  const bare = (/** @type {unknown} */ c) => plain(c).replace(/[(\[](注|※)[^)\]]*[)\]]\d*|※\d*/g, "");
  const around = plain(note.blocks.filter((b) => b.type !== "table").map((b) => b.text).join(" "));
  const outside = new Set([...around.matchAll(/単位[::](円|千円|百万円|億円)/g)].map((m) => m[1]));
  /** @type {Map<string, { kind: string | null, record: string, effective: string, total: number, perShare: string }>} */
  const found = new Map();
  let tables = 0;
  for (const b of note.blocks) {
    if (b.type !== "table") continue;
    const grid = gridOf(b.rows);
    const y = grid.findIndex((r) => r.some((c) => plain(c) === "基準日") && r.some((c) => /効力発生日/.test(plain(c))));
    if (y < 0) continue;
    tables++;
    const head = grid[y].map(plain);
    // A table laid out with empty columns repeats nothing: each heading stands once.
    const at = (/** @type {RegExp} */ re) => { const xs = head.flatMap((c, x) => (re.test(c) ? [x] : [])); return new Set(xs.map((x) => grid.slice(y + 1).map((r) => plain(r[x])).join())).size === 1 ? xs[0] : undefined; };
    const [total, share, record, effective, kind] = [at(/総額/), at(/1株当たり|1株あたり/), at(/^基準日$/), at(/効力発生日/), at(/株式の種類/)];
    if (total === undefined || share === undefined || record === undefined || effective === undefined) return { reason: "列を特定できない" };
    const unit = BORROWING_UNIT.exec(head[total])?.[1] ?? (outside.size === 1 ? [...outside][0] : undefined);
    for (const r of grid.slice(y + 1)) {
      if (r.every((c) => plain(c) === "")) continue;
      const day = eraDate(r[record]);
      if (!day) return { reason: "基準日を読めない" };
      if (day.slice(0, 7) <= start || day > periodEnd) continue;
      const cell = /^(\d{1,3}(?:,\d{3})*|\d+)(百万円|千円|億円|円)?$/.exec(bare(r[total]));
      const own = cell?.[2] ?? unit;
      const sen = /^([\d,]+)円(\d{1,2})銭$/.exec(bare(r[share]));
      const per = sen ? [sen[0], `${sen[1]}.${sen[2].padStart(2, "0")}`] : /^(\d[\d,]*(?:\.\d+)?)(円)?$/.exec(bare(r[share]));
      const paid = eraDate(r[effective]);
      if (!cell || !own || !per || !paid) return { reason: "読めない欄がある" };
      const item = { kind: kind === undefined ? null : tidy(r[kind]) || null, record: day, effective: paid, total: Number(cell[1].replaceAll(",", "")) * UNIT[/** @type {keyof typeof UNIT} */ (own)], perShare: per[1] };
      found.set(JSON.stringify([item.kind, day, paid, item.total, item.perShare]), item);
    }
  }
  if (tables === 0) return { reason: "表がない" };
  if (found.size === 0) return { reason: "当期の配当がない" };
  const common = [...found.values()].filter((d) => d.kind === null || /普通/.test(d.kind)).reduce((sum, d) => sum + Number(d.perShare.replaceAll(",", "")), 0);
  if (Math.abs(common - annual) > 0.011) return { reason: "1株配当の登録と合わない" };
  return { value: [...found.values()].sort((a, b) => a.record.localeCompare(b.record)) };
}

/**
 * 取締役会・株主総会の決議による自己株式の取得 (JCE-420): one item per decision. Kept only when, for every decision of the note, the
 * shares and the yen bought before the year, bought in it and left over add up to the limit the company printed (or, where it prints
 * nothing left over, stay within it).
 * @param {{ blocks: any[] } | undefined} note
 */
export function readBuybacks(note) {
  if (!note) return { reason: "項目がない" };
  /** @typedef {{ shares: number, yen: number }} Bought */
  /** @type {{ by: "board" | "meeting", decided: string, from: string, to: string, limit: Bought, before: Bought, year: Bought }[]} */
  const items = [];
  for (const b of note.blocks) {
    if (b.type !== "table") continue;
    const grid = gridOf(b.rows);
    if (!grid.some((r) => /決議状況/.test(plain(r[0])))) continue;
    const head = grid[0].map(plain);
    const [shares, amount] = [head.findIndex((h) => /^株式数/.test(h)), head.findIndex((h) => /^価[額格]の?総額/.test(h))];
    const unit = BORROWING_UNIT.exec(head[amount] ?? "")?.[1];
    if (shares < 1 || amount < 1 || !unit) return { reason: "列を特定できない" };
    const scale = UNIT[/** @type {keyof typeof UNIT} */ (unit)];
    /** @param {string[]} r @returns {[number, number] | null} */
    const pair = (r) => {
      const [n, y] = [r[shares], r[amount]].map((c) => {
        const t = plain(c).replace(/[(\[]?上限[)\]]?|以内/g, "").replace(/[(\[](注|※)[^)\]]*[)\]]\d*|※\d*/g, "");
        return DASH.test(t) ? 0 : /^(\d{1,3}(,\d{3})*|\d+)(株|円|千円|百万円)?$/.test(t) ? Number(t.replace(/[^\d]/g, "")) : NaN;
      });
      return Number.isNaN(n) || Number.isNaN(y) ? null : [n * (/千株/.test(head[shares]) ? 1000 : 1), y * scale];
    };
    const starts = grid.flatMap((r, y) => (/決議状況/.test(plain(r[0])) ? [y] : []));
    for (const [n, y] of starts.entries()) {
      const rows = grid.slice(y, starts[n + 1] ?? grid.length);
      const row = (/** @type {RegExp} */ re) => { const found = rows.filter((r) => re.test(plain(r[0]))); return found.length === 1 ? pair(found[0]) : null; };
      const label = plain(rows[0][0]);
      const days = [...label.matchAll(/(?:\d{4}|令和(?:\d+|元))年\d{1,2}月\d{1,2}日/g)].map((m) => eraDate(m[0]));
      const [limit, before, year, left] = [pair(rows[0]), row(/^当該?(連結)?(事業|会計)年度前(まで)?における取得/), row(/^当該?(連結)?(事業|会計)年度における取得/), row(/^残存決議株式/)];
      // 「取得日」 and a period of one day name a single day.
      if (days.length === 2) days.push(days[1]);
      if (days.length !== 3 || days.some((d) => !d || d < "2000") || !/取得(期間|日)/.test(label) || String(days[1]) > String(days[2])) return { reason: "決議日と取得期間を読めない" };
      if (!limit || !before || !year || !left || limit[0] === 0 || limit[1] === 0) return { reason: "読めない欄がある" };
      // Each of the four amounts may have been cut to the unit it is printed in.
      const rest = [limit[0] - before[0] - year[0], limit[1] - before[1] - year[1]];
      // 「－」 for what is left says the decision is over (or not begun): then nothing may exceed the limit.
      const closed = left[0] === 0 && left[1] === 0 && rest[0] >= 0 && rest[1] >= -3 * scale;
      if (!closed && (rest[0] !== left[0] || Math.abs(rest[1] - left[1]) > (scale === 1 ? 0 : 3 * scale))) return { reason: "取得と残りの合計が上限と合わない" };
      items.push({ by: /株主総会/.test(label.split("決議状況")[0]) ? "meeting" : "board", decided: /** @type {string} */ (days[0]), from: /** @type {string} */ (days[1]), to: /** @type {string} */ (days[2]), limit: { shares: limit[0], yen: limit[1] }, before: { shares: before[0], yen: before[1] }, year: { shares: year[0], yen: year[1] } });
    }
  }
  return items.length === 0 ? { reason: "決議による取得がない" } : { value: items.sort((a, b) => a.decided.localeCompare(b.decided)) };
}

/** What a note can say changed the number of shares, and which way it can change it. */
const SHARE_REASONS = /** @type {const} */ ([
  ["split", /株式分割|株式の分割|株に分割|割合をもって分割/, 1],
  ["consolidation", /株式併合|株式の併合|株に併合/, -1],
  ["cancellation", /消却/, -1],
  ["warrants", /新株予約権.{0,30}行使|ストック・?オプション.{0,20}行使|転換社債.{0,30}(行使|転換)/, 1],
  ["third-party", /第三者割当/, 1],
  ["public-offering", /公募|一般募集|ブックビルディング/, 1],
  ["restricted-stock", /譲渡制限付(普通)?株式|業績連動型株式報酬|株式報酬/, 1],
  ["exchange", /株式交換|株式交付|株式移転/, 1],
  ["merger", /合併/, 1],
  ["class-conversion", /種類株式.{0,60}(取得|転換)|優先株式.{0,60}(取得|転換)/, 0],
]);
/**
 * 発行済株式総数、資本金等の推移 (JCE-418): each change in the number of shares, kept when every row leads to the next and the
 * last one is the number on file. `reasons` are the kinds of change the row's own note names, never inferred from the figures.
 * @param {{ blocks: any[] } | undefined} note @param {number | null | undefined} issued
 */
export function readShareHistory(note, issued) {
  if (!note) return { reason: "項目がない" };
  if (!issued) return { reason: "株式数の登録がない" };
  const tables = note.blocks.filter((b) => b.type === "table").map((b) => gridOf(b.rows)).filter((g) => g[0]?.some((c) => /総数(増減|増加)/.test(plain(c))));
  if (tables.length !== 1) return { reason: "表を特定できない" };
  const [head, ...rows] = tables[0];
  const heads = head.map(plain);
  const [change, balance] = [heads.flatMap((h, x) => (/総数(増減|増加)/.test(h) ? [x] : [])), heads.flatMap((h, x) => (/総数残高/.test(h) ? [x] : []))];
  if (change.length !== 1 || balance.length !== 1) return { reason: "列を特定できない" };
  const unit = (/** @type {number} */ x) => (/千株/.test(heads[x]) ? 1000 : 1);
  /** @param {unknown} cell @param {number} x */
  const count = (cell, x) => {
    // 「普通株式 7,711,400」 is one number; two kinds of share in one cell are not.
    const s = plain(cell).replace(/[(\[](注|※)[^)\]]*[)\]]\d*/g, "").replace(/^普通株式/, "");
    if (DASH.test(s)) return 0;
    const m = /^([△▲-]?)(\d{1,3}(?:,\d{3})*|\d+)株?$/.exec(s);
    return m ? (m[1] ? -1 : 1) * Number(m[2].replaceAll(",", "")) * unit(x) : undefined;
  };
  // Notes 「(注)1．…」「2．…」 in their printed order; the text up to the next number belongs to the note.
  /** @type {Map<number, string>} */
  const notes = new Map();
  let at = 0;
  for (const line of note.blocks.flatMap((b) => (b.type === "table" ? (gridOf(b.rows)[0]?.some((c) => /総数/.test(plain(c))) ? [] : gridOf(b.rows).map((r) => [...new Set(r.map(tidy))].join(" "))) : [tidy(b.text)]))) {
    const m = /^(?:[(\[]? ?注 ?[)\]]?)? ?[(※*]*(\d{1,2})(?![\d,年月株])[).．、:]? ?(.*)$/.exec(line);
    if (m && Number(m[1]) === at + 1) notes.set(++at, m[2]);
    else if (/^([(\[]? ?注|※)/.test(line) && at === 0) notes.set(0, line);
    else if (notes.has(at)) notes.set(at, notes.get(at) + line);
  }
  const items = [];
  /** @type {number | undefined} */
  let last;
  for (const r of rows) {
    if (r.every((c) => plain(c) === "")) continue;
    const [delta, total] = [count(r[change[0]], change[0]), count(r[balance[0]], balance[0])];
    if (delta === undefined || total === undefined) return { reason: "株式数を読めない欄がある" };
    if (last !== undefined && Math.abs(last + delta - total) > unit(balance[0])) return { reason: "増減と残高がつながらない" };
    const before = last ?? total - delta;
    last = total;
    if (delta === 0) continue;
    const printed = tidy(r[0]);
    const when = printed.replace(/[(\[]?\s*(注|※).*$/, "").replace(/\s+/g, "").trim();
    if (!/\d年/.test(when)) return { reason: "時期を読めない" };
    const cited = [.../(?:注|※)(.*)$/.exec(plain(printed))?.[1].matchAll(/\d{1,2}/g) ?? []].map((m) => Number(m[0]));
    const text = cited.length > 0 ? cited.map((n) => notes.get(n) ?? "").join("") : /注|※/.test(printed) && notes.size === 1 ? [...notes.values()][0] : (notes.get(0) ?? "");
    const reasons = SHARE_REASONS.filter(([kind, words, way]) => words.test(plain(text)) && (way === 0 || Math.sign(delta) === way) && (kind !== "split" || (before > 0 && delta / before >= 0.05))).map(([kind]) => kind);
    items.push({ when, change: delta, total, ...(reasons.length > 0 ? { reasons } : {}) });
  }
  if (last === undefined) return { reason: "行がない" };
  // The number on file may be printed in thousands, or the table's own be.
  if (Math.abs(last - issued) >= (last % 1000 === 0 || issued % 1000 === 0 ? 1000 : 1)) return { reason: "株式数の登録と合わない" };
  return { value: { items, total: last } };
}

const MATTER = /^[((【]?監査上の主要な検討事項の内容(及び|および|、|と)/;
/**
 * 監査上の主要な検討事項 (JCE-415): what the auditor names each matter, from the line above 「…の内容及び決定理由」. An empty
 * list is a report that says there is none to name.
 * @param {{ blocks: any[] } | undefined} note
 */
export function readAuditMatters(note) {
  if (!note) return { reason: "項目がない" };
  /** Every printed line in order: a table row whose cells are one text over several columns is one line. */
  const lines = note.blocks.flatMap((b) => (b.type === "table" ? gridOf(b.rows).map((r) => [...new Set(r.map(tidy).filter(Boolean))]) : [[tidy(b.text)]])).filter((l) => l.length > 0 && l[0] !== "");
  /** @type {string[]} */
  const titles = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].some((c) => MATTER.test(plain(c)))) continue;
    const above = lines[i - 1];
    if (above?.length !== 1) return { reason: "表題の行を特定できない" };
    // Some auditors add where the matter is noted: 「のれんの評価 ・【注記事項】（…）」.
    const title = above[0].replace(/\s+・?\s*[【((].{0,3}(注記事項|連結財務諸表注記).*$/, "").trim();
    if (title.length > 160 || /^監査上の主要な検討事項/.test(title) || /。$/.test(title)) return { reason: "表題として読めない" };
    titles.push(title);
  }
  if (titles.length > 0) return { value: [...new Set(titles)] };
  return /報告すべき(その他の)?監査上の主要な検討事項は(ない|存在しない|ありません)/.test(plain(lines.flat().join(""))) ? { value: [] } : { reason: "表題の行がない" };
}

const PLAN_COLUMNS = { what: /内容/, total: /総額|予定(金)?額|予算(金)?額|計画(金)?額|投資額/, paid: /既支払|支払済/, start: /着手|着工|開始/, end: /完了|完成予定|完成年月|完成$|竣工|開店予定|稼[働動]予定/, place: /会社名|事業所|所在地|店舗名|工場名|物件名|設備所在/, segment: /セグメント|事業部門/ };
/**
 * 設備の新設計画 (JCE-415): what, where, the amount and when, as the company prints it. A company whose table has an amount
 * that is not yen, or one amount over several rows, is left out whole: part of a plan would read as all of it.
 * @param {{ blocks: any[] } | undefined} note
 */
export function readFacilityPlans(note) {
  if (!note) return { reason: "項目がない" };
  const tables = note.blocks.filter((b) => b.type === "table");
  if (tables.length === 0) return { reason: "表がない" };
  const around = plain(note.blocks.map((b) => (b.type === "table" ? b.rows.filter((/** @type {any[]} */ r) => r.length <= 2).flat(2).join(" ") : b.text)).join(" "));
  const outside = new Set([...around.matchAll(/単位[::](円|千円|百万円|億円)/g)].map((m) => m[1]));
  const items = [];
  for (const t of tables) {
    const grid = gridOf(t.rows);
    let heads = 0;
    grid.slice(0, 5).forEach((r, y) => { if (r.some((c) => /内容|総額|予定(金)?額|着手|着工|既支払|セグメント/.test(plain(c))) && !r.some((c) => /^\d[\d,]*$/.test(plain(c)))) heads = y + 1; });
    if (heads === 0) continue;
    const head = grid[0].map((_, x) => [...new Set(grid.slice(0, heads).map((r) => plain(r[x])))].join(""));
    const at = (/** @type {keyof typeof PLAN_COLUMNS} */ k) => head.flatMap((c, x) => (PLAN_COLUMNS[k].test(c) ? [x] : []));
    const paid = at("paid");
    const total = at("total").filter((x) => !paid.includes(x) && !/増加|今後|収益|売上/.test(head[x]));
    const named = at("what").filter((x) => !total.includes(x));
    // Retailers print 「区分」 (新設・改装) where others describe the equipment.
    const what = named.length > 0 ? named : head.flatMap((c, x) => (/^(設備の)?区分$/.test(c) ? [x] : []));
    if (total.length === 0 && what.length === 0) continue;
    // A list of disposals has no amount to be invested.
    if (/除却|売却|廃却/.test(head.join("")) && total.length === 0) continue;
    if (total.length !== 1 || what.length !== 1 || paid.length > 1) return { reason: "列を特定できない" };
    const unitOf = (/** @type {number} */ x) => { const own = BORROWING_UNIT.exec(head[x])?.[1] ?? /(百万円|千円|億円)/.exec(head[x])?.[1]; return own ?? (outside.size === 1 ? [...outside][0] : undefined); };
    const unit = unitOf(total[0]);
    if (!unit) return { reason: "単位を特定できない" };
    if (t.rows.some((/** @type {any[]} */ r) => r.some((c) => Array.isArray(c) && c[2] > 1 && /^\d[\d,]*$/.test(plain(c[0]))))) return { reason: "数行にまたがる金額がある" };
    /** @param {unknown} cell @param {string} u */
    const amount = (cell, u) => {
      // Not plain(): it would join two amounts printed on two lines of one cell into one (ケル, 四電工).
      const s = tidy(cell);
      if (DASH.test(plain(s)) || /^(未定|未確定)$/.test(plain(s))) return null;
      return /^(\d{1,3}(,\d{3})+|\d+)$/.test(s) ? Number(s.replaceAll(",", "")) * UNIT[/** @type {keyof typeof UNIT} */ (u)] : undefined;
    };
    const [start, end, place, segment] = [at("start"), at("end"), at("place"), at("segment")];
    // 「着手及び完了予定年月」 over 「着手」「完了」: the lower heading tells the two apart.
    const low = (/** @type {number} */ x) => plain(grid[heads - 1][x]);
    const from = start.length > 1 ? start.filter((x) => PLAN_COLUMNS.start.test(low(x)) && !PLAN_COLUMNS.end.test(low(x))) : start;
    const until = end.length > 1 ? end.filter((x) => PLAN_COLUMNS.end.test(low(x))) : end;
    const cellsAt = (/** @type {string[]} */ r, /** @type {number[]} */ xs) => [...new Set(xs.map((x) => tidy(r[x])).filter((c) => !DASH.test(c)))].join(" ");
    for (const r of grid.slice(heads)) {
      if (r.every((c) => plain(c) === "")) continue;
      if (r.some((c) => /^(合計|計|小計|総計)$/.test(plain(c)))) continue;
      const cost = amount(r[total[0]], unit);
      const sofar = paid.length ? amount(r[paid[0]], unitOf(paid[0]) ?? unit) : null;
      if (cost === undefined || sofar === undefined) return { reason: "円でない金額か、読めない欄がある" };
      const name = tidy(r[what[0]]);
      const described = name !== "" && !DASH.test(name);
      if (!described && cost === null && sofar === null) continue; // a heading inside the table
      items.push({ where: cellsAt(r, place.length ? place : segment) || null, what: described ? name : null, total: cost, paid: sofar, start: (from.length === 1 && cellsAt(r, from)) || null, end: (until.length === 1 && cellsAt(r, until)) || null });
    }
  }
  if (items.length === 0) return { reason: "計画の行がない" };
  return { value: items };
}

/** Rows shown at most; the rest are counted. */
const FACILITIES = 20;
/**
 * 主要な設備の状況 (JCE-421): the sites with the largest book value. Every row of every table that prints a 合計 must equal the sum of
 * its parts, and all together may not exceed the total assets on file: that is what shows columns and unit were read right.
 * @param {{ blocks: any[] } | undefined} note @param {number | null | undefined} totalAssets
 */
export function readFacilities(note, totalAssets) {
  if (!note) return { reason: "項目がない" };
  if (!totalAssets) return { reason: "総資産の登録がない" };
  const tables = note.blocks.filter((b) => b.type === "table");
  const around = plain(note.blocks.map((b) => (b.type === "table" ? b.rows.filter((/** @type {any[]} */ r) => r.length <= 2).flat(2).join(" ") : b.text)).join(" "));
  const outside = new Set([...around.matchAll(/単位[::](円|千円|百万円|億円)/g)].map((m) => m[1]));
  /** @type {{ company: string | null, where: string, what: string | null, book: number, employees: number | null }[]} */
  const items = [];
  for (const t of tables) {
    const grid = gridOf(t.rows);
    const y = grid.findIndex((r) => r.some((c) => /^(合計|計)$/.test(plain(c))));
    if (y < 0 || y > 3) continue;
    const head = grid[y].map((_, x) => [...new Set(grid.slice(0, y + 1).map((r) => plain(r[x])))].join(""));
    const find = (/** @type {RegExp} */ re) => head.flatMap((h, x) => (re.test(h) ? [x] : []));
    const booked = find(/帳簿|価額/);
    const total = booked.filter((x) => /^(合計|計)$/.test(plain(grid[y][x])));
    const [place, company, address, what, staff] = [find(/事業所|店舗名|工場名|施設名|物件名|名称.*所在地/).filter((x) => !booked.includes(x)), find(/^(子)?会社名(?!.*(事業所|所在))/), find(/^所在地|^会社名.*所在/), find(/設備の?内容/), find(/従業員/)];
    // One amount or head count over several rows would be counted once for each.
    const spanned = t.rows.some((/** @type {any[]} */ r) => r.some((c) => Array.isArray(c) && c[2] > 1 && /^\d[\d,]*/.test(plain(c[0]))));
    // A table by segment, not by site.
    if (place.length + company.length + address.length === 0) continue;
    // A yearly rent printed among the amounts is not a book value (アドバンスクリエイト).
    if (/賃借料|リース料/.test(booked.map((x) => head[x]).join("")) || grid.some((r) => what.some((x) => /賃借料/.test(plain(r[x]))))) return { reason: "賃借料が混じる" };
    if (spanned) return { reason: "数行にまたがる数字がある" };
    if (total.length !== 1) return { reason: "合計の列を特定できない" };
    const parts = booked.filter((x) => x !== total[0]);
    const unit = BORROWING_UNIT.exec(head[total[0]])?.[1] ?? /(百万円|千円|億円)/.exec(head[total[0]])?.[1] ?? (outside.size === 1 ? [...outside][0] : undefined);
    if (!unit || parts.length === 0) return { reason: "単位か内訳を特定できない" };
    // Land carries its area, and leased parts their rent, in brackets beside the amount.
    const amount = (/** @type {unknown} */ c) => { const s = tidy(tidy(c).replace(/[(\[<〔《【][^)\]>〕》】]*[)\]>〕》】]/g, " ").replace(/※\d*/g, "")); return DASH.test(plain(s)) ? 0 : /^(\d{1,3}(,\d{3})+|\d+)$/.test(s) ? Number(s.replaceAll(",", "")) : NaN; };
    // A break inside a bracketed address or a company's name is the column's width, not a space.
    const unbroken = (/** @type {string} */ s) => s.replace(/(?<=[^\x00-\x7f]) (?=[^\x00-\x7f])/g, "");
    const words = (/** @type {string[]} */ r, /** @type {number[]} */ xs) => [...new Set(xs.map((x) => tidy(r[x])).filter((c) => !DASH.test(plain(c))))].join(" ").replace(/\([^()]*\)/g, unbroken);
    /** @type {string[]} */
    let above = [];
    for (const printed of grid.slice(y + 1)) {
      const r = printed.map((c, x) => (/^(〃|同上)$/.test(plain(c)) ? (above[x] ?? c) : c));
      above = r;
      if (r.every((c) => plain(c) === "")) continue;
      const [sum, book] = [parts.reduce((n, x) => n + amount(r[x]), 0), amount(r[total[0]])];
      if (Number.isNaN(sum) || Number.isNaN(book)) return { reason: "読めない欄がある" };
      // Each part is cut to the unit.
      if (Math.abs(sum - book) > parts.length) return { reason: "内訳と合計が合わない" };
      if (r.some((c) => /^(合計|計|小計|総計)$/.test(plain(c))) || book === 0) continue;
      const where = words(r, [...place, ...address].sort((a, b) => a - b));
      const owner = unbroken(words(r, company));
      if (!where && !owner) return { reason: "場所の名前がない" };
      const people = staff.length === 1 ? amount(r[staff[0]]) : NaN;
      items.push({ company: where && owner ? owner : null, where: where || owner, what: words(r, what) || null, book: book * UNIT[/** @type {keyof typeof UNIT} */ (unit)], employees: Number.isNaN(people) || DASH.test(plain(r[staff[0]])) ? null : people });
    }
  }
  if (items.length === 0) return { reason: "設備の表がない" };
  if (items.reduce((n, i) => n + i.book, 0) > totalAssets) return { reason: "合計が総資産を超える" };
  return { value: { items: [...items].sort((a, b) => b.book - a.book).slice(0, FACILITIES), count: items.length } };
}

/** The year-ends back from `periodEnd` while each is one normal year before the next: a changed year-end ends the run. @param {{periodEnd: string}[]} records @param {string} periodEnd */
export function yearEnds(records, periodEnd) {
  const ends = records.map((r) => r.periodEnd).filter((p) => p <= periodEnd).sort().reverse();
  const broken = ends.findIndex((p, i) => i > 0 && Math.abs((Date.parse(ends[i - 1]) - Date.parse(p)) / 86_400_000 - 365) > 5);
  return broken < 0 ? ends : ends.slice(0, broken);
}

/** @param {string} dir */
export function readDump(dir) {
  return readdirSync(dir).filter((f) => /^dump-\d+\.jsonl\.gz$/.test(f)).flatMap((f) => gunzipSync(readFileSync(join(dir, f))).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)));
}

if (process.argv[1]?.endsWith("filing-tables.mjs")) {
  const args = process.argv.slice(2);
  const lines = readDump(args[args.indexOf("--dump") + 1]);
  /** @type {Record<string, any>} */
  const companies = {};
  /** @type {Record<string, Record<string, number>>} */
  const tally = { price: {}, customers: {}, holdings: {}, orders: {}, plans: {}, borrowings: {}, bonds: {}, governance: {}, regionalAssets: {}, auditMatters: {}, facilityPlans: {}, dividends: {}, payout: {}, shareHistory: {}, buybacks: {}, facilities: {}, capitalRatio: {}, loanClasses: {} };
  for (const line of lines.sort((a, b) => a.id.localeCompare(b.id))) {
    const entry = JSON.parse(readFileSync(`src/data/companies/${line.id}.json`, "utf8"));
    const source = entry.sources.find((/** @type {any} */ s) => (s.docId ?? s.url ?? "").includes(line.docId ?? "?"));
    line.periodEnd = titlePeriodEnd(source?.title) ?? line.periodEnd;
    const year = entry.financials.find((/** @type {any} */ r) => r.periodEnd === line.periodEnd);
    // The entry may have moved to a newer filing since the dump: a table is kept only beside the filing it came from.
    if (!year || !source || !year.sourceIds.includes(source.id)) continue;
    const balanceSheet = entry.financialStatements?.find((/** @type {any} */ s) => s.periodEnd === line.periodEnd)?.balanceSheet;
    // The filing company's own schedule stands for the group only where there is no group: 「該当なし」 of one says nothing of the other.
    const own = line.sections.AnnexedDetailedScheduleOfBorrowingsFinancialStatementsTextBlock;
    const alone = year.revenueBasis !== undefined || own?.flat().some((/** @type {any} */ b) => b.type === "table") ? own : undefined;
    const discussion = line.sections.ManagementAnalysisOfFinancialPositionOperatingResultsAndCashFlowsTextBlock?.flat() ?? [];
    const read = {
      price: readPrice(line.sections.sharePriceTable, line.periodEnd),
      customers: readCustomers(line.sections.InformationForEachOfMainCustomersTextBlock, year.revenue),
      holdings: readHoldings(line.facts),
      orders: readOrdersOrWork(discussion, year.revenue, line.periodEnd),
      plans: readPlans(["BusinessPolicyBusinessEnvironmentIssuesToAddressEtcTextBlock", "ManagementAnalysisOfFinancialPositionOperatingResultsAndCashFlowsTextBlock"].map((k) => (line.sections[k] ?? []).flat())),
      borrowings: readBorrowings((line.sections.AnnexedConsolidatedDetailedScheduleOfBorrowingsTextBlock ?? alone)?.flat(), balanceSheet),
      bonds: line.notes?.bonds?.scope === "company" && year.revenueBasis === undefined ? { reason: "提出会社だけの表" } : readBonds(line.notes?.bonds, balanceSheet),
      governance: readGovernance(line.facts),
      regionalAssets: readRegionalAssets(line.notes?.["assets-by-region"]),
      auditMatters: readAuditMatters(line.notes?.["key-audit-matters"]),
      facilities: readFacilities(line.notes?.facilities, year.totalAssets),
      buybacks: readBuybacks(line.notes?.buybacks),
      capitalRatio: readCapital(discussion, line.periodEnd),
      loanClasses: readLoanClasses(discussion, line.periodEnd, year.totalAssets),
      shareHistory: readShareHistory(line.notes?.shares, entry.shareFacts?.fiscalYear === year.fiscalYear ? entry.shareFacts.issuedShares : undefined),
      dividends: readDividends(line.notes?.dividends, line.periodEnd, entry.shareFacts?.fiscalYear === year.fiscalYear ? entry.shareFacts.dividendPerShare : undefined),
      facilityPlans: readFacilityPlans(line.notes?.["facility-plans"]),
      payout: readPayout(line.facts, yearEnds(entry.financials, line.periodEnd)),
    };
    if (args.includes("--write")) {
      const debt = "value" in read.borrowings && "value" in read.bonds
        ? {
            fiscalYear: year.fiscalYear,
            periodEnd: year.periodEnd,
            borrowings: { opening: read.borrowings.value.total.opening ?? 0, closing: read.borrowings.value.total.closing ?? 0 },
            bonds: read.bonds.value,
            sourceIds: [source.id],
          }
        : undefined;
      if (JSON.stringify(entry.interestBearingDebt) !== JSON.stringify(debt)) {
        // Where it stood, or at the end: moving other fields would bury the change in the diff.
        if (debt) entry.interestBearingDebt = debt;
        else delete entry.interestBearingDebt;
        writeFileSync(`src/data/companies/${line.id}.json`, `${JSON.stringify(entry, null, 2)}\n`);
      }
    }
    // The balances of the bonds are kept on the entry alone, and 「該当なし」 has no rows to show.
    const kept = Object.fromEntries(Object.entries(read).flatMap(([k, r]) => ("value" in r && k !== "bonds" && !(k === "borrowings" && r.value.items.length === 0) ? [[k, r.value]] : [])));
    for (const [k, r] of Object.entries(read)) {
      const key = "value" in r ? (r.value === null ? "記載なし" : "読めた") : /** @type {any} */ (r).reason;
      tally[k][key] = (tally[k][key] ?? 0) + 1;
    }
    if (Object.keys(kept).length > 0) companies[line.id] = { docId: line.docId, periodEnd: line.periodEnd, ...kept };
  }
  for (const [k, t] of Object.entries(tally)) console.log(k, Object.entries(t).sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} ${n}`).join(" / "));
  if (args.includes("--write")) {
    for (const f of readdirSync("src/data").filter((n) => /^filing-tables-\d+\.json$/.test(n))) rmSync(join("src/data", f));
    const SHARDS = 4;
    const ids = Object.keys(companies);
    for (let n = 0; n < SHARDS; n++) {
      const part = ids.slice(Math.floor((n * ids.length) / SHARDS), Math.floor(((n + 1) * ids.length) / SHARDS));
      // One company a line: a diff shows which companies changed, without a line per cell.
      writeFileSync(`src/data/filing-tables-${n}.json`, `{"companies":{\n${part.map((id) => `${JSON.stringify(id)}:${JSON.stringify(companies[id])}`).join(",\n")}\n}}\n`);
    }
  }
}
