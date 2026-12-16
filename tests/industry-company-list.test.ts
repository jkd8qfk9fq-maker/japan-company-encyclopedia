import { describe, expect, it } from "vitest";
import { sortIndustryCompanies, toIndustryCompanyItem, type IndustryCompanyItem } from "@/lib/industry-company-list";
import type { CompanySummary } from "@/lib/company-summary";
import type { Company } from "@/types/company";

// JCE-298: industry company list search + sort by printed figures.

const summary = (id: string, code: string): CompanySummary => ({
  id,
  code,
  name: id,
  description: null,
  businesses: [],
  industries: [],
});

const item = (id: string, revenue?: number): IndustryCompanyItem => ({
  summary: summary(id, id),
  metrics: revenue == null ? {} : { revenue: { value: revenue, label: "売上高", text: `${revenue}円`, period: "2026年3月期" } },
});

describe("JCE-298 industry company list sort", () => {
  it("keeps code order by default", () => {
    const items = [item("a", 1), item("b", 9)];
    expect(sortIndustryCompanies(items, "code").map((i) => i.summary.id)).toEqual(["a", "b"]);
  });

  it("sorts descending and puts companies without a figure last", () => {
    const items = [item("a", 1), item("b"), item("c", 9), item("d")];
    expect(sortIndustryCompanies(items, "revenue").map((i) => i.summary.id)).toEqual(["c", "a", "b", "d"]);
  });

  it("builds metrics from the latest printed figures, keeping labels", () => {
    const company = {
      financials: [
        { periodEnd: "2025-03-31", fiscalYear: "2025年3月期", revenue: 100, revenueLabel: "売上高", employees: 10, netIncome: 5, netIncomeLabel: "純利益", totalAssets: 200, totalAssetsLabel: "総資産" },
        { periodEnd: "2026-03-31", fiscalYear: "2026年3月期", revenue: 300_000_000_000, revenueLabel: "売上収益", employees: 12, netIncome: -5_000_000_000, netIncomeLabel: "親会社の所有者に帰属する当期利益", totalAssets: null, totalAssetsLabel: null },
      ],
      workforce: { fiscalYear: "2026年3月期", averageAnnualSalary: 8_000_000, averageAgeYears: 42, averageAgeMonths: 3 },
    } as unknown as Company;
    const built = toIndustryCompanyItem(company, summary("x", "0000"));
    expect(built.metrics.revenue).toMatchObject({ label: "売上収益", period: "2026年3月期" });
    expect(built.metrics.employees?.text).toBe("12人");
    expect(built.metrics.netIncome?.label).toContain("当期利益");
    expect(built.metrics.totalAssets).toBeUndefined();
    expect(built.metrics.salary?.label).toContain("提出会社");
    expect(built.metrics.age?.text).toBe("42歳3か月");
    expect(built.metrics.age?.value).toBeCloseTo(42.25);
  });
});
