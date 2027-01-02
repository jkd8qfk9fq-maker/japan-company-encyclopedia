import { companyYearRows } from "@/lib/company-year-rows";
import { yearPairs, type CompanyYears } from "@/lib/company-years";
import { getIndicator } from "@/lib/indicators";
import { sensitivity, SENSITIVITY_INDICATORS, type Failure, type Sensitivity } from "@/lib/sensitivity";
import type { Series } from "@/lib/series-math";
import type { Company } from "@/types/company";
import type { Indicator } from "@/types/indicator";

export type CompanySensitivity = {
  revenueLabel: string;
  passed: { indicator: Indicator; line: Sensitivity }[];
  failed: { indicator: Indicator; why: Failure }[];
};

const tried = SENSITIVITY_INDICATORS.map((id) => {
  const indicator = getIndicator(id)!;
  const series: Series = { frequency: indicator.frequency, unit: indicator.unit, points: indicator.observations };
  return { indicator, series };
});

/** SERVER ONLY (build time). Null for a company with too few years on file for the page to have a row at all. */
export function companySensitivity(company: Company): CompanySensitivity | null {
  const row: CompanyYears | undefined = companyYearRows([company])[0];
  if (!row) return null;
  const out: CompanySensitivity = { revenueLabel: row.revenueLabel, passed: [], failed: [] };
  for (const { indicator, series } of tried) {
    const result = sensitivity(yearPairs(row, series, "revenue", 0));
    if ("passed" in result) out.passed.push({ indicator, line: result.passed });
    else out.failed.push({ indicator, why: result.failed });
  }
  return out;
}
