import { describe, expect, it } from "vitest";
import { HOME_PARENTS, buildHomeIndustries } from "../src/lib/home-gateway";
import { INDUSTRY_IDS, type Company, type IndustryId } from "../src/types/company";

/** The home gateway draws only printed figures: medians and counts, nothing estimated. */
const company = (id: string, industry: IndustryId, extra: Partial<Company> = {}): Company =>
  ({
    id,
    name: id,
    industries: [{ industryId: industry, primary: true }],
    relatedCompanies: [],
    financials: [
      {
        fiscalYear: "2026年3月期",
        periodEnd: "2026-03-31",
        revenue: 100,
        revenueLabel: "売上高",
        netIncome: 10,
        netIncomeLabel: "当期純利益",
        employees: null,
        totalAssets: 200,
        netAssets: 100,
        accountingStandard: "jgaap",
        sourceIds: ["s"],
      },
    ],
    ...extra,
  }) as unknown as Company;

const workforce = (salary: number | null, years: number | null, months: number | null = null) =>
  ({ fiscalYear: "2026年3月期", asOf: "2026-03-31", employees: null, averageAnnualSalary: salary, averageTenureYears: years, averageTenureMonths: months, sourceIds: ["s"] }) as Company["workforce"];

describe("HOME_PARENTS", () => {
  it("covers every industry exactly once, in eight tiles", () => {
    expect(HOME_PARENTS).toHaveLength(8);
    const covered = HOME_PARENTS.flatMap((p) => p.industries);
    expect([...covered].sort()).toEqual([...INDUSTRY_IDS].sort());
  });
});

describe("buildHomeIndustries", () => {
  it("medians the printed salary and tenure, and counts dividend payers without a yield", () => {
    const [it_] = buildHomeIndustries([
      company("a", "it", { workforce: workforce(6_000_000, 5, 6), shareFacts: { fiscalYear: "2026年3月期", asOf: "2026-03-31", dividendPerShare: 50, issuedShares: null, sourceIds: ["s"] } }),
      company("b", "it", { workforce: workforce(8_000_000, 7, 6), shareFacts: { fiscalYear: "2026年3月期", asOf: "2026-03-31", dividendPerShare: 0, issuedShares: null, sourceIds: ["s"] } }),
      company("c", "it", { workforce: workforce(null, null) }),
    ]);
    expect(it_.companies).toBe(3);
    expect(it_.salaryMedianYen).toBe(7_000_000);
    expect(it_.salaryCompanies).toBe(2);
    expect(it_.tenureMedianYears).toBe(6.5);
    expect(it_.tenureCompanies).toBe(2);
    expect(it_.netMargin).toBeCloseTo(0.1);
    expect(it_.equityRatio).toBeCloseTo(0.5);
    expect(it_.dividendPayers).toEqual({ companies: 1, of: 2 });
  });

  it("leaves a figure null when no company prints it", () => {
    const [food] = buildHomeIndustries([company("a", "food")]);
    expect(food.salaryMedianYen).toBeNull();
    expect(food.tenureMedianYears).toBeNull();
    expect(food.dividendPayers).toBeNull();
    expect(food.flow).toBeNull();
  });

  it("builds the profit flow per revenue 100, in the fixed reading order, with a five-period series", () => {
    const statement = (periodEnd: string, revenue: number, operating: number, net: number, ocf: number) =>
      ({
        fiscalYear: periodEnd,
        periodEnd,
        accountingStandard: "jgaap",
        sourceIds: ["s"],
        incomeStatement: [
          { role: "revenue", label: "売上高", amount: revenue },
          { role: "operating-income", label: "営業利益", amount: operating },
          { role: "net-income-attributable-to-parent", label: "当期純利益", amount: net },
        ],
        balanceSheet: [],
        cashFlowStatement: [{ role: "operating-cash-flow", label: "営業CF", amount: ocf }],
      }) as unknown as NonNullable<Company["financialStatements"]>[number];
    const [auto] = buildHomeIndustries([
      company("a", "automotive", {
        financialStatements: [statement("2025-03-31", 100, 5, 3, 8), statement("2026-03-31", 200, 8, 6, 14)],
      }),
      company("b", "automotive"),
    ]);
    expect(auto.flow?.companies).toBe(1);
    expect(auto.flow?.operating).toBeCloseTo(4);
    expect(auto.flow?.net).toBeCloseTo(3);
    expect(auto.flow?.operatingCashFlow).toBeCloseTo(7);
    // The trend panel needs a complete five-period set; two periods make no series.
    expect(auto.flow?.seriesCompanies).toBe(0);
    expect(auto.flow?.series).toHaveLength(0);
  });
});
