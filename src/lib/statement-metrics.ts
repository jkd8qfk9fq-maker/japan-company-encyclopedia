import type { AccountingStandard, Company, FinancialRecord, FinancialStatements, StatementRole } from "@/types/company";

/**
 * What the full statements add to the computed layer (JCE-347): returns, cash, safety, turnover and growth, each one
 * arithmetic on figures printed in the company's own filings. Analysis layer only — never stored, never in prose.
 *
 * The rule for every reading: it is left out unless each of its inputs is known to be printed. A statement row that is
 * missing here may be a row the filing does not have or one the extractor did not take, and the two cannot be told
 * apart for borrowings — the liabilities listed almost never add up to the printed totals (measured 2026-12-24: 2 of
 * 2,454 companies) — so ROIC, 有利子負債 and net cash are not computed: a missing loan would read as no loan.
 */

export type StatementReading = { value: number; fiscalYear: string; sourceIds: string[] };

type Basis = {
  record: FinancialRecord;
  statement: FinancialStatements;
  /** The statement one normal year earlier under the same standard; averages and day counts need it. */
  previous: FinancialStatements | null;
  standard: AccountingStandard;
};

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;

// Every company page reads its whole industry, so the sorted basis is kept per company object.
const basisCache = new WeakMap<Company, Basis | null>();

/** The newest year with its statement; null when the statements do not reach the newest printed year. */
function basisOf(company: Company): Basis | null {
  const known = basisCache.get(company);
  if (known !== undefined) return known;
  const records = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const statements = [...(company.financialStatements ?? [])].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const record = records.at(-1);
  const statement = statements.at(-1);
  let basis: Basis | null = null;
  if (record && statement && record.periodEnd === statement.periodEnd) {
    const before = statements.at(-2);
    const sameScope = before?.consolidated === statement.consolidated;
    const gap = before ? daysBetween(before.periodEnd, statement.periodEnd) : 0;
    const sameStandard = before && records.find((r) => r.periodEnd === before.periodEnd)?.accountingStandard === record.accountingStandard;
    basis = { record, statement, previous: before && sameStandard && sameScope && gap >= 340 && gap <= 400 ? before : null, standard: record.accountingStandard };
  }
  basisCache.set(company, basis);
  return basis;
}

const rowsOf = (s: FinancialStatements, role: StatementRole) => [...s.incomeStatement, ...s.balanceSheet, ...(s.cashFlowStatement ?? [])].filter((l) => l.role === role);

/** A role that must be printed once; two rows of it are two different things, and none is not zero. */
function one(s: FinancialStatements, role: StatementRole): number | null {
  const rows = rowsOf(s, role);
  return rows.length === 1 ? rows[0]!.amount : null;
}

/**
 * 自己資本. IFRS prints it as its own row (親会社の所有者に帰属する持分). J-GAAP prints 純資産, which also holds the
 * minority's share and 新株予約権: they are taken off, and only when 株主資本 + その他の包括利益累計額 + those two add up
 * to 純資産 — otherwise a part was not read, and what is left would not be 自己資本.
 */
function ownEquity(s: FinancialStatements, standard: AccountingStandard): number | null {
  const net = rowsOf(s, "total-net-assets");
  if (net.length !== 1) return null;
  if (standard !== "jgaap") return /帰属する持分/.test(net[0]!.label) ? net[0]!.amount : null;
  // The balance sheet only: 非支配株主に帰属する純利益 carries the same role in the income statement.
  const parts = (role: StatementRole) => s.balanceSheet.filter((l) => l.role === role).reduce((acc, l) => acc + l.amount, 0);
  const shareholders = one(s, "total-shareholders-equity");
  if (shareholders === null) return null;
  const own = shareholders + parts("accumulated-other-comprehensive-income");
  const rest = parts("non-controlling-interests") + parts("share-acquisition-rights");
  return Math.abs(own + rest - net[0]!.amount) <= 4_000_000 ? own : null;
}

