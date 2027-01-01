import { median } from "@/lib/industry-figures";
import { MIN_DISTRIBUTION } from "@/lib/report-metrics";
import { MORE_FIELD_IDS, isYen, type MoreFieldId } from "@/lib/screening-more";
import { STATEMENT_METRICS, statementChanges, statementRuns } from "@/lib/statement-metrics";
import type { Company } from "@/types/company";

/** The metrics that already have one definition on this site (statement-metrics.ts): read there, never defined twice. */
const FROM_METRICS: Partial<Record<MoreFieldId, string>> = {
  grossMargin: "gross-margin", sgaRatio: "sga-ratio", rdRatio: "rd-to-revenue", roe: "roe", roa: "roa", roce: "roce", roic: "roic",
  interestBearingDebt: "interest-bearing-debt", netDebt: "net-debt", debtToEbitda: "debt-to-ebitda", borrowingCost: "borrowing-cost", netDebtToEquity: "net-debt-to-equity", borrowingCostAfterTax: "borrowing-cost-after-tax",
  assetTurnover: "asset-turnover", equityMultiplier: "equity-multiplier", freeCashFlow: "fcf", fcfMargin: "fcf-margin",
  cashToIncome: "cash-to-net-income", capexRatio: "capex-to-revenue", capexToDepreciation: "capex-to-depreciation", currentRatio: "current-ratio",
  liabilitiesToEquity: "liabilities-to-equity", goodwillToNetAssets: "goodwill-to-net-assets", receivableDays: "receivable-days",
  inventoryDays: "inventory-days", cashCycle: "cash-conversion-cycle", revenueCagr3: "revenue-cagr-3y", revenueCagr10: "revenue-cagr-10y",
  costRatio: "cost-ratio", adRatio: "advertising-ratio", ebitdaMargin: "ebitda-margin", taxRate: "tax-rate", saleGainShare: "asset-sale-gain-share",
  exchangeGainShare: "exchange-gain-share", investedCapitalTurnover: "invested-capital-turnover", freeCash5y: "fcf-5y", quickRatio: "quick-ratio",
  workingCapitalRatio: "working-capital-to-revenue", marginSpread10: "net-margin-spread-10y", marginVsOwn10: "net-margin-vs-10y", largestFall10: "largest-fall-10y",
};
const metricByKey = new Map(STATEMENT_METRICS.map((m) => [m.key, m]));

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

function segmentShares(company: Company): number[] | null {
  const items = company.segmentRevenue?.items ?? [];
  const total = items.reduce((sum, i) => sum + i.amount, 0);
  return items.length > 0 && total > 0 && items.every((i) => i.amount >= 0) ? items.map((i) => (i.amount / total) * 100) : null;
}

function figuresOf(company: Company): Partial<Record<MoreFieldId, number>> {
  const out: Partial<Record<MoreFieldId, number>> = {};
  const put = (id: MoreFieldId, value: number | null | undefined, times = 1, digits = 1) => {
    if (value !== null && value !== undefined && Number.isFinite(value)) out[id] = round(value * times, digits);
  };
  for (const [id, key] of Object.entries(FROM_METRICS) as [MoreFieldId, string][]) {
    const metric = metricByKey.get(key)!;
    const value = metric.read(company)?.value;
    put(id, value, metric.unit.startsWith("percent") || metric.unit === "points" ? 100 : 1, isYen(id) ? 0 : metric.unit === "times" ? 2 : 1);
  }
  const change = statementChanges(company);
  put("revenueChange", change.revenue, 100);
  put("revenueAcceleration", change.revenueAcceleration, 100);
  put("operatingIncomeChange", change.operatingIncome, 100);
  put("marginChange", change.operatingMargin, 100);
  put("operatingCashChange", change.operatingCashFlow, 1, 0);
  const gap = (a: number | null, b: number | null) => (a !== null && b !== null ? a - b : null);
  put("receivablesGap", gap(change.receivables, change.revenue), 100);
  put("inventoryGap", gap(change.inventories, change.revenue), 100);
  put("employeeGap", gap(change.revenue, change.employees), 100);
  const runs = statementRuns(company);
  put("operatingProfitYears", runs.operatingProfit, 1, 0);
  put("freeCashYears", runs.freeCashFlow, 1, 0);
  const shares = segmentShares(company);
  if (shares) {
    put("largestSegment", Math.max(...shares));
    put("segmentConcentration", shares.reduce((sum, s) => sum + s * s, 0), 1, 0);
  }
  const end = company.financials.map((r) => r.periodEnd).sort().at(-1);
  if (end) put("closingMonth", Number(end.slice(5, 7)), 1, 0);
  return out;
}

/** SERVER ONLY (build time). One column per figure in the order of `companies`: names repeated on 3,900 rows would double the file. */
export function moreColumns(companies: Company[]): Record<MoreFieldId, (number | null)[]> {
  const rows = companies.map(figuresOf);
  const margin = metricByKey.get("operating-margin")!;
  const own = companies.map((c) => {
    const value = margin.read(c)?.value ?? null;
    const industry = (c.industries.find((r) => r.primary) ?? c.industries[0])?.industryId;
    const standard = [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1)?.accountingStandard;
    return { value, key: industry && standard ? `${industry} ${standard}` : null };
  });
  const groups = new Map<string, number[]>();
  for (const o of own) if (o.key && o.value !== null) groups.set(o.key, [...(groups.get(o.key) ?? []), o.value]);
  own.forEach((o, i) => {
    const values = o.key ? groups.get(o.key) : undefined;
    if (o.value !== null && values && values.length >= MIN_DISTRIBUTION) rows[i]!.marginVsIndustry = round((o.value - median(values)!) * 100, 1);
  });
  return Object.fromEntries(MORE_FIELD_IDS.map((id) => [id, rows.map((r) => r[id] ?? null)])) as Record<MoreFieldId, (number | null)[]>;
}
