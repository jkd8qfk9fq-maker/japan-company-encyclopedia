import { median } from "@/lib/industry-figures";
import { NOT_SALES } from "@/lib/statement-metrics";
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
  return industryYears(companies, "revenue").map(({ id, years }) => ({ id, years: years.map(({ month, value, companies: n }) => ({ month, growth: value, companies: n })) }));
}

/** 売上高の前期比（%）, or the change of 利益 ÷ 売上高 in points: the profit row the filing prints between revenue and net income. */
export type IndustryMeasure = "revenue" | "margin";
type Printed = { revenue: number | null; revenueLabel: string; revenueBasis?: string; profit: number | null; profitLabel: string | null; accountingStandard: string };

/** The change between two printed periods of one length, or null where they are not one measure. */
function changeOf(before: Printed, now: Printed, measure: IndustryMeasure): number | null {
  if (now.revenue === null || before.revenue === null || before.revenue <= 0) return null;
  if (now.accountingStandard !== before.accountingStandard || now.revenueLabel !== before.revenueLabel || now.revenueBasis !== before.revenueBasis) return null;
  if (measure === "revenue") return (now.revenue / before.revenue - 1) * 100;
  if (now.revenue <= 0 || now.profit === null || before.profit === null || now.profitLabel !== before.profitLabel || NOT_SALES.test(now.revenueLabel)) return null;
  return (now.profit / now.revenue - before.profit / before.revenue) * 100;
}

const industryOf = (c: Company) => (c.industries.find((r) => r.primary) ?? c.industries[0])?.industryId;
const rounded = (v: number, measure: IndustryMeasure) => (measure === "revenue" ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

/** The first half of the year ending in `month` against the half a year before: what the companies of an industry have already filed. */
export function industryHalves(companies: Company[], month: string, measure: IndustryMeasure): Map<IndustryId, { value: number; companies: number }> {
  const year = Number(month.slice(0, 4));
  const found = new Map<IndustryId, number[]>();
  for (const c of companies) {
    const id = industryOf(c);
    const half = (y: number) => c.interimFinancials?.find((r) => r.periodEnd === `${y}-09-30` && r.periodStart === `${y}-04-01`);
    const [now, before] = [half(year - 1), half(year - 2)];
    const change = id && now && before ? changeOf(before, now, measure) : null;
    if (change !== null) found.set(id!, [...(found.get(id!) ?? []), change]);
  }
  return new Map([...found].flatMap(([id, v]) => (v.length >= MIN_COMPANIES ? [[id, { value: rounded(median(v)!, measure), companies: v.length }] as const] : [])));
}

export function industryYears(companies: Company[], measure: IndustryMeasure): { id: IndustryId; years: { month: string; value: number; companies: number }[] }[] {
  const byIndustry = new Map<IndustryId, Map<string, number[]>>();
  for (const c of companies) {
    const id = industryOf(c);
    if (!id) continue;
    const records = [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    for (let i = 1; i < records.length; i++) {
      const [before, now] = [records[i - 1]!, records[i]!];
      const year = Number(now.periodEnd.slice(0, 4));
      if (now.periodEnd !== `${year}-03-31` || before.periodEnd !== `${year - 1}-03-31`) continue;
      const change = changeOf(before, now, measure);
      if (change === null) continue;
      const years = byIndustry.get(id) ?? new Map<string, number[]>();
      byIndustry.set(id, years.set(`${year}-03`, [...(years.get(`${year}-03`) ?? []), change]));
    }
  }
  return INDUSTRY_IDS.flatMap((id) => {
    const years = [...(byIndustry.get(id) ?? [])]
      .filter(([, values]) => values.length >= MIN_COMPANIES)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, values]) => ({ month, value: rounded(median(values)!, measure), companies: values.length }));
    return years.length >= 5 ? [{ id, years }] : [];
  });
}