const over = (num: number | null, den: number | null) => (num !== null && den !== null && den > 0 ? num / den : null);

/** 売上原価 below this share of 売上高 is not the flow that inventories and payables turn over. */
const MIN_COST_SHARE = 0.1;

/** Average of the two year-ends, when both are known and positive. */
function averaged(b: Basis, read: (s: FinancialStatements) => number | null): number | null {
  const now = read(b.statement);
  const then = b.previous ? read(b.previous) : null;
  return now !== null && then !== null && now > 0 && then > 0 ? (now + then) / 2 : null;
}

/** 営業CF + 投資CF; the signs are the filing's own. */
function freeCashFlow(b: Basis): number | null {
  if (isFinancial(b)) return null;
  const operating = one(b.statement, "operating-cash-flow");
  const investing = one(b.statement, "investing-cash-flow");
  return operating !== null && investing !== null ? operating + investing : null;
}

/**
 * A balance held as several printed rows (受取手形 / 売掛金 / 電子記録債権). Null when none is printed, and when one row
 * already contains another: both added would count it twice.
 */
function heldTotal(s: FinancialStatements, role: StatementRole, skip?: RegExp): number | null {
  const rows = rowsOf(s, role).filter((l) => !skip?.test(l.label));
  if (rows.length === 0) return null;
  const plain = rows.map((l) => l.label.replace(/[、,].*資産$|、流動負債$/, ""));
  if (plain.some((a, i) => plain.some((b, k) => i !== k && a.includes(b)))) return null;
  return rows.reduce((acc, l) => acc + l.amount, 0);
}

/**
 * Days a balance stands for, on the year-end balance. J-GAAP only: the IFRS row is 「営業債権及びその他の債権」, which holds
 * more than trade receivables. A year that is not twelve months long has no `previous`, and no day count.
 * Against 売上原価 the count needs a cost that carries the business: a company selling services on commission prints a
 * cost of a few percent of revenue beside ordinary payables, and the division then says tens of thousands of days.
 */
function daysHeld(b: Basis, role: "accounts-receivable" | "inventories" | "accounts-payable"): number | null {
  if (b.standard !== "jgaap" || !b.previous) return null;
  if (isFinancial(b)) return null;
  const flow = one(b.statement, role === "accounts-receivable" ? "revenue" : "cost-of-sales");
  if (role !== "accounts-receivable") {
    const share = over(flow, one(b.statement, "revenue"));
    if (share === null || share < MIN_COST_SHARE) return null;
  }
  const held = heldTotal(b.statement, role, role === "accounts-receivable" ? /^契約資産$/ : undefined);
  const turn = over(held, flow);
  return turn === null ? null : turn * 365;
}

function cashConversionCycle(b: Basis): number | null {
  const [receivable, inventory, payable] = (["accounts-receivable", "inventories", "accounts-payable"] as const).map((role) => daysHeld(b, role));
  return receivable != null && inventory != null && payable != null ? receivable + inventory - payable : null;
}

/** 支払利息 as its own row of 営業外費用. IFRS prints 金融費用, which holds more than interest. */
function interestPaid(s: FinancialStatements): number | null {
  const rows = rowsOf(s, "non-operating-expense-item").filter((l) => /^支払利息$/.test(l.label));
  return rows.length === 1 ? rows[0]!.amount : null;
}

