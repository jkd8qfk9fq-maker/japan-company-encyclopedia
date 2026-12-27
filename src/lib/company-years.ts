import type { IndustryId } from "@/types/company";
import { correlate, isDifference, regress, shiftMonths, yearAverage, type Correlation, type Line, type Pair, type Series } from "@/lib/series-math";

/**
 * A company's printed years beside an economic indicator (JCE-442). Browser-safe; the rows are
 * built by company-year-rows.ts.
 */
export type CompanyYear = {
  /** Closing month, YYYY-MM. */
  end: string;
  revenue: number | null;
  profit: number | null;
  netIncome: number | null;
  /** True when this year and the one before are one measure, twelve months apart. */
  same?: true;
};
export type CompanyYears = { id: string; name: string; industry: IndustryId | null; revenueLabel: string; profitLabel: string | null; /** False where the top line is not 売上高 (banks, insurers): a share of it is not a margin. */ margins: boolean; years: CompanyYear[] };

export const COMPANY_YEAR_SHARDS = 32;
export const companyYearShardOf = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % COMPANY_YEAR_SHARDS;
};

export const MEASURES = ["revenue", "profit-margin", "net-margin"] as const;
export type Measure = (typeof MEASURES)[number];
export const LAGS = [0, 3, 6, 12] as const;

export type YearPair = { end: string; indicator: number; company: number };
/** Ten changes at the least: below that the page shows the table and no coefficient. */
export const MIN_YEAR_PAIRS = 10;

const ratio = (part: number | null, whole: number | null) => (part !== null && whole !== null && whole > 0 ? (part / whole) * 100 : null);

/**
 * One pair a year: the change in the indicator's twelve-month average, over the company's own fiscal year (or the twelve
 * months ending `lag` months before it closed), beside the company's change. A year with a hole on either side is left out.
 */
export function yearPairs(company: Pick<CompanyYears, "years" | "margins">, s: Series, measure: Measure, lag: number): YearPair[] {
  if (measure !== "revenue" && !company.margins) return [];
  return company.years.flatMap((y, i) => {
    const before = company.years[i - 1];
    if (!before || !y.same) return [];
    const value = (r: CompanyYear) => (measure === "revenue" ? r.revenue : ratio(measure === "profit-margin" ? r.profit : r.netIncome, r.revenue));
    const [now, then] = [value(y), value(before)];
    if (now === null || then === null || (measure === "revenue" && then <= 0)) return [];
    const month = (end: string) => shiftMonths(`${end}-01`, -lag).slice(0, 7);
    // A quarterly series has a full year only behind a quarter's last month; its points carry the quarter's first.
    const average = (end: string) => (s.frequency === "quarterly" && Number(end.slice(5)) % 3 !== 0 ? null : yearAverage(s, end));
    const [a, b] = [average(month(y.end)), average(shiftMonths(`${month(y.end)}-01`, -12).slice(0, 7))];
    if (a === null || b === null) return [];
    return [{ end: y.end, indicator: isDifference(s) ? a - b : (a / b - 1) * 100, company: measure === "revenue" ? (now / then - 1) * 100 : now - then }];
  });
}

export function readPairs(rows: YearPair[]): { correlation: Correlation; line: Line } | null {
  const pairs: Pair[] = rows.map((r) => ({ date: `${r.end}-01`, a: r.indicator, b: r.company }));
  const [correlation, line] = [correlate(pairs, MIN_YEAR_PAIRS), regress(pairs)];
  return correlation && line ? { correlation, line } : null;
}
