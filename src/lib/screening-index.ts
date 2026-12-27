import { companyMetrics } from "@/lib/company-metrics";
import { filingTablesOf } from "@/lib/filing-tables-data";
import { moreColumns } from "@/lib/screening-figures";
import { oddPeriodMonths } from "@/lib/fiscal-period";
import { revenueGrowth5y } from "@/lib/industry-figures";
import { valueOf, type FieldId, type ScreeningIndex, type ScreeningRow } from "@/lib/screening";
import { NOT_SALES } from "@/lib/statement-metrics";
import type { Company, FinancialRecord } from "@/types/company";

/** Top lines of banks, insurers, securities and card companies: income of another kind than a 売上高. */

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

/** The printed total of 受注残高, or the only row when the filing prints no total; rows are never added up here. */
function backlogOf(companyId: string): number | null {
  const orders = filingTablesOf(companyId).own?.orders;
  if (orders?.work === "company") return null; // the parent's own works, without its subsidiaries' (JCE-383)
  return orders?.total ? orders.total.backlog : orders?.segments.length === 1 ? orders.segments[0].backlog : null;
}

/** The reasons an entry itself records for a figure it lacks: the same rules as the public coverage (coverage-audit.mjs). */
function whyMissing(company: Company, latest: FinancialRecord | null, hasStatement: boolean): NonNullable<ScreeningRow["why"]> {
  const usgaap = latest?.accountingStandard === "usgaap";
  const otherIncome = latest !== null && NOT_SALES.test(latest.revenueLabel);
  const absence = company.regionalRevenueAbsence?.reason;
  return {
    ...(otherIncome ? { revenue: "na" } : {}),
    ...(otherIncome || usgaap ? { operatingMargin: "na" } : hasStatement ? { operatingMargin: "absent" } : {}),
    ...(usgaap ? { operatingCashFlow: "na" } : {}),
    ...(absence && absence !== "other-note" ? { overseas: "absent" } : {}),
    ...(company.workforce ? { salary: "absent" } : {}),
    ...(filingTablesOf(company.id).own?.orders === null ? { backlog: "absent" } : {}),
  };
}

/** SERVER ONLY (build time): one row per released company, from figures the site already prints or computes. */
export function screeningRow(company: Company, prefecture: string | null): ScreeningRow {
  const latest = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1) ?? null;
  const metrics = companyMetrics(company);
  // The latest year's own statements only; an older year's are never mixed into the row.
  const statement = company.financialStatements?.find((s) => s.periodEnd === latest?.periodEnd);
  const growth = revenueGrowth5y(company);
  const months = oddPeriodMonths(company);
  const primary = company.industries.find((r) => r.primary)?.industryId;
  const industries = [...new Set([...(primary ? [primary] : []), ...company.industries.map((r) => r.industryId)])];
  // The report the latest year was read from: a correction replaces the original among the year's sources.
  const reports = company.sources.filter((s) => latest?.sourceIds.includes(s.id) && /^(訂正)?有価証券報告書/.test(s.title));
  const filed = reports.flatMap((s) => s.publishedAt ?? []).sort().at(-1);
  const row: ScreeningRow = {
    id: company.id,
    name: company.name,
    industries,
    prefecture,
    fiscalYear: latest?.fiscalYear ?? null,
    ...(months !== null ? { months } : {}),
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
    backlog: backlogOf(company.id),
    ...(filed ? { filed } : {}),
    ...(reports.some((s) => s.title.startsWith("訂正")) ? { amended: true as const } : {}),
  };
  // Only for the figures that are missing: the index goes to the browser.
  const why = Object.fromEntries(Object.entries(whyMissing(company, latest, statement !== undefined)).filter(([field]) => valueOf(row, field as FieldId) === null));
  return Object.keys(why).length > 0 ? { ...row, why } : row;
}

export function buildScreeningIndex(
  companies: Company[],
  prefectureOf: (id: string) => string | null,
  industries: { id: string; name: string }[],
  asOf: string,
): ScreeningIndex {
  return { asOf, industries, rows: companies.map((c) => screeningRow(c, prefectureOf(c.id))), more: moreColumns(companies) };
}
