import type { CompanySummary } from "@/lib/company-summary";
import { formatYen } from "@/lib/utils/format";
import type { Company } from "@/types/company";

/**
 * JCE-298: the industry page's company list can be searched by name/code and
 * sorted by the printed figures with high coverage. Values are each company's
 * latest printed figure; the label the filing prints (売上収益 etc.) is kept,
 * and a company without the figure sorts last. Rank is a position in the
 * industry, never a judgment: no colour, no superiority wording.
 */
export type IndustrySortKey = "code" | "revenue" | "employees" | "netIncome" | "totalAssets" | "salary" | "age";

export type IndustryMetric = {
  /** Numeric value used only for ordering. */
  value: number;
  /** Printed label kept as the filing writes it, e.g. 売上収益. */
  label: string;
  /** Formatted printed value, e.g. 4兆9,742億円 / 701,011人 / 42歳3か月. */
  text: string;
  /** Fiscal-year label of the figure, e.g. 2026年3月期. */
  period: string;
};

export type IndustryCompanyItem = {
  summary: CompanySummary;
  metrics: Partial<Record<Exclude<IndustrySortKey, "code">, IndustryMetric>>;
};

const grouped = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 });

export function toIndustryCompanyItem(company: Company, summary: CompanySummary): IndustryCompanyItem {
  const latest = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  const metrics: IndustryCompanyItem["metrics"] = {};
  if (latest) {
    if (latest.revenue != null)
      metrics.revenue = { value: latest.revenue, label: latest.revenueLabel, text: formatYen(latest.revenue), period: latest.fiscalYear };
    if (latest.employees != null)
      metrics.employees = { value: latest.employees, label: "従業員数（連結）", text: `${grouped.format(latest.employees)}人`, period: latest.fiscalYear };
    if (latest.netIncome != null)
      metrics.netIncome = { value: latest.netIncome, label: latest.netIncomeLabel, text: formatYen(latest.netIncome), period: latest.fiscalYear };
    if (latest.totalAssets != null)
      metrics.totalAssets = { value: latest.totalAssets, label: latest.totalAssetsLabel ?? "総資産", text: formatYen(latest.totalAssets), period: latest.fiscalYear };
  }
  const workforce = company.workforce;
  if (workforce) {
    if (workforce.averageAnnualSalary != null)
      metrics.salary = { value: workforce.averageAnnualSalary, label: "平均年間給与（提出会社）", text: formatYen(workforce.averageAnnualSalary), period: workforce.fiscalYear };
    if (workforce.averageAgeYears != null) {
      const months = workforce.averageAgeMonths ?? 0;
      metrics.age = {
        value: workforce.averageAgeYears + months / 12,
        label: "平均年齢（提出会社）",
        text: workforce.averageAgeMonths != null ? `${workforce.averageAgeYears}歳${workforce.averageAgeMonths}か月` : `${workforce.averageAgeYears}歳`,
        period: workforce.fiscalYear,
      };
    }
  }
  return { summary, metrics };
}

/**
 * Order items for a sort key. "code" keeps the server order (securities code).
 * A metric sorts descending by the printed value; companies without the
 * figure go last, keeping code order among themselves.
 */
export function sortIndustryCompanies(items: IndustryCompanyItem[], key: IndustrySortKey): IndustryCompanyItem[] {
  if (key === "code") return items;
  return [...items].sort((a, b) => {
    const av = a.metrics[key]?.value;
    const bv = b.metrics[key]?.value;
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    return bv - av;
  });
}
