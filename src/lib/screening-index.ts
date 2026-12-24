import { companyMetrics } from "@/lib/company-metrics";
import { revenueGrowth5y } from "@/lib/industry-figures";
import type { ScreeningIndex, ScreeningRow } from "@/lib/screening";
import type { Company, FinancialRecord } from "@/types/company";

/** Top lines of banks, insurers, securities and card companies: income of another kind than a 売上高. */
const NOT_SALES = /経常収益|保険料|保険収益|収益合計|純収益/;

const MONTH = 30.44 * 86_400_000;

/**
 * How many years in a row, back from the latest, the top line rose. Two years are compared only on one basis — the
 * same accounting standard, printed label and scope note, twelve months apart — and the count stops where that ends,
 * so a change of standard is never read as growth. Null when even the latest year has nothing to be compared with.
 */
export function growthStreak(financials: FinancialRecord[]): number | null {
  const years = [...financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  let streak: number | null = null;
  for (let i = years.length - 1; i > 0; i--) {
    const [prev, cur] = [years[i - 1], years[i]];
    const months = (Date.parse(cur.periodEnd) - Date.parse(prev.periodEnd)) / MONTH;
    const comparable =
      cur.revenue !== null && prev.revenue !== null && Math.round(months) === 12 &&
      cur.accountingStandard === prev.accountingStandard && cur.revenueLabel === prev.revenueLabel && cur.revenueBasis === prev.revenueBasis;
    if (!comparable) break;
    streak ??= 0;
    if (cur.revenue! <= prev.revenue!) break;
    streak++;
  }
  return streak;
}

/** SERVER ONLY (build time): one row per released company, from figures the site already prints or computes. */
export function screeningRow(company: Company, prefecture: string | null): ScreeningRow {
  const latest = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1) ?? null;
  const metrics = companyMetrics(company);
  // The latest year's own statements only; an older year's are never mixed into the row.
  const statement = company.financialStatements?.find((s) => s.periodEnd === latest?.periodEnd);
  const growth = revenueGrowth5y(company);
  const primary = company.industries.find((r) => r.primary)?.industryId;
  const industries = [...new Set([...(primary ? [primary] : []), ...company.industries.map((r) => r.industryId)])];
  return {
    id: company.id,
    name: company.name,
    industries,
    prefecture,
    fiscalYear: latest?.fiscalYear ?? null,
    revenue: latest?.revenue ?? null,
    growth5y: growth === null ? null : Math.round(growth * 100) / 100,
    netMargin: metrics?.netProfitMargin?.percent ?? null,
    overseas: metrics?.overseasSalesRatio?.percent ?? null,
    ...(company.regionalRevenueAbsence ? { overseasAbsence: company.regionalRevenueAbsence.reason } : {}),
    employees: latest?.employees ?? null,
    topLine: latest && NOT_SALES.test(latest.revenueLabel) ? latest.revenueLabel : null,
    operatingMargin: metrics?.operatingMargin?.percent ?? null,
    equityRatio: metrics?.equityRatio?.percent ?? null,
    operatingCashFlow: statement?.cashFlowStatement?.find((l) => l.role === "operating-cash-flow")?.amount ?? null,
    growthStreak: growthStreak(company.financials),
    salary: company.workforce?.averageAnnualSalary ?? null,
  };
}

export function buildScreeningIndex(
  companies: Company[],
  prefectureOf: (id: string) => string | null,
  industries: { id: string; name: string }[],
  asOf: string,
): ScreeningIndex {
  return { asOf, industries, rows: companies.map((c) => screeningRow(c, prefectureOf(c.id))) };
}
