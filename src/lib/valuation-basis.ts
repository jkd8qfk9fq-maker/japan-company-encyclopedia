import { NOT_SALES, one, ordinaryTaxRate, STATEMENT_METRICS } from "@/lib/statement-metrics";
import { YEARS, type NoBasis, type ValuationBasis } from "@/lib/valuation";
import type { Company } from "@/types/company";

const mean = (v: number[]) => v.reduce((a, x) => a + x, 0) / v.length;
const range = (v: number[]) => ({ high: Math.max(...v), base: mean(v), low: Math.min(...v) });
const read = (key: string, company: Company) => STATEMENT_METRICS.find((m) => m.key === key)!.read(company)?.value ?? null;

/**
 * The starting points of 事業価値の試算: the newest five full statements on one basis, each with its revenue and 営業利益 printed.
 * Banks, insurers and lenders have none: their cash flows carry what they trade in, and the method does not fit them.
 */
export function valuationBasis(company: Company): ValuationBasis | NoBasis {
  const statements = [...(company.financialStatements ?? [])].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-YEARS);
  const record = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  const latest = statements.at(-1);
  if ((record && NOT_SALES.test(record.revenueLabel)) || company.industries.some((i) => i.primary && i.industryId === "finance")) return "financial";
  if (statements.some((s) => s.incomeStatement.some((l) => l.role === "revenue" && NOT_SALES.test(l.label)))) return "financial";
  if (!record || !latest || statements.length < YEARS || latest.periodEnd !== record.periodEnd) return "years";
  const rows: (ValuationBasis["years"][number] & { revenue: number })[] = [];
  for (const [i, s] of statements.entries()) {
    const before = statements[i - 1];
    if (before) {
      const days = (Date.parse(s.periodEnd) - Date.parse(before.periodEnd)) / 86_400_000;
      if (days < 340 || days > 400 || s.accountingStandard !== before.accountingStandard || s.consolidated !== before.consolidated) return "basis";
    }
    const [revenue, profit] = [one(s, "revenue"), one(s, "operating-income")];
    if (revenue === null || revenue <= 0 || profit === null) return "rows";
    rows.push({ fiscalYear: s.fiscalYear, revenue, growth: before ? revenue / rows[i - 1]!.revenue - 1 : null, margin: profit / revenue });
  }
  /** The five-year average of a cash-flow row over revenue, only when every year prints it with the sign it should have. */
  const share = (role: "depreciation" | "capital-expenditure", sign: 1 | -1) => {
    const values = statements.flatMap((s, i) => { const v = one(s, role); return v === null || v * sign < 0 ? [] : (v * sign) / rows[i]!.revenue; });
    return values.length === YEARS ? mean(values) : null;
  };
  const taxes = statements.flatMap((s) => ordinaryTaxRate(s) ?? []);
  return {
    fiscalYear: latest.fiscalYear,
    revenue: rows.at(-1)!.revenue,
    years: rows.map(({ fiscalYear, growth, margin }) => ({ fiscalYear, growth, margin })),
    growth: range(rows.flatMap((r) => r.growth ?? [])),
    margin: range(rows.map((r) => r.margin)),
    // One ordinary year is a rate, not an average of the company's years.
    tax: taxes.length >= 3 ? mean(taxes) : null,
    depreciation: share("depreciation", 1),
    capex: share("capital-expenditure", -1),
    workingCapital: read("working-capital-to-revenue", company),
    debtCost: read("borrowing-cost-after-tax", company),
    roic: read("roic", company),
  };
}
