import type { Company } from "@/types/company";
import type { CompanyYear, CompanyYears } from "@/lib/company-years";
import { sortFinancials } from "@/lib/financial-history";
import { NOT_SALES } from "@/lib/statement-metrics";

/** Below this a company has too few changes for the page to compute anything, so it is not offered. */
const MIN_YEARS = 5;

export function companyYearRows(companies: Company[]): CompanyYears[] {
  return companies.flatMap((c) => {
    const records = sortFinancials(c.financials);
    if (records.length < MIN_YEARS) return [];
    const latest = records.at(-1)!;
    return [{
      id: c.id, name: c.name, industry: (c.industries.find((r) => r.primary) ?? c.industries[0])?.industryId ?? null, revenueLabel: latest.revenueLabel, profitLabel: latest.profitLabel, margins: !NOT_SALES.test(latest.revenueLabel),
      years: records.map((r, i): CompanyYear => {
        const before = records[i - 1];
        const days = before ? (Date.parse(r.periodEnd) - Date.parse(before.periodEnd)) / 86_400_000 : 0;
        const same = before !== undefined && days >= 340 && days <= 400 && r.accountingStandard === before.accountingStandard
          && r.revenueLabel === before.revenueLabel && r.revenueBasis === before.revenueBasis && r.consolidated === before.consolidated;
        return { end: r.periodEnd.slice(0, 7), revenue: r.revenue, profit: r.profitLabel === latest.profitLabel ? r.profit : null, netIncome: r.netIncome, ...(same ? { same: true as const } : {}) };
      }),
    }];
  });
}