/** Yearly growth over exactly `years` years between two printed revenues of the same standard, scope and row name. */
export function revenueCagr(company: Company, years: number): StatementReading | null {
  const records = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const latest = records.at(-1);
  if (!latest || latest.revenue === null || latest.revenue <= 0) return null;
  const start = records.find((r) => Math.abs(daysBetween(r.periodEnd, latest.periodEnd) - years * 365.25) <= 5);
  if (!start || start.revenue === null || start.revenue <= 0) return null;
  // Everything between has to be the same measure too: a change of standard in the middle breaks the line.
  const span = records.filter((r) => r.periodEnd >= start.periodEnd);
  if (span.some((r) => r.accountingStandard !== latest.accountingStandard || r.revenueBasis !== latest.revenueBasis || r.revenueLabel !== latest.revenueLabel)) return null;
  return {
    value: (latest.revenue / start.revenue) ** (1 / years) - 1,
    fiscalYear: latest.fiscalYear,
    sourceIds: [...new Set([...start.sourceIds, ...latest.sourceIds])],
  };
}

export type StatementMetricGroup = "returns" | "cash" | "safety" | "turnover" | "growth";

export type StatementMetric = {
  key: string;
  group: StatementMetricGroup;
  title: string;
  formula: string;
  unit: "percent" | "percent-change" | "times" | "yen-per-person" | "yen" | "days";
  read: (company: Company) => StatementReading | null;
  /** Read only beside companies of the same accounting standard: goodwill and the profit lines differ. */
  sameStandard: boolean;
  /** An amount follows the company's size; its place among others would say nothing else. */
  positioned: boolean;
};

const fromStatement = (read: (b: Basis) => number | null, both = false) => (company: Company): StatementReading | null => {
  const b = basisOf(company);
  const value = b ? read(b) : null;
  if (!b || value === null || !Number.isFinite(value)) return null;
  return { value, fiscalYear: b.record.fiscalYear, sourceIds: [...new Set([...(both && b.previous ? b.previous.sourceIds : []), ...b.statement.sourceIds])] };
};

/** 単体の会社 has no 親会社株主: its 当期純利益 is the whole of it. */
const income = (b: Basis) => one(b.statement, b.statement.consolidated === false ? "net-income" : "net-income-attributable-to-parent");
/** 銀行・保険の経常収益 is not 売上高, and their cash flows carry the deposits and policies themselves (JCE-364). */
const isFinancial = (b: Basis) => rowsOf(b.statement, "revenue").some((l) => /経常収益/.test(l.label));
const revenue = (b: Basis) => (isFinancial(b) ? null : one(b.statement, "revenue"));
const operating = (b: Basis) => one(b.statement, "operating-income");

