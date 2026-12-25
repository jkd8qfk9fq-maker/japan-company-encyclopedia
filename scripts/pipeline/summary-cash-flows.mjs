#!/usr/bin/env node
/**
 * The cash rows of 主要な経営指標等の推移 (JCE-406): 営業・投資・財務キャッシュ・フロー and 期末の現金及び現金同等物, for the
 * years an entry already has and whose record cites the filing the dump read.
 *
 *   node scripts/pipeline/summary-cash-flows.mjs --dump <dir> [--write]
 *
 * The rows are XBRL facts of the filing's own table, so nothing is computed. A company whose registered amounts differ is
 * left out whole. A year whose 営業・投資 differ from the total of its registered cash-flow statement is left out alone:
 * a later filing restated it (組替), and the entry would hold two versions of one year.
 * A year is matched by its period end: exactly N years before the newest one. After a change of year end the older
 * columns do not line up, and only the newest year is taken.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readDump } from "./filing-tables.mjs";

const ROWS = /** @type {const} */ ({
  operatingCashFlow: /^(NetCashProvidedByUsedIn|CashFlowsFromUsedIn)OperatingActivities(IFRS|USGAAP)?SummaryOfBusinessResults$/,
  investingCashFlow: /^(NetCashProvidedByUsedIn|CashFlowsFromUsedIn)InvestingActivities(IFRS|USGAAP)?SummaryOfBusinessResults$/,
  financingCashFlow: /^(NetCashProvidedByUsedIn|CashFlowsFromUsedIn)FinancingActivities(IFRS|USGAAP)?SummaryOfBusinessResults$/,
  cashAndEquivalentsEnd: /^CashAndCashEquivalents(IFRS|USGAAP)?SummaryOfBusinessResults$/,
});
/** @typedef {keyof typeof ROWS} Row */
const STANDARD = /** @type {Record<string, string>} */ ({ IFRS: "ifrs", USGAAP: "usgaap" });
const TOTAL = /** @type {const} */ ({ operatingCashFlow: "operating-cash-flow", investingCashFlow: "investing-cash-flow" });

/** "2026-02-28" and 1 → "2025-02": month and year only, because February's last day moves. @param {string} end @param {number} n */
const yearsBefore = (end, n) => `${Number(end.slice(0, 4)) - n}${end.slice(4, 7)}`;

/**
 * @param {any} entry @param {{ docId: string, periodEnd: string, facts: [string, string, string][] }} filing
 * @returns {{ reason: string } | { restated: number, rows: { periodEnd: string, values: Partial<Record<Row, number>> }[] }}
 */
export function cashRows(entry, filing) {
  const records = [...entry.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const newest = records.at(-1);
  if (newest?.periodEnd !== filing.periodEnd) return { reason: "最新期が一致しない" };
  const cited = new Set(entry.sources.filter((/** @type {any} */ s) => s.docId === filing.docId || s.url.includes(filing.docId)).map((/** @type {any} */ s) => s.id));
  const alone = newest.revenueBasis !== undefined;
  const found = [];
  let restated = 0;
  years: for (let n = 0; n < 5; n++) {
    const record = records.at(-1 - n);
    if (!record || record.periodEnd.slice(0, 7) !== yearsBefore(newest.periodEnd, n)) break;
    if (!record.sourceIds.some((/** @type {string} */ id) => cited.has(id)) || (record.revenueBasis !== undefined) !== alone) continue;
    const when = n === 0 ? "CurrentYear" : `Prior${n}Year`;
    /** @type {Partial<Record<Row, number>>} */
    const values = {};
    for (const row of /** @type {Row[]} */ (Object.keys(ROWS))) {
      const context = `${when}${row === "cashAndEquivalentsEnd" ? "Instant" : "Duration"}`;
      const amounts = new Set();
      for (const [element, ctx, value] of filing.facts) {
        const m = ROWS[row].exec(element);
        if (!m) continue;
        // A company without consolidated statements is tagged either way; one with them never by its own figures.
        if (ctx !== context && !(alone && ctx === `${context}_NonConsolidatedMember`)) continue;
        // In the year of a change to IFRS the table prints both standards.
        if ((STANDARD[m.at(-1) ?? ""] ?? "jgaap") !== record.accountingStandard) continue;
        if (/^-?\d+$/.test(value)) amounts.add(Number(value));
      }
      if (amounts.size === 1) values[row] = [...amounts][0];
    }
    const statement = entry.financialStatements?.find((/** @type {any} */ s) => s.periodEnd === record.periodEnd);
    for (const row of /** @type {Row[]} */ (Object.keys(values))) {
      if (typeof record[row] === "number" && record[row] !== values[row]) return { reason: "登録済みの値と違う" };
      const total = row in TOTAL ? (statement?.cashFlowStatement ?? []).filter((/** @type {any} */ l) => l.role === TOTAL[/** @type {keyof typeof TOTAL} */ (row)]) : [];
      if (total.length === 1 && total[0].amount !== values[row]) { restated++; continue years; }
    }
    if (Object.keys(values).some((row) => record[row] === undefined)) found.push({ periodEnd: record.periodEnd, values });
  }
  return found.length > 0 ? { rows: found, restated } : { reason: "足せる値がない" };
}

const isMain = process.argv[1]?.endsWith("summary-cash-flows.mjs");
if (isMain) {
  const dump = process.argv[process.argv.indexOf("--dump") + 1];
  /** @type {Record<string, string[]>} */
  const reasons = {};
  let companies = 0, years = 0, newest = 0, restated = 0;
  for (const filing of readDump(dump)) {
    const path = join(process.cwd(), "src/data/companies", `${filing.id}.json`);
    const entry = JSON.parse(readFileSync(path, "utf8"));
    const read = cashRows(entry, filing);
    if ("reason" in read) { (reasons[read.reason] ??= []).push(filing.id); continue; }
    companies++;
    restated += read.restated;
    for (const { periodEnd, values } of read.rows) {
      years++;
      if (periodEnd === filing.periodEnd) newest++;
      const record = entry.financials.find((/** @type {any} */ r) => r.periodEnd === periodEnd);
      for (const [row, value] of Object.entries(values)) record[row] ??= value;
    }
    if (process.argv.includes("--write")) writeFileSync(path, `${JSON.stringify(entry, null, 2)}\n`);
  }
  console.log(JSON.stringify({ companies, years, newest, restated, leftOut: Object.fromEntries(Object.entries(reasons).map(([k, v]) => [k, [v.length, v.slice(0, 12)]])) }, null, 1));
}
