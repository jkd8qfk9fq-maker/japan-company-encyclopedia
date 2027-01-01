import { scopeLabel } from "@/lib/company-metrics";
import { describe, expect, it } from "vitest";
import { periodComparisons } from "../src/lib/period-change";
import { companies } from "../src/data/companies";
import { isReleased } from "../src/lib/release";
import type { FinancialRecord } from "../src/types/company";

/**
 * The change-point switch's computation (JCE-205): one earlier year of the printed series against the
 * latest, under the free summary's comparability rule. Golden values are hand-computed from the fixture's
 * printed figures; where the rule fails, the two values stand and the difference is left out.
 */

const rec = (fiscalYear: string, periodEnd: string, over: Partial<FinancialRecord> = {}): FinancialRecord =>
  ({
    fiscalYear,
    periodEnd,
    revenue: 1000,
    revenueLabel: "売上高",
    profit: 100,
    profitLabel: "経常利益",
    netIncome: 50,
    netIncomeLabel: "親会社株主に帰属する当期純利益",
    totalAssets: 2000,
    totalAssetsLabel: "総資産",
    netAssets: 800,
    netAssetsLabel: "純資産",
    employees: 100,
    currency: "JPY",
    accountingStandard: "jgaap",
    sourceIds: ["s"],
    ...over,
  }) as FinancialRecord;

const series = [
  rec("2023年3月期", "2023-03-31", { revenue: 800, netIncome: 40, netAssets: 640, totalAssets: 1600, employees: 80 }),
  rec("2024年3月期", "2024-03-31", { revenue: 900, netIncome: 45, netAssets: 720, totalAssets: 1800, employees: 90 }),
  rec("2025年3月期", "2025-03-31", { revenue: 950, netIncome: 48, netAssets: 760, totalAssets: 1900, employees: 95 }),
  rec("2026年3月期", "2026-03-31", { revenue: 1000, netIncome: 50, netAssets: 800, totalAssets: 2000, employees: 100 }),
];

describe("the scope named over a run of years (JCE-460)", () => {
  it("is 連結, 単体, or both when consolidation began within the run", () => {
    const own = { revenueBasis: "提出会社単体（連結財務諸表を作成していないため）" };
    expect(scopeLabel([{}, {}]).ja).toBe("連結");
    expect(scopeLabel([own, own]).ja).toBe("単体");
    expect(scopeLabel([own, {}]).ja).toBe("連結・単体");
  });
});

describe("the employee count of a company without consolidated statements (JCE-460)", () => {
  it("is labelled 提出会社, never 連結", () => {
    const years = [
      rec("2024年3月期", "2024-03-31", {}),
      rec("2025年3月期", "2025-03-31", {}),
      rec("2026年3月期", "2026-03-31", {}),
    ];
    const label = (records: typeof years) => periodComparisons(records)[0].rows.find((r) => r.key === "employees")!.label;
    expect(label(years)).toBe("従業員数（連結）");
    expect(label(years.map((r) => ({ ...r, revenueBasis: "提出会社単体（連結財務諸表を作成していないため）" })))).toBe("従業員数（提出会社）");
  });
});

describe("periodComparisons", () => {
  it("offers every earlier year, newest base first, with periods back counted from the latest", () => {
    const options = periodComparisons(series);
    expect(options.map((o) => o.periodsBack)).toEqual([1, 2, 3]);
    expect(options[0].baseFiscalYear).toBe("2025年3月期");
    expect(options.at(-1)!.baseFiscalYear).toBe("2023年3月期");
  });

  it("computes the difference and the change rate from the two printed values", () => {
    const threeBack = periodComparisons(series).find((o) => o.periodsBack === 3)!;
    const revenue = threeBack.rows.find((r) => r.key === "revenue")!;
    expect(revenue.baseValue).toBe(800);
    expect(revenue.latestValue).toBe(1000);
    expect(revenue.diff).toBe(200);
    expect(revenue.changeRate).toBeCloseTo(0.25, 10);
    const employees = threeBack.rows.find((r) => r.key === "employees")!;
    expect(employees.diff).toBe(20);
    expect(employees.changeRate).toBeNull();
  });

  it("states a ratio's change in points, from the two computed ratios", () => {
    const threeBack = periodComparisons(series).find((o) => o.periodsBack === 3)!;
    const equity = threeBack.rows.find((r) => r.key === "equityRatio")!;
    expect(equity.baseValue).toBeCloseTo(640 / 1600, 10);
    expect(equity.latestValue).toBeCloseTo(800 / 2000, 10);
    expect(equity.diff).toBeCloseTo(0, 10);
    const margin = threeBack.rows.find((r) => r.key === "netMargin")!;
    expect(margin.baseValue).toBeCloseTo(40 / 800, 10);
    expect(margin.latestValue).toBeCloseTo(50 / 1000, 10);
    expect(margin.changeRate).toBeNull();
  });

  it("leaves every difference out when the accounting standard changed", () => {
    const changed = series.map((r, i) => (i === 0 ? rec(r.fiscalYear, r.periodEnd, { ...r, accountingStandard: "ifrs" }) : r));
    const threeBack = periodComparisons(changed).find((o) => o.periodsBack === 3)!;
    for (const row of threeBack.rows) {
      expect(row.diff).toBeNull();
      expect(row.baseValue).not.toBeNull();
      expect(row.latestValue).not.toBeNull();
    }
  });

  it("leaves only the scope-bound lines' differences out when the revenue scope changed", () => {
    const changed = series.map((r, i) => (i === 0 ? rec(r.fiscalYear, r.periodEnd, { ...r, revenueBasis: "金融事業を含む" }) : r));
    const threeBack = periodComparisons(changed).find((o) => o.periodsBack === 3)!;
    expect(threeBack.rows.find((r) => r.key === "revenue")!.diff).toBeNull();
    expect(threeBack.rows.find((r) => r.key === "netIncome")!.diff).toBeNull();
    expect(threeBack.rows.find((r) => r.key === "netMargin")!.diff).toBeNull();
    expect(threeBack.rows.find((r) => r.key === "totalAssets")!.diff).toBe(400);
    expect(threeBack.rows.find((r) => r.key === "equityRatio")!.diff).toBeCloseTo(0, 10);
  });

  it("gives the difference but no change rate on a non-positive base (a loss turning to profit is not a percentage)", () => {
    const loss = [
      rec("2024年3月期", "2024-03-31", { revenue: 900, profit: -50 }),
      rec("2025年3月期", "2025-03-31", { revenue: 950 }),
      rec("2026年3月期", "2026-03-31", { revenue: 1000, profit: 100 }),
    ];
    const twoBack = periodComparisons(loss).find((o) => o.periodsBack === 2)!;
    const profit = twoBack.rows.find((r) => r.key === "profit")!;
    expect(profit.diff).toBe(150);
    expect(profit.changeRate).toBeNull();
  });

  it("is empty under three records — two years are the first chapter's year-on-year already", () => {
    expect(periodComparisons(series.slice(0, 2))).toEqual([]);
    expect(periodComparisons([])).toEqual([]);
  });

  it("reaches the measured share of released companies (JCE-205: 3,544 of 3,673 released at writing)", () => {
    const released = companies.filter(isReleased);
    const shown = released.filter((c) => periodComparisons(c.financials).length > 0);
    expect(shown.length).toBeGreaterThanOrEqual(2000);
    expect(shown.length).toBeLessThanOrEqual(released.length);
  });
});
