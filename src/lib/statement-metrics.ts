import type { AccountingStandard, Company, FinancialRecord, FinancialStatements, StatementRole } from "@/types/company";

/**
 * What the full statements add to the computed layer (JCE-347): returns, cash, safety, turnover and growth, each one
 * arithmetic on figures printed in the company's own filings. Analysis layer only — never stored, never in prose.
 *
 * The rule for every reading: it is left out unless each of its inputs is known to be printed. A statement row that is
 * missing here may be a row the filing does not have or one the extractor did not take, and the two cannot be told
 * apart for borrowings — the liabilities listed almost never add up to the printed totals (measured 2026-12-24: 2 of
 * 2,454 companies) — so 有利子負債 comes only from the filing's own schedules of borrowings and bonds, read whole
 * (interestBearingDebt, JCE-407), and a company without both has no net debt and no ROIC.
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

export const rowsOf = (s: FinancialStatements, role: StatementRole) => [...s.incomeStatement, ...s.balanceSheet, ...(s.cashFlowStatement ?? [])].filter((l) => l.role === role);

/** A role that must be printed once; two rows of it are two different things, and none is not zero. */
export function one(s: FinancialStatements, role: StatementRole): number | null {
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

/** The words of a balance that carries the trade itself; bills or contract assets alone are only a part of it. */
const TRADE = {
  "accounts-receivable": /売掛金|未収入金|営業債権|売上債権|売掛債権|未収収益|未収運賃|営業未収/,
  "accounts-payable": /買掛金|未払金|営業債務|仕入債務|支払債務|営業未払/,
} as const;

/**
 * A balance held as several printed rows (受取手形 / 売掛金 / 電子記録債権). Some statements here hold the balance sheet's
 * one row and the note's breakdown of it side by side (measured 2026-12-25: about 870 companies), so a row that equals
 * the sum of the others is the whole; two rows whose names contain each other without that sum are not added up.
 * Null when none is printed, and for trade balances when the row that carries the trade is not among them (JCE-393):
 * ANA's 受取手形 alone, without 営業未収入金, once read as 0.0 days.
 */
function heldTotal(s: FinancialStatements, role: "accounts-receivable" | "inventories" | "accounts-payable", skip?: RegExp): number | null {
  const all = rowsOf(s, role);
  if (role !== "inventories" && !all.some((l) => TRADE[role].test(l.label))) return null;
  const sum = (rows: typeof all) => rows.reduce((acc, l) => acc + l.amount, 0);
  if (all.length > 1) {
    const whole = all.find((l) => l.amount > 0 && Math.abs(sum(all) - 2 * l.amount) <= 1_000_000 * all.length && (all.length > 2 || /及び|、|・/.test(l.label)));
    if (whole) return whole.amount;
  }
  const rows = all.filter((l) => !skip?.test(l.label));
  if (rows.length === 0) return null;
  const plain = rows.map((l) => l.label.replace(/[、,].*資産$|、流動負債$/, ""));
  if (plain.some((a, i) => plain.some((b, k) => i !== k && a.includes(b)))) return null;
  return sum(rows);
}

/** 流動資産 not accounted for by the rows held here: what the extractor did not take could be part of any balance. */
function unreadCurrentAssets(s: FinancialStatements): number | null {
  const total = one(s, "total-current-assets");
  if (total === null) return null;
  const plain = (role: StatementRole) => rowsOf(s, role).reduce((acc, l) => acc + l.amount, 0);
  const held = (role: "accounts-receivable" | "inventories") => heldTotal(s, role) ?? plain(role);
  return total - plain("cash-and-deposits") - held("accounts-receivable") - held("inventories") - plain("other-current-assets");
}

/** The balance, only when the unread rest of 流動資産 is smaller than it: past that, a main row may be among the unread. */
function readBalance(s: FinancialStatements, role: "accounts-receivable" | "inventories"): number | null {
  const held = heldTotal(s, role, role === "accounts-receivable" ? /^契約資産$/ : undefined);
  const unread = unreadCurrentAssets(s);
  return held !== null && unread !== null && unread <= held ? held : null;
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
  const held = role === "accounts-payable" ? heldTotal(b.statement, role) : readBalance(b.statement, role);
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
  unit: "percent" | "percent-change" | "points" | "times" | "yen-per-person" | "yen" | "days";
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
export const NOT_SALES = /経常収益|保険料|保険収益|収益合計|純収益/;
const isFinancial = (b: Basis) => NOT_SALES.test(b.record.revenueLabel) || rowsOf(b.statement, "revenue").some((l) => NOT_SALES.test(l.label));
const revenue = (b: Basis) => (isFinancial(b) ? null : one(b.statement, "revenue"));
/** Where the top line is 営業収益, 売上総利益 belongs to the 売上高 inside it: over the wider line it is no 売上総利益率 (JCE-428). */
const grossOfRevenue = (b: Basis): number | null => {
  const [top, cost, gross] = [one(b.statement, "revenue"), one(b.statement, "cost-of-sales"), one(b.statement, "gross-profit")];
  return top !== null && cost !== null && gross !== null && Math.abs(top - cost - gross) > Math.max(3_000_000, top * 0.002) ? null : gross;
};
const operating = (b: Basis) => one(b.statement, "operating-income");

const capitalEmployed = (s: FinancialStatements): number | null => {
  const [assets, current] = [one(s, "total-assets"), one(s, "total-current-liabilities")];
  return assets !== null && current !== null ? assets - current : null;
};

/** 利息制限法 allows no loan above 20%: a higher figure means loans that came and went inside the year, not a rate. */
const HIGHEST_RATE = 0.2;

type Edge = "opening" | "closing";
/** 借入金等 + 社債 at one end of the newest year, from the two schedules; null when they were not both read for that year. */
export function interestBearingDebt(company: Company, periodEnd: string, edge: Edge): number | null {
  const d = company.interestBearingDebt;
  return d?.periodEnd === periodEnd ? d.borrowings[edge] + d.bonds[edge] : null;
}

/** A metric that also reads the schedules of debt; the filing they are in is one more source. */
const withDebt = (read: (b: Basis, debt: (edge: Edge) => number) => number | null, both = false) => (company: Company): StatementReading | null => {
  const d = company.interestBearingDebt;
  // For a lender or a lessor debt is what it trades in, whatever it calls its revenue.
  const lends = company.industries.some((i) => i.primary && i.industryId === "finance");
  const reading = fromStatement((b) => (lends || isFinancial(b) || d?.periodEnd !== b.record.periodEnd ? null : read(b, (edge) => d.borrowings[edge] + d.bonds[edge])), both)(company);
  return reading && d ? { ...reading, sourceIds: [...new Set([...reading.sourceIds, ...d.sourceIds])] } : reading;
};

const netAssets = (s: FinancialStatements) => one(s, "total-net-assets");

/**
 * 税引前利益, where the printed 法人税等 is the tax on it. A filer whose 税引前 also counts a discontinued operation prints the tax
 * of the continuing one alone (DMG森精機, JCE-451): the two make no rate.
 */
export function taxedProfit(s: FinancialStatements): number | null {
  const [before, tax, continuing] = [one(s, "income-before-income-taxes"), one(s, "income-taxes"), one(s, "continuing-profit")];
  return before !== null && tax !== null && continuing !== null && Math.abs(before - tax - continuing) > 2_000_000 ? null : before;
}

/** The tax rate the company itself bore. A rate outside 0–50% is a one-off (繰越欠損金, 減損), and says nothing. */
export function ordinaryTaxRate(s: FinancialStatements): number | null {
  const rate = over(one(s, "income-taxes"), taxedProfit(s));
  return rate !== null && rate >= 0 && rate <= 0.5 ? rate : null;
}

/** 営業利益 less that tax. */
function operatingAfterTax(b: Basis): number | null {
  const [profit, rate] = [operating(b), ordinaryTaxRate(b.statement)];
  return profit !== null && rate !== null ? profit * (1 - rate) : null;
}

/** 支払利息 over the average of the debt it was paid on. */
function interestRate(b: Basis, debt: (edge: Edge) => number): number | null {
  const rate = over(interestPaid(b.statement), (debt("opening") + debt("closing")) / 2);
  return rate !== null && rate <= HIGHEST_RATE ? rate : null;
}

function netDebt(b: Basis, debt: (edge: Edge) => number): number | null {
  const cash = one(b.statement, "cash-and-deposits");
  return cash === null ? null : debt("closing") - cash;
}

/** 純資産 + 有利子負債, the average of the start and the end of the year. */
function investedCapital(b: Basis, debt: (edge: Edge) => number): number | null {
  const [now, then] = [netAssets(b.statement), b.previous && netAssets(b.previous)];
  if (now === null || then === null) return null;
  const [closing, opening] = [now + debt("closing"), then + debt("opening")];
  return closing > 0 && opening > 0 ? (closing + opening) / 2 : null;
}

const ebitda = (b: Basis): number | null => {
  const [profit, depreciation] = [operating(b), one(b.statement, "depreciation")];
  return profit !== null && depreciation !== null ? profit + depreciation : null;
};

/** One printed row of this role under exactly this name; two rows of a name are two things. */
function named(s: FinancialStatements, role: StatementRole, name: RegExp): number | null {
  const rows = rowsOf(s, role).filter((l) => name.test(l.label));
  return rows.length === 1 ? rows[0]!.amount : null;
}
const beforeTax = (b: Basis) => one(b.statement, "income-before-income-taxes");

/** 売上債権 + 棚卸資産 − 仕入債務. J-GAAP only, like the day counts: the IFRS rows hold more than the trade itself. */
function workingCapital(b: Basis): number | null {
  if (b.standard !== "jgaap" || isFinancial(b)) return null;
  const [receivable, inventory, payable] = [readBalance(b.statement, "accounts-receivable"), readBalance(b.statement, "inventories"), heldTotal(b.statement, "accounts-payable")];
  return receivable !== null && inventory !== null && payable !== null ? receivable + inventory - payable : null;
}

/**
 * The newest `count` years of the printed five-year tables, one normal year apart and on one basis (standard, scope, name
 * of the top line); null when even one is not. What is said about ten years must rest on ten comparable years (JCE-441).
 */
function comparableYears(company: Company, count: number): FinancialRecord[] | null {
  const records = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-count);
  if (records.length < count) return null;
  const same = records.every((r, i) => {
    const before = records[i - 1];
    if (!before) return true;
    const days = daysBetween(before.periodEnd, r.periodEnd);
    return days >= 340 && days <= 400 && r.accountingStandard === before.accountingStandard && r.revenueLabel === before.revenueLabel && r.revenueBasis === before.revenueBasis && r.consolidated === before.consolidated;
  });
  return same ? records : null;
}

const YEARS_LONG = 10;
/** A reading over a run of comparable years; financial companies' top line is not 売上高 and their cash flows are not free. */
const overYears = (count: number, read: (records: FinancialRecord[]) => number | null) => (company: Company): StatementReading | null => {
  const records = comparableYears(company, count);
  if (!records || NOT_SALES.test(records.at(-1)!.revenueLabel)) return null;
  const value = read(records);
  return value === null || !Number.isFinite(value) ? null : { value, fiscalYear: records.at(-1)!.fiscalYear, sourceIds: [...new Set(records.flatMap((r) => r.sourceIds))] };
};
const all = <T,>(values: (T | null | undefined)[]): T[] | null => (values.every((v) => v !== null && v !== undefined) ? (values as T[]) : null);
const netMargins = (records: FinancialRecord[]) => all(records.map((r) => (r.revenue !== null && r.revenue > 0 && r.netIncome !== null ? r.netIncome / r.revenue : null)));
const freeCash = (records: FinancialRecord[]) => all(records.map((r) => (r.operatingCashFlow != null && r.investingCashFlow != null ? r.operatingCashFlow + r.investingCashFlow : null)));
const mean = (v: number[]) => v.reduce((a, x) => a + x, 0) / v.length;

export const STATEMENT_METRICS: StatementMetric[] = [
  { key: "roe", group: "returns", title: "自己資本利益率（ROE）", formula: "純利益（連結の会社は親会社株主に帰属する純利益） ÷ 自己資本の期首・期末平均", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(income(b), averaged(b, (s) => ownEquity(s, b.standard))), true) },
  { key: "roa", group: "returns", title: "総資産利益率（ROA）", formula: "純利益（連結の会社は親会社株主に帰属する純利益） ÷ 総資産の期首・期末平均", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(income(b), averaged(b, (s) => one(s, "total-assets"))), true) },
  { key: "operating-margin", group: "returns", title: "営業利益率", formula: "営業利益 ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(operating(b), revenue(b))) },
  { key: "gross-margin", group: "returns", title: "売上総利益率", formula: "売上総利益 ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(grossOfRevenue(b), revenue(b))) },
  { key: "sga-ratio", group: "returns", title: "販管費率", formula: "販売費及び一般管理費 ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(one(b.statement, "selling-general-and-administrative-expenses"), revenue(b))) },
  { key: "cost-ratio", group: "returns", title: "売上原価率", formula: "売上原価 ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => (grossOfRevenue(b) === null ? null : over(one(b.statement, "cost-of-sales"), revenue(b)))) },
  { key: "advertising-ratio", group: "returns", title: "広告宣伝費率", formula: "広告宣伝費（販管費の内訳に印字がある会社だけ） ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(named(b.statement, "sga-item", /^広告宣伝費$/), revenue(b))) },
  { key: "ebitda", group: "returns", title: "EBITDA", formula: "営業利益 ＋ 減価償却費（キャッシュ・フロー計算書）", unit: "yen", sameStandard: true, positioned: false, read: fromStatement((b) => (isFinancial(b) ? null : ebitda(b))) },
  { key: "ebitda-margin", group: "returns", title: "EBITDAマージン", formula: "（営業利益 ＋ 減価償却費） ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(ebitda(b), revenue(b))) },
  { key: "tax-rate", group: "returns", title: "税負担率", formula: "法人税等 ÷ 税引前利益（税引前利益がプラスで、0〜100%のときだけ）", unit: "percent", sameStandard: false, positioned: true, read: fromStatement((b) => { const rate = over(one(b.statement, "income-taxes"), taxedProfit(b.statement)); return rate !== null && rate >= 0 && rate <= 1 ? rate : null; }) },
  { key: "impairment-to-revenue", group: "returns", title: "売上高に対する減損損失", formula: "減損損失（特別損失に印字がある年だけ） ÷ 売上高", unit: "percent", sameStandard: true, positioned: false, read: fromStatement((b) => over(named(b.statement, "extraordinary-loss-item", /^減損損失$/), revenue(b))) },
  { key: "asset-sale-gain-share", group: "returns", title: "税引前利益に対する資産の売却益", formula: "（固定資産売却益 ＋ 投資有価証券売却益） ÷ 税引前利益（特別利益に印字があり、税引前利益がプラスの年だけ）", unit: "percent", sameStandard: true, positioned: false, read: fromStatement((b) => { const parts = [/^固定資産売却益$/, /^投資有価証券売却益$/].flatMap((name) => named(b.statement, "extraordinary-income-item", name) ?? []); return parts.length > 0 ? over(parts.reduce((x, y) => x + y, 0), beforeTax(b)) : null; }) },
  { key: "exchange-gain-share", group: "returns", title: "税引前利益に対する為替差益", formula: "為替差益（営業外収益に印字がある年だけ） ÷ 税引前利益（プラスの年だけ）", unit: "percent", sameStandard: true, positioned: false, read: fromStatement((b) => over(named(b.statement, "non-operating-income-item", /^為替差益$/), beforeTax(b))) },
  { key: "asset-turnover", group: "returns", title: "総資産回転率", formula: "売上高 ÷ 総資産の期首・期末平均", unit: "times", sameStandard: true, positioned: true, read: fromStatement((b) => over(revenue(b), averaged(b, (s) => one(s, "total-assets"))), true) },
  { key: "equity-multiplier", group: "returns", title: "財務レバレッジ（総資産 ÷ 自己資本）", formula: "総資産の期首・期末平均 ÷ 自己資本の期首・期末平均", unit: "times", sameStandard: true, positioned: true, read: fromStatement((b) => over(averaged(b, (s) => one(s, "total-assets")), averaged(b, (s) => ownEquity(s, b.standard))), true) },
  { key: "roce", group: "returns", title: "使用資本利益率（ROCE）", formula: "営業利益 ÷（総資産 − 流動負債）の期首・期末平均", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => (isFinancial(b) ? null : over(operating(b), averaged(b, capitalEmployed))), true) },
  { key: "roic", group: "returns", title: "投下資本利益率（ROIC）", formula: "営業利益 ×（1 − 法人税等 ÷ 税引前利益） ÷（純資産 ＋ 有利子負債）の期首・期末平均", unit: "percent", sameStandard: true, positioned: true, read: withDebt((b, debt) => over(operatingAfterTax(b), investedCapital(b, debt)), true) },
  { key: "invested-capital-turnover", group: "returns", title: "投下資本回転率", formula: "売上高 ÷（純資産 ＋ 有利子負債）の期首・期末平均", unit: "times", sameStandard: true, positioned: true, read: withDebt((b, debt) => over(revenue(b), investedCapital(b, debt)), true) },
  { key: "operating-income-per-employee", group: "returns", title: "従業員1人あたり営業利益", formula: "営業利益 ÷ 従業員数（連結）", unit: "yen-per-person", sameStandard: true, positioned: true, read: fromStatement((b) => over(operating(b), b.record.employees)) },
  { key: "fcf", group: "cash", title: "フリー・キャッシュ・フロー", formula: "営業活動によるキャッシュ・フロー ＋ 投資活動によるキャッシュ・フロー", unit: "yen", sameStandard: false, positioned: false, read: fromStatement(freeCashFlow) },
  { key: "fcf-margin", group: "cash", title: "フリー・キャッシュ・フロー比率", formula: "（営業活動によるキャッシュ・フロー ＋ 投資活動によるキャッシュ・フロー） ÷ 売上高", unit: "percent", sameStandard: false, positioned: true, read: fromStatement((b) => over(freeCashFlow(b), revenue(b))) },
  { key: "cash-to-net-income", group: "cash", title: "営業キャッシュ・フロー ÷ 純利益", formula: "営業活動によるキャッシュ・フロー ÷ 純利益（連結の会社は親会社株主に帰属する純利益。プラスの年だけ）", unit: "times", sameStandard: false, positioned: true, read: fromStatement((b) => (isFinancial(b) ? null : over(one(b.statement, "operating-cash-flow"), income(b)))) },
  { key: "capex-to-revenue", group: "cash", title: "売上高に対する設備投資", formula: "固定資産の取得による支出（キャッシュ・フロー計算書） ÷ 売上高", unit: "percent", sameStandard: false, positioned: true, read: fromStatement((b) => { const paid = one(b.statement, "capital-expenditure"); return paid !== null && paid <= 0 ? over(-paid, revenue(b)) : null; }) },
  { key: "capex-to-depreciation", group: "cash", title: "設備投資 ÷ 減価償却費", formula: "固定資産の取得による支出 ÷ 減価償却費（いずれもキャッシュ・フロー計算書）", unit: "times", sameStandard: false, positioned: true, read: fromStatement((b) => { const paid = one(b.statement, "capital-expenditure"); return paid !== null && paid < 0 ? over(-paid, one(b.statement, "depreciation")) : null; }) },
  { key: "rd-to-revenue", group: "cash", title: "売上高に対する研究開発費", formula: "研究開発費 ÷ 売上高", unit: "percent", sameStandard: false, positioned: true, read: (company) => { const rd = company.researchAndDevelopment; const reading = fromStatement((b) => (rd && rd.periodEnd === b.record.periodEnd ? over(rd.amount, revenue(b)) : null))(company); return reading && rd ? { ...reading, sourceIds: [...new Set([...rd.sourceIds, ...reading.sourceIds])] } : null; } },
  { key: "fcf-5y", group: "cash", title: "フリー・キャッシュ・フローの5年累計", formula: "直近5年の（営業活動によるキャッシュ・フロー ＋ 投資活動によるキャッシュ・フロー）の合計（同じ基準の5年がそろうときだけ）", unit: "yen", sameStandard: false, positioned: false, read: overYears(5, (r) => freeCash(r)?.reduce((x, y) => x + y, 0) ?? null) },
  { key: "current-ratio", group: "safety", title: "流動比率", formula: "流動資産 ÷ 流動負債", unit: "percent", sameStandard: false, positioned: true, read: fromStatement((b) => over(one(b.statement, "total-current-assets"), one(b.statement, "total-current-liabilities"))) },
  { key: "quick-ratio", group: "safety", title: "当座比率", formula: "（現金及び預金 ＋ 売上債権） ÷ 流動負債（日本基準の会社だけ）", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => { if (b.standard !== "jgaap" || isFinancial(b)) return null; const [cash, held] = [one(b.statement, "cash-and-deposits"), readBalance(b.statement, "accounts-receivable")]; return cash !== null && held !== null ? over(cash + held, one(b.statement, "total-current-liabilities")) : null; }) },
  { key: "interest-bearing-debt", group: "safety", title: "有利子負債", formula: "借入金等明細表の合計 ＋ 社債明細表の合計（期末。リース債務を含む）", unit: "yen", sameStandard: false, positioned: false, read: withDebt((_, debt) => debt("closing")) },
  { key: "net-debt", group: "safety", title: "純有利子負債（マイナスは現金及び預金のほうが多い）", formula: "有利子負債 − 現金及び預金（期末）", unit: "yen", sameStandard: false, positioned: false, read: withDebt(netDebt) },
  { key: "net-debt-to-equity", group: "safety", title: "ネットD/Eレシオ（マイナスは現金及び預金のほうが多い）", formula: "（有利子負債 − 現金及び預金） ÷ 自己資本（期末。自己資本がプラスのときだけ）", unit: "times", sameStandard: true, positioned: true, read: withDebt((b, debt) => over(netDebt(b, debt), ownEquity(b.statement, b.standard))) },
  { key: "debt-to-ebitda", group: "safety", title: "有利子負債 ÷ EBITDA", formula: "有利子負債（期末） ÷（営業利益 ＋ 減価償却費）", unit: "times", sameStandard: true, positioned: true, read: withDebt((b, debt) => over(debt("closing"), ebitda(b))) },
  { key: "borrowing-cost", group: "safety", title: "有利子負債に対する支払利息", formula: "支払利息 ÷ 有利子負債の期首・期末平均（20%以下のときだけ）", unit: "percent", sameStandard: true, positioned: true, read: withDebt(interestRate) },
  { key: "borrowing-cost-after-tax", group: "safety", title: "負債コスト（税引後）", formula: "支払利息 ÷ 有利子負債の期首・期末平均 ×（1 − 法人税等 ÷ 税引前利益）（利率が20%以下、税の割合が0〜50%のときだけ）", unit: "percent", sameStandard: true, positioned: true, read: withDebt((b, debt) => { const [rate, tax] = [interestRate(b, debt), ordinaryTaxRate(b.statement)]; return rate !== null && tax !== null ? rate * (1 - tax) : null; }) },
  { key: "liabilities-to-equity", group: "safety", title: "負債 ÷ 自己資本", formula: "負債合計 ÷ 自己資本（期末）", unit: "times", sameStandard: false, positioned: true, read: fromStatement((b) => over(one(b.statement, "total-liabilities"), ownEquity(b.statement, b.standard))) },
  { key: "goodwill-to-net-assets", group: "safety", title: "のれん ÷ 純資産", formula: "のれん ÷ 純資産（期末）", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(one(b.statement, "goodwill"), one(b.statement, "total-net-assets"))) },
  { key: "interest-cover", group: "safety", title: "営業利益 ÷ 支払利息", formula: "営業利益 ÷ 支払利息（営業利益がプラスの年だけ）", unit: "times", sameStandard: true, positioned: true, read: fromStatement((b) => { const profit = operating(b); return profit !== null && profit > 0 ? over(profit, interestPaid(b.statement)) : null; }) },
  { key: "receivable-days", group: "turnover", title: "売上債権の回転日数", formula: "売上債権（期末） ÷ 売上高 × 365", unit: "days", sameStandard: true, positioned: true, read: fromStatement((b) => daysHeld(b, "accounts-receivable")) },
  { key: "inventory-days", group: "turnover", title: "棚卸資産の回転日数", formula: "棚卸資産（期末） ÷ 売上原価 × 365", unit: "days", sameStandard: true, positioned: true, read: fromStatement((b) => daysHeld(b, "inventories")) },
  { key: "payable-days", group: "turnover", title: "仕入債務の回転日数", formula: "仕入債務（期末） ÷ 売上原価 × 365", unit: "days", sameStandard: true, positioned: true, read: fromStatement((b) => daysHeld(b, "accounts-payable")) },
  { key: "cash-conversion-cycle", group: "turnover", title: "現金化までの日数（CCC）", formula: "売上債権の回転日数 ＋ 棚卸資産の回転日数 − 仕入債務の回転日数", unit: "days", sameStandard: true, positioned: true, read: fromStatement(cashConversionCycle) },
  { key: "working-capital", group: "turnover", title: "運転資本", formula: "売上債権 ＋ 棚卸資産 − 仕入債務（期末。日本基準の会社だけ）", unit: "yen", sameStandard: true, positioned: false, read: fromStatement(workingCapital) },
  { key: "working-capital-to-revenue", group: "turnover", title: "売上高に対する運転資本", formula: "（売上債権 ＋ 棚卸資産 − 仕入債務） ÷ 売上高", unit: "percent", sameStandard: true, positioned: true, read: fromStatement((b) => over(workingCapital(b), revenue(b))) },
  ...([3, 5, 10] as const).map((years): StatementMetric => ({ key: `revenue-cagr-${years}y`, group: "growth", title: `売上高の年平均成長率（${years}年）`, formula: `（最新期の売上高 ÷ ${years}年前の売上高）の${years}乗根 − 1`, unit: "percent-change", sameStandard: false, positioned: true, read: (company) => revenueCagr(company, years) })),
  { key: "net-margin-spread-10y", group: "growth", title: "純利益率のばらつき（10年）", formula: "直近10年の純利益率（純利益 ÷ 売上高）の標準偏差（同じ基準の10年がそろうときだけ）", unit: "points", sameStandard: true, positioned: true, read: overYears(YEARS_LONG, (r) => { const v = netMargins(r); if (!v) return null; const m = mean(v); return Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / (v.length - 1)); }) },
  { key: "net-margin-vs-10y", group: "growth", title: "純利益率と、自社の10年平均との差", formula: "最新期の純利益率 − 直近10年の純利益率の平均（同じ基準の10年がそろうときだけ）", unit: "points", sameStandard: true, positioned: false, read: overYears(YEARS_LONG, (r) => { const v = netMargins(r); return v ? v.at(-1)! - mean(v) : null; }) },
  { key: "largest-fall-10y", group: "growth", title: "10年で最も大きかった減収", formula: "直近10年の売上高の前期比のうち、最も小さい値（減収の年がなければ、最も小さい増収。同じ基準の10年がそろうときだけ）", unit: "percent-change", sameStandard: false, positioned: true, read: overYears(YEARS_LONG, (r) => { const v = all(r.slice(1).map((x, i) => (x.revenue !== null && r[i]!.revenue !== null && r[i]!.revenue! > 0 ? x.revenue / r[i]!.revenue! - 1 : null))); return v ? Math.min(...v) : null; }) },
];

/** Latest ÷ previous − 1, from a positive base only: a change from a loss is not a rate. */
const changed = (now: number | null, then: number | null) => (now !== null && then !== null && then > 0 ? now / then - 1 : null);

export type StatementChanges = Record<"revenue" | "revenueAcceleration" | "operatingIncome" | "operatingMargin" | "operatingCashFlow" | "receivables" | "inventories" | "employees", number | null>;

/**
 * What moved between the newest year and the one before it (JCE-393). Only where the two are one measure: `previous` is
 * already the same standard and scope one normal year earlier, and revenue must also keep its printed name and range.
 */
export function statementChanges(company: Company): StatementChanges {
  const none: StatementChanges = { revenue: null, revenueAcceleration: null, operatingIncome: null, operatingMargin: null, operatingCashFlow: null, receivables: null, inventories: null, employees: null };
  const b = basisOf(company);
  if (!b?.previous) return none;
  const records = [...company.financials].sort((x, y) => x.periodEnd.localeCompare(y.periodEnd));
  const growthAt = (i: number): number | null => {
    const [now, then] = [records.at(i), records.at(i - 1)];
    if (!now || !then || now.accountingStandard !== then.accountingStandard || now.revenueLabel !== then.revenueLabel || now.revenueBasis !== then.revenueBasis) return null;
    const days = daysBetween(then.periodEnd, now.periodEnd);
    return days >= 340 && days <= 400 ? changed(now.revenue, then.revenue) : null;
  };
  const financial = isFinancial(b);
  const revenueNow = financial ? null : growthAt(-1);
  const revenueBefore = financial || records.length < 3 ? null : growthAt(-2);
  const before: Basis = { ...b, statement: b.previous, previous: null };
  const [margin, marginBefore] = [over(operating(b), revenue(b)), over(operating(before), revenue(before))];
  const [cash, cashBefore] = [one(b.statement, "operating-cash-flow"), one(b.previous, "operating-cash-flow")];
  // One line's change is the reader's question, so the two years must also hold the balance under the same row names.
  const names = (s: FinancialStatements, role: StatementRole) => rowsOf(s, role).map((l) => l.label).sort().join();
  const held = (role: "accounts-receivable" | "inventories") =>
    financial || names(b.statement, role) !== names(b.previous!, role) ? null : changed(readBalance(b.statement, role), readBalance(b.previous!, role));
  const staffBefore = records.find((r) => r.periodEnd === b.previous!.periodEnd)?.employees ?? null;
  return {
    revenue: revenueNow,
    revenueAcceleration: revenueNow !== null && revenueBefore !== null ? revenueNow - revenueBefore : null,
    operatingIncome: changed(operating(b), operating(before)),
    operatingMargin: margin !== null && marginBefore !== null ? margin - marginBefore : null,
    operatingCashFlow: financial || cash === null || cashBefore === null ? null : cash - cashBefore,
    receivables: held("accounts-receivable"),
    inventories: held("inventories"),
    employees: changed(b.record.employees, staffBefore),
  };
}

/** As far back as a run is counted: the screener prints this bound, and some companies hold seven or eight years (JCE-458). */
const RUN_YEARS = 6;

/** Years in a row, back from the newest statement, with a positive figure. A missing year ends the count: it is not a year met. */
export function statementRuns(company: Company): { operatingProfit: number | null; freeCashFlow: number | null } {
  const b = basisOf(company);
  if (!b || isFinancial(b)) return { operatingProfit: null, freeCashFlow: null };
  const statements = [...(company.financialStatements ?? [])].sort((x, y) => y.periodEnd.localeCompare(x.periodEnd)).slice(0, RUN_YEARS);
  const run = (read: (s: FinancialStatements) => number | null): number | null => {
    if (read(statements[0]!) === null) return null;
    let n = 0;
    for (const [i, s] of statements.entries()) {
      const value = read(s);
      if (value === null || value <= 0 || (i > 0 && daysBetween(s.periodEnd, statements[i - 1]!.periodEnd) > 400)) break;
      n++;
    }
    return n;
  };
  return { operatingProfit: run((s) => one(s, "operating-income")), freeCashFlow: run((s) => freeCashFlow({ ...b, statement: s })) };
}
