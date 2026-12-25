import { median } from "@/lib/industry-figures";
import { INDUSTRY_IDS, type Company, type IndustryId } from "@/types/company";

/** One industry's revenue growth in one year to March: the middle company, and how many companies stand behind it. */
export type IndustryYear = { month: string; growth: number; companies: number };

const MIN_COMPANIES = 10;

/**
 * SERVER ONLY (build time). March closings alone, because one economic year must mean the same twelve months for every
 * company in it; a company counts in a year only when both years are one measure (standard, row name, scope). The
 * companies are those listed here now, so a year long past holds only the ones that still are.
 */
export function industryYearGrowth(companies: Company[]): { id: IndustryId; years: IndustryYear[] }[] {
  const byIndustry = new Map<IndustryId, Map<string, number[]>>();
  for (const c of companies) {
    const id = (c.industries.find((r) => r.primary) ?? c.industries[0])?.industryId;
    if (!id) continue;
    const records = [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    for (let i = 1; i < records.length; i++) {
      const [before, now] = [records[i - 1]!, records[i]!];
      const year = Number(now.periodEnd.slice(0, 4));
      if (now.periodEnd !== `${year}-03-31` || before.periodEnd !== `${year - 1}-03-31`) continue;
      if (now.revenue === null || before.revenue === null || before.revenue <= 0) continue;
      if (now.accountingStandard !== before.accountingStandard || now.revenueLabel !== before.revenueLabel || now.revenueBasis !== before.revenueBasis) continue;
      const years = byIndustry.get(id) ?? new Map<string, number[]>();
      byIndustry.set(id, years.set(`${year}-03`, [...(years.get(`${year}-03`) ?? []), (now.revenue / before.revenue - 1) * 100]));
    }
  }
  return INDUSTRY_IDS.flatMap((id) => {
    const years = [...(byIndustry.get(id) ?? [])]
      .filter(([, values]) => values.length >= MIN_COMPANIES)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, values]) => ({ month, growth: Math.round(median(values)! * 10) / 10, companies: values.length }));
    return years.length >= 5 ? [{ id, years }] : [];
  });
}