export const STATEMENT_METRICS: StatementMetric[] = [
  { key: "roe", group: "returns", title: "自己資本利益率（ROE）", formula: "純利益（連結の会社は親会社株主に帰属する純利益） ÷ 自己資本の期首・期末平均", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(income(b), averaged(b, (s) => ownEquity(s, b.standard))), true) },
  { key: "roa", group: "returns", title: "総資産利益率（ROA）", formula: "純利益（連結の会社は親会社株主に帰属する純利益） ÷ 総資産の期首・期末平均", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(income(b), averaged(b, (s) => one(s, "total-assets"))), true) },
  { key: "operating-margin", group: "returns", title: "営業利益率", formula: "営業利益 ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(operating(b), revenue(b))) },
  { key: "operating-income-per-employee", group: "returns", title: "従業員1人あたり営業利益", formula: "営業利益 ÷ 従業員数（連結）", unit: "yen-per-person", sameStandard: true, positioned: true, read: fromStatement((b) => over(operating(b), b.record.employees)) },
  { key: "fcf", group: "cash", title: "フリー・キャッシュ・フロー", formula: "営業活動によるキャッシュ・フロー ＋ 投資活動によるキャッシュ・フロー", unit: "yen", sameStandard: false, positioned: false, read: fromStatement(freeCashFlow) },
  { key: "fcf-margin", group: "cash", title: "フリー・キャッシュ・フロー比率", formula: "（営業活動によるキャッシュ・フロー ＋ 投資活動によるキャッシュ・フロー） ÷ 売上高", unit: "percent", sameStandard: false, positioned: true, read: fromStatement((b) => over(freeCashFlow(b), revenue(b))) },
  { key: "cash-to-net-income", group: "cash", title: "営業キャッシュ・フロー ÷ 純利益", formula: "営業活動によるキャッシュ・フロー ÷ 純利益（連結の会社は親会社株主に帰属する純利益。プラスの年だけ）", unit: "times", sameStandard: false, positioned: true, read: fromStatement((b) => (isFinancial(b) ? null : over(one(b.statement, "operating-cash-flow"), income(b)))) },
  { key: "capex-to-revenue", group: "cash", title: "売上高に対する設備投資", formula: "固定資産の取得による支出（キャッシュ・フロー計算書） ÷ 売上高", unit: "percent", sameStandard: false, positioned: true, read: fromStatement((b) => { const paid = one(b.statement, "capital-expenditure"); return paid !== null && paid <= 0 ? over(-paid, revenue(b)) : null; }) },
  { key: "rd-to-revenue", group: "cash", title: "売上高に対する研究開発費", formula: "研究開発費 ÷ 売上高", unit: "percent", sameStandard: false, positioned: true, read: (company) => { const rd = company.researchAndDevelopment; const reading = fromStatement((b) => (rd && rd.periodEnd === b.record.periodEnd ? over(rd.amount, revenue(b)) : null))(company); return reading && rd ? { ...reading, sourceIds: [...new Set([...rd.sourceIds, ...reading.sourceIds])] } : null; } },
  { key: "current-ratio", group: "safety", title: "流動比率", formula: "流動資産 ÷ 流動負債", unit: "percent", sameStandard: false, positioned: true, read: fromStatement((b) => over(one(b.statement, "total-current-assets"), one(b.statement, "total-current-liabilities"))) },
  { key: "liabilities-to-equity", group: "safety", title: "負債 ÷ 自己資本", formula: "負債合計 ÷ 自己資本（期末）", unit: "times", sameStandard: false, positioned: true, read: fromStatement((b) => over(one(b.statement, "total-liabilities"), ownEquity(b.statement, b.standard))) },
  { key: "interest-cover", group: "safety", title: "営業利益 ÷ 支払利息", formula: "営業利益 ÷ 支払利息（営業利益がプラスの年だけ）", unit: "times", sameStandard: true, positioned: true, read: fromStatement((b) => { const profit = operating(b); return profit !== null && profit > 0 ? over(profit, interestPaid(b.statement)) : null; }) },
  { key: "receivable-days", group: "turnover", title: "売上債権の回転日数", formula: "売上債権（期末） ÷ 売上高 × 365", unit: "days", sameStandard: true, positioned: true, read: fromStatement((b) => daysHeld(b, "accounts-receivable")) },
  { key: "inventory-days", group: "turnover", title: "棚卸資産の回転日数", formula: "棚卸資産（期末） ÷ 売上原価 × 365", unit: "days", sameStandard: true, positioned: true, read: fromStatement((b) => daysHeld(b, "inventories")) },
  { key: "payable-days", group: "turnover", title: "仕入債務の回転日数", formula: "仕入債務（期末） ÷ 売上原価 × 365", unit: "days", sameStandard: true, positioned: true, read: fromStatement((b) => daysHeld(b, "accounts-payable")) },
  { key: "cash-conversion-cycle", group: "turnover", title: "現金化までの日数（CCC）", formula: "売上債権の回転日数 ＋ 棚卸資産の回転日数 − 仕入債務の回転日数", unit: "days", sameStandard: true, positioned: true, read: fromStatement(cashConversionCycle) },
  ...([3, 5, 10] as const).map((years): StatementMetric => ({ key: `revenue-cagr-${years}y`, group: "growth", title: `売上高の年平均成長率（${years}年）`, formula: `（最新期の売上高 ÷ ${years}年前の売上高）の${years}乗根 − 1`, unit: "percent-change", sameStandard: false, positioned: true, read: (company) => revenueCagr(company, years) })),
];
