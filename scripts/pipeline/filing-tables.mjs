#!/usr/bin/env node
/**
 * Three tables of the newest 有価証券報告書, read from the filing dump (JCE-365) into src/data/filing-tables-<n>.json:
 *
 *   price      最高株価・最低株価 of the 提出会社 summary, as printed, by fiscal year (JCE-342)
 *   customers  主要な顧客ごとの情報: the customers the filing names, with the revenue from each (JCE-369)
 *   holdings   特定投資株式 (政策保有株): shares held and the amount on the balance sheet, this year and last (JCE-369)
 *
 *   node scripts/pipeline/filing-tables.mjs --dump <dir> [--write]
 *
 * A table that fails a check is left out and counted by reason, never repaired. Nothing here is computed: amounts are
 * the printed number times the printed unit.
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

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
  const tally = { price: {}, customers: {}, holdings: {} };
  for (const line of lines.sort((a, b) => a.id.localeCompare(b.id))) {
    const entry = JSON.parse(readFileSync(`src/data/companies/${line.id}.json`, "utf8"));
    const year = entry.financials.find((/** @type {any} */ r) => r.periodEnd === line.periodEnd);
    const source = entry.sources.find((/** @type {any} */ s) => (s.docId ?? s.url ?? "").includes(line.docId ?? "?"));
    // The entry may have moved to a newer filing since the dump: a table is kept only beside the filing it came from.
    if (!year || !source || !year.sourceIds.includes(source.id)) continue;
    const read = {
      price: readPrice(line.sections.sharePriceTable, line.periodEnd),
      customers: readCustomers(line.sections.InformationForEachOfMainCustomersTextBlock, year.revenue),
      holdings: readHoldings(line.facts),
    };
    const kept = Object.fromEntries(Object.entries(read).flatMap(([k, r]) => ("value" in r ? [[k, r.value]] : [])));
    for (const [k, r] of Object.entries(read)) {
      const key = "value" in r ? "読めた" : /** @type {any} */ (r).reason;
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
