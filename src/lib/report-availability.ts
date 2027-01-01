import type { ReportMetrics } from "@/lib/report-metrics";
import type { NoBasis, ValuationBasis } from "@/lib/valuation";
import type { Company } from "@/types/company";

type Text = { ja: string; en: string };
/** One analysis of the report: whether this company's filings allow it, and if not, what was missing (JCE-473). */
export type Availability = { key: string; name: Text; chapter: string; missing: Text | null };

const ROW: Text = { ja: "必要な行が有報の財務諸表にないか、読み取れていません", en: "a row it needs is not in the filing’s statements, or could not be read" };
const DEBT: Text = { ja: "有利子負債の明細表か、必要な行が有報にないか、読み取れていません", en: "the schedules of debt, or a row it needs, are not in the filing or could not be read" };

export const NO_VALUATION: Record<NoBasis, Text> = {
  financial: { ja: "銀行・保険・金融の会社では、お金の貸し借りそのものが事業なので、この計算は当てはまりません", en: "for banks, insurers and lenders, borrowing and lending are the business itself, and this method does not fit" },
  years: { ja: "直近5期分の財務諸表がそろっていません", en: "full statements for the latest five fiscal years are not all held" },
  basis: { ja: "直近5期の途中で、会計基準・連結の範囲・決算期のどれかが変わっていて、同じ基準で比べられません", en: "the accounting standard, the scope or the fiscal year-end changed within the latest five years" },
  rows: { ja: "直近5期のどこかで、売上高か営業利益の行が有報にないか、読み取れていません", en: "in one of the latest five years the filing has no row for revenue or operating profit, or it could not be read" },
};

export function reportAvailability(company: Company, layer: ReportMetrics, valuation: ValuationBasis | NoBasis, auditMatters: boolean): Availability[] {
  const financial = valuation === "financial";
  const has = (...keys: string[]) => keys.some((k) => layer.metrics.some((m) => m.key === k));
  const metric = (key: string, name: Text, keys: string[], why: Text): Availability => ({ key, name, chapter: "position", missing: has(...keys) ? null : financial ? NO_VALUATION.financial : why });
  return [
    { key: "segments", name: { ja: "事業別の売上", en: "Revenue by business" }, chapter: "structure", missing: company.segmentRevenue ? null : { ja: "事業別の売上の表が有報にないか、読み取れていません", en: "no table of revenue by business in the filing, or it could not be read" } },
    { key: "regions", name: { ja: "地域別の売上", en: "Revenue by region" }, chapter: "structure", missing: company.regionalRevenue ? null : { ja: "地域別の売上の表が有報にないか、読み取れていません（国内が9割を超える会社は省けます）", en: "no table of revenue by region, or it could not be read (a company earning over 90% at home may omit it)" } },
    metric("returns", { ja: "資本効率（ROE・ROIC）", en: "Return on capital (ROE, ROIC)" }, ["roe", "roic"], ROW),
    metric("debt", { ja: "有利子負債と返す力", en: "Debt and the capacity to repay it" }, ["interest-bearing-debt", "net-debt-to-equity", "debt-to-ebitda"], DEBT),
    metric("cash", { ja: "フリー・キャッシュ・フロー", en: "Free cash flow" }, ["fcf"], ROW),
    metric("turnover", { ja: "回転日数", en: "Turnover days" }, ["receivable-days", "inventory-days", "payable-days"], { ja: "日本基準の会社だけが対象で、必要な行が読み取れたときに出します", en: "given only under J-GAAP, where the rows it needs could be read" }),
    { key: "valuation", name: { ja: "事業価値の試算", en: "Estimating the value of the business" }, chapter: "valuation", missing: typeof valuation === "string" ? NO_VALUATION[valuation] : null },
    { key: "audit", name: { ja: "監査の重点", en: "Key audit matters" }, chapter: "risks", missing: auditMatters ? null : { ja: "監査上の主要な検討事項を、有報から読み取れていません", en: "the key audit matters could not be read from the filing" } },
  ];
}
