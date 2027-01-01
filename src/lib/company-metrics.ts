import type { Company, FinancialRecord } from "@/types/company";

/**
 * A company that files no consolidated statements: every figure of the year, 従業員数 included, is the 提出会社's own
 * (JCE-460). Such a count was labelled 連結 on 491 companies' pages, beside the same number labelled 提出会社.
 */
export const isFilingCompanyOnly = (record: Pick<FinancialRecord, "revenueBasis">) => record.revenueBasis?.startsWith("提出会社単体") ?? false;

/** What a run of years covers, for a heading over them. Seven companies began consolidating within their five years. */
export const scopeLabel = (records: Pick<FinancialRecord, "revenueBasis">[]) => {
  const own = records.filter(isFilingCompanyOnly).length;
  if (own === 0) return { ja: "連結", en: "consolidated" };
  return own === records.length ? { ja: "単体", en: "non-consolidated" } : { ja: "連結・単体", en: "consolidated and non-consolidated" };
};

export const employeesLabel = (record: Pick<FinancialRecord, "revenueBasis">) =>
  isFilingCompanyOnly(record)
    ? { ja: "従業員数（提出会社）", en: "Employees (filing company)" }
    : { ja: "従業員数（連結）", en: "Employees (consolidated)" };

/**
 * The figures readers use to compare companies (JCE-038): the latest year's size from the filing as printed, two
 * ratios computed from printed figures, and the filing company's 従業員の状況.
 *
 * The ratios are computed here, never written by hand or by an agent, so a ratio cannot disagree with the
 * figures it is shown beside; each carries the formula in the filing's own labels. A ratio whose inputs are not
 * all printed for the same year is left out, never approximated.
 */

export type Ratio = { percent: number; formula: string; fiscalYear: string; sourceIds: string[] };

export type CompanyMetrics = {
  fiscalYear: string;
  netProfitMargin: Ratio | null;
  overseasSalesRatio: Ratio | null;
  /**
   * The skill-perspective ratios (JCE-307), each already defined elsewhere on the site —
   * 営業利益率 and 自己資本比率 in the comparison's investor mode (JCE-260), 研究開発費率 in the
   * analysis layer (JCE-110) — computed here under those same definitions so the company page
   * and the report read one set of figures, never a second definition of the same name.
   */
  operatingMargin: Ratio | null;
  equityRatio: Ratio | null;
  rdRatio: Ratio | null;
  workforce: Company["workforce"] | null;
  /** JCE-066: 1株当たり配当額 and 発行済株式総数 of the 提出会社, as printed. Never a price, a yield or a market value. */
  shareFacts: Company["shareFacts"] | null;
  /** Up to three top-level businesses, largest printed segment revenue first (else the entry's own order). */
  topBusinesses: string[];
};

const round1 = (value: number) => Math.round(value * 10) / 10;

export function companyMetrics(company: Company): CompanyMetrics | null {
  const latest = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  if (!latest) return null;

  const netProfitMargin: Ratio | null =
    latest.revenue !== null && latest.revenue > 0 && latest.netIncome !== null
      ? {
          percent: round1((latest.netIncome / latest.revenue) * 100),
          formula: `${latest.netIncomeLabel} ÷ ${latest.revenueLabel}`,
          fiscalYear: latest.fiscalYear,
          sourceIds: latest.sourceIds,
        }
      : null;

  let overseasSalesRatio: Ratio | null = null;
  const regional = company.regionalRevenue;
  if (regional && regional.items.filter((i) => i.domestic).length === 1) {
    const total = regional.items.reduce((sum, i) => sum + i.amount, 0);
    const overseas = regional.items.filter((i) => !i.domestic).reduce((sum, i) => sum + i.amount, 0);
    const domestic = regional.items.find((i) => i.domestic)!;
    if (total > 0) {
      overseasSalesRatio = {
        percent: round1((overseas / total) * 100),
        formula: `${domestic.region}以外の${regional.label} ÷ 地域別の${regional.label}の合計`,
        fiscalYear: regional.fiscalYear,
        sourceIds: regional.sourceIds,
      };
    }
  }

  // 営業利益率 (JCE-260's definition): the operating-income line of the detailed statements,
  // only where that block is the latest year itself — an older year's statement is never mixed
  // into the latest year's row, and a filing that prints no such line leaves the ratio out.
  const statement = [...(company.financialStatements ?? [])].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  const operating = statement && statement.periodEnd === latest.periodEnd
    ? statement.incomeStatement.find((line) => line.role === "operating-income") ?? null
    : null;
  const operatingMargin: Ratio | null =
    operating && latest.revenue !== null && latest.revenue > 0
      ? {
          percent: round1((operating.amount / latest.revenue) * 100),
          formula: `${operating.label} ÷ ${latest.revenueLabel}`,
          fiscalYear: latest.fiscalYear,
          sourceIds: [...new Set([...(statement?.sourceIds ?? []), ...latest.sourceIds])],
        }
      : null;

  // 自己資本比率 (JCE-260/073): 純資産 ÷ 総資産 of the latest year, the filer's own labels.
  const equityRatio: Ratio | null =
    latest.netAssets !== null && latest.totalAssets !== null && latest.totalAssets > 0
      ? {
          percent: round1((latest.netAssets / latest.totalAssets) * 100),
          formula: `${latest.netAssetsLabel ?? "純資産"} ÷ ${latest.totalAssetsLabel ?? "総資産"}`,
          fiscalYear: latest.fiscalYear,
          sourceIds: latest.sourceIds,
        }
      : null;

  // 研究開発費率 (JCE-110's A5 definition): the printed R&D amount over the revenue of the
  // same year, matched by period end — never a neighbouring year's revenue.
  const rd = company.researchAndDevelopment;
  const rdRecord = rd ? company.financials.find((f) => f.periodEnd === rd.periodEnd) : undefined;
  const rdRatio: Ratio | null =
    rd && rdRecord && rdRecord.revenue !== null && rdRecord.revenue > 0
      ? {
          percent: round1((rd.amount / rdRecord.revenue) * 100),
          formula: `${rd.label} ÷ ${rdRecord.revenueLabel}`,
          fiscalYear: rd.fiscalYear,
          sourceIds: [...new Set([...rd.sourceIds, ...rdRecord.sourceIds])],
        }
      : null;

  const amounts = new Map((company.segmentRevenue?.items ?? []).map((i) => [i.businessId, i.amount]));
  const order = company.businesses.map((b, i) => ({ name: b.shortName ?? b.name, amount: amounts.get(b.id), i }));
  const ranked = amounts.size > 0
    ? order.sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1) || a.i - b.i)
    : order;

  return {
    fiscalYear: latest.fiscalYear,
    netProfitMargin,
    overseasSalesRatio,
    operatingMargin,
    equityRatio,
    rdRatio,
    workforce: company.workforce ?? null,
    shareFacts: company.shareFacts ?? null,
    topBusinesses: ranked.slice(0, 3).map((b) => b.name),
  };
}
