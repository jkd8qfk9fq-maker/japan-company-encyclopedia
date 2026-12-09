import type { Company } from "@/types/company";

/**
 * The one question at the foot of a company page (JCE-245, roadmap 51): the reader answers in one tap,
 * from this company's own printed figures, before going on to the learn course.
 *
 * The question is the net margin band — one of the three computed ratios JCE-038 allows, computed here
 * from the latest year's printed revenue and net income, never stored. The bands are amount divisions,
 * not a judgment of good or bad (the same wording as the rankings, JCE-242). A company whose figures
 * cannot carry the question gets no question at all: a missing figure, revenue of zero or below, a
 * revenue and net income whose scopes differ (the Sony case in FinancialRecord), no source to trace
 * the figures to, or a margin whose one-decimal display would cross a band boundary and so read as a
 * different band than the exact value.
 */

export const ONE_QUESTION_BANDS = [
  { id: "below-zero", ja: "マイナス（0%未満）", en: "Below 0%" },
  { id: "zero-to-three", ja: "0%以上3%未満", en: "0% to under 3%" },
  { id: "three-to-ten", ja: "3%以上10%未満", en: "3% to under 10%" },
  { id: "ten-or-more", ja: "10%以上", en: "10% or more" },
] as const;

export type CompanyOneQuestion = {
  fiscalYear: string;
  revenueLabel: string;
  revenue: number;
  netIncomeLabel: string;
  netIncome: number;
  /** 純利益率 as displayed elsewhere on the page (company-metrics): one decimal, labelled 計算値. */
  percent: number;
  formula: string;
  correctBand: number;
  sourceIds: string[];
  /** The titles those ids resolve to, shown beside the figures so the source is named where it is used. */
  sourceTitles: string[];
};

const bandOf = (percent: number) => (percent < 0 ? 0 : percent < 3 ? 1 : percent < 10 ? 2 : 3);
const round1 = (value: number) => Math.round(value * 10) / 10;

export function companyOneQuestion(company: Pick<Company, "financials" | "sources">): CompanyOneQuestion | null {
  const latest = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  if (!latest) return null;
  if (latest.revenue === null || latest.revenue <= 0 || latest.netIncome === null) return null;
  if (latest.sourceIds.length === 0) return null;
  // Where the two figures cover different scopes, their ratio is not a margin (period-change.ts).
  if (latest.netIncomeBasis !== undefined && latest.netIncomeBasis !== latest.revenueBasis) return null;

  const sourceTitles = latest.sourceIds.map((id) => company.sources.find((source) => source.id === id)?.title);
  if (sourceTitles.some((title) => title === undefined)) return null;

  const exact = (latest.netIncome / latest.revenue) * 100;
  const percent = round1(exact);
  // 2.96% displayed as 3.0% would sit in the next band: the question would contradict its own answer.
  if (bandOf(exact) !== bandOf(percent)) return null;

  return {
    fiscalYear: latest.fiscalYear,
    revenueLabel: latest.revenueLabel,
    revenue: latest.revenue,
    netIncomeLabel: latest.netIncomeLabel,
    netIncome: latest.netIncome,
    percent,
    formula: `${latest.netIncomeLabel} ÷ ${latest.revenueLabel}`,
    correctBand: bandOf(exact),
    sourceIds: latest.sourceIds,
    sourceTitles: sourceTitles as string[],
  };
}
