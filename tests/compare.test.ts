import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { companies as allCompanies } from "@/data/companies";
import { barShares, COMPARE_LIMITS, COMPARE_MAX, compareHref, parseIds, visibleCompareMetrics, type CompareRow } from "@/lib/compare";
import { buildCompareIndex, compareRow } from "@/lib/compare-index";
import { isReleased } from "@/lib/release";
import { companyRepository } from "@/lib/repositories";
import type { Company } from "@/types/company";

/** 見比べ (JCE-061): facts side by side, from the figures each company page already shows. */

describe("the address", () => {
  it("reads distinct well-formed ids, in order, at most COMPARE_MAX", () => {
    expect(parseIds("toyota,honda,toyota,,Bad_Id,nissan,mazda,subaru,suzuki")).toEqual(["toyota", "honda", "nissan", "mazda", "subaru"]);
    expect(parseIds(null)).toEqual([]);
    expect(parseIds("../etc,<script>")).toEqual([]);
  });
  it("round-trips through compareHref", () => {
    expect(parseIds(new URL(compareHref(["toyota", "honda"]), "https://x").searchParams.get("ids"))).toEqual(["toyota", "honda"]);
    expect(compareHref([])).toBe("/compare");
  });
  it("lets anyone line up two and a registered reader five (operator decision 2026-12-25, JCE-391)", () => {
    expect(COMPARE_LIMITS).toEqual({ guest: 2, registered: 5 });
    expect(COMPARE_MAX).toBe(5);
  });
});

describe("barShares", () => {
  it("scales by the largest absolute value, draws a loss by its size, and no bar for a missing figure", () => {
    expect(barShares([100, -50, null])).toEqual([1, 0.5, null]);
    expect(barShares([0, 0])).toEqual([0, 0]);
    expect(barShares([null])).toEqual([null]);
  });
});

describe("compareRow", () => {
  const fin = (y: number, revenue: number | null, netIncome: number | null, sourceIds = ["y"]) => ({
    fiscalYear: `${y}年3月期`,
    periodEnd: `${y}-03-31`,
    revenue,
    revenueLabel: "売上収益",
    netIncome,
    netIncomeLabel: "親会社の所有者に帰属する当期利益",
    employees: 10,
    sourceIds,
  });
  const company = (financials: ReturnType<typeof fin>[]): Company =>
    ({
      id: "x",
      name: "X",
      industries: [{ industryId: "chemicals" }, { industryId: "automotive", primary: true }],
      businesses: [],
      sources: [{ id: "y", title: "有価証券報告書（2025年3月期）", url: "https://example.com/y.pdf" }],
      financials,
    }) as unknown as Company;
  const names = (id: string) => ({ automotive: "自動車", chemicals: "化学" })[id] ?? null;

  it("takes the latest year whatever the stored order, with the filing's labels and source", () => {
    const r = compareRow(company([fin(2025, 200, -10), fin(2021, 100, 1), fin(2022, 1, 1), fin(2023, 1, 1), fin(2024, 1, 1)]), names);
    expect(r).toMatchObject({
      industry: "自動車",
      fiscalYear: "2025年3月期",
      revenue: 200,
      revenueLabel: "売上収益",
      netIncome: -10,
      netMargin: -5,
      growth5y: 2,
      growthFrom: "2021年3月期",
      overseas: null,
      source: { title: "有価証券報告書（2025年3月期）", url: "https://example.com/y.pdf" },
    });
  });
  it("leaves out what is not printed: no growth under five years, no source that does not resolve", () => {
    const r = compareRow(company([fin(2025, null, 5, ["missing"])]), names);
    expect(r).toMatchObject({ revenue: null, netMargin: null, growth5y: null, growthFrom: null, source: null });
  });
});

describe("the published index", async () => {
  const released = await companyRepository.list();
  const index = buildCompareIndex(released, () => null, "2026-11-17");
  const byId = new Map(index.rows.map((r) => [r.id, r]));

  it("has one row per released company and none for an unreleased one", () => {
    expect(index.rows).toHaveLength(allCompanies.filter(isReleased).length);
    expect(allCompanies.filter((c) => !isReleased(c)).some((c) => byId.has(c.id))).toBe(false);
  });

  it("holds no stock-market figure (invariant 4)", () => {
    const keys = [
      "id", "name", "industry", "fiscalYear", "revenue", "revenueLabel", "netIncome", "netIncomeLabel", "netMargin",
      "growth5y", "growthFrom", "overseas", "employees", "salary", "tenure", "tenureYears", "tenureMonths",
      "age", "ageYears", "ageMonths", "femaleManagerRatio", "maleChildcareLeaveRatio", "genderWageGapRatio",
      "parentEmployees", "parentRatio", "revenuePerEmployee", "netIncomePerEmployee", "operatingIncome",
      "operatingIncomeLabel", "operatingMargin", "operatingCashFlow", "freeCashFlow", "equityRatio",
      "netAssetsLabel", "dividendPerShare", "rdRatio", "source",
    ].sort();
    // overseasAbsence (JCE-351) is there only for a company whose filing prints no regional sales: the reason, not a figure.
    // months (JCE-378) is the length of a fiscal year that is not twelve months.
    expect(index.rows.every((r) => JSON.stringify(Object.keys(r).filter((k) => k !== "overseasAbsence" && k !== "months").sort()) === JSON.stringify(keys))).toBe(true);
    expect(index.rows.every((r) => r.months === undefined || (Number.isInteger(r.months) && r.months >= 0 && r.months <= 18 && r.months !== 12))).toBe(true);
  });

  // The example in the PR: three automakers, each figure checked against the data file read directly.
  it.each(["toyota", "honda", "nissan"])("%s matches its data file", (id) => {
    type Raw = { financials: { periodEnd: string; fiscalYear: string; revenue: number | null; netIncome: number | null; employees: number | null; sourceIds: string[] }[]; sources: { id: string; url: string }[] };
    const raw: Raw = JSON.parse(readFileSync(`src/data/companies/${id}.json`, "utf8"));
    const years = [...raw.financials].sort((a, b) => (a.periodEnd < b.periodEnd ? -1 : 1));
    const latest = years.at(-1)!;
    const row = byId.get(id)!;
    expect(row).toBeDefined();
    expect(row.fiscalYear).toBe(latest.fiscalYear);
    expect(row.revenue).toBe(latest.revenue);
    expect(row.netIncome).toBe(latest.netIncome);
    expect(row.employees).toBe(latest.employees);
    expect(row.netMargin).toBe(Math.round((latest.netIncome! / latest.revenue!) * 1000) / 10);
    expect(row.growth5y).toBe(Math.round((latest.revenue! / years.at(-5)!.revenue!) * 100) / 100);
    expect(row.source?.url).toBe(raw.sources.find((s) => s.id === latest.sourceIds[0])!.url);
  });
});

describe("modes (JCE-260)", () => {
  const row = (patch: Partial<CompareRow>): CompareRow =>
    ({
      id: "x", name: "X", industry: null, fiscalYear: null, revenue: null, revenueLabel: null,
      netIncome: null, netIncomeLabel: null, netMargin: null, growth5y: null, growthFrom: null,
      overseas: null, employees: null, salary: null, tenure: null, tenureYears: null, tenureMonths: null,
      age: null, ageYears: null, ageMonths: null, femaleManagerRatio: null, maleChildcareLeaveRatio: null,
      genderWageGapRatio: null,
      parentEmployees: null, parentRatio: null, revenuePerEmployee: null, netIncomePerEmployee: null,
      operatingIncome: null, operatingIncomeLabel: null, operatingMargin: null, operatingCashFlow: null,
      freeCashFlow: null, equityRatio: null, netAssetsLabel: null, dividendPerShare: null, rdRatio: null, source: null,
      ...patch,
    }) as CompareRow;

  it("orders each mode's figures by purpose, scale paired with efficiency", () => {
    expect(visibleCompareMetrics("general", [row({}), row({})])).toEqual([
      "revenue", "netIncome", "netMargin", "growth5y", "employees", "overseas",
    ]);
    // 平均年齢・人的資本開示の各比率（JCE-261）は全社に印字があるときだけ行が出る。
    expect(visibleCompareMetrics("job", [row({}), row({})])).toEqual([
      "salary", "tenure", "parentEmployees", "employees", "parentRatio",
      "revenuePerEmployee", "netIncomePerEmployee", "revenue", "netMargin",
    ]);
    const hc = row({ age: 40.5, femaleManagerRatio: 3.9, maleChildcareLeaveRatio: 79, genderWageGapRatio: 67 });
    expect(visibleCompareMetrics("job", [hc, hc])).toEqual([
      "salary", "age", "tenure", "femaleManagerRatio", "maleChildcareLeaveRatio", "genderWageGapRatio",
      "parentEmployees", "employees", "parentRatio", "revenuePerEmployee", "netIncomePerEmployee",
      "revenue", "netMargin",
    ]);
    expect(visibleCompareMetrics("job", [hc, row({ age: 41 })])).not.toContain("femaleManagerRatio");
    // 研究開発費率（JCE-307）も全社に印字があるときだけ行が出る。
    expect(visibleCompareMetrics("job", [row({ rdRatio: 4.2 }), row({ rdRatio: 1.1 })])).toContain("rdRatio");
    expect(visibleCompareMetrics("job", [row({ rdRatio: 4.2 }), row({})])).not.toContain("rdRatio");
  });

  it("shows 営業利益・営業CF and their derivatives only when every compared company has them", () => {
    const full = row({ operatingIncome: 10, operatingMargin: 5, operatingCashFlow: 8, freeCashFlow: 3 });
    expect(visibleCompareMetrics("investor", [full, full])).toEqual([
      "revenue", "operatingIncome", "operatingMargin", "netIncome", "netMargin",
      "operatingCashFlow", "freeCashFlow", "equityRatio", "dividendPerShare",
    ]);
    // One company without the detailed statements: those four rows leave whole, the rest stays.
    expect(visibleCompareMetrics("investor", [full, row({})])).toEqual([
      "revenue", "netIncome", "netMargin", "equityRatio", "dividendPerShare",
    ]);
    // 営業利益 present everywhere but 営業CF missing somewhere: only the CF rows leave.
    expect(visibleCompareMetrics("investor", [full, row({ operatingIncome: 1, operatingMargin: 1 })])).toEqual([
      "revenue", "operatingIncome", "operatingMargin", "netIncome", "netMargin", "equityRatio", "dividendPerShare",
    ]);
  });

  it("reads workforce, share facts and the latest year's statements into the row, computing with formulas", () => {
    const company = {
      id: "x",
      name: "X",
      industries: [{ industryId: "automotive", primary: true }],
      businesses: [],
      sources: [{ id: "y", title: "有価証券報告書（2025年3月期）", url: "https://example.com/y.pdf" }],
      financials: [
        {
          fiscalYear: "2025年3月期", periodEnd: "2025-03-31", revenue: 1000, revenueLabel: "売上高",
          netIncome: 100, netIncomeLabel: "親会社株主に帰属する当期純利益", employees: 50,
          totalAssets: 2000, netAssets: 1200, netAssetsLabel: "純資産額", sourceIds: ["y"],
        },
      ],
      workforce: { fiscalYear: "2025年3月期", asOf: "2025-03-31", employees: 20, averageAnnualSalary: 8_000_000, averageTenureYears: 15, averageTenureMonths: 3, sourceIds: ["y"] },
      shareFacts: { fiscalYear: "2025年3月期", asOf: "2025-03-31", dividendPerShare: 50, issuedShares: 100, sourceIds: ["y"] },
      financialStatements: [
        {
          fiscalYear: "2025年3月期", periodEnd: "2025-03-31", accountingStandard: "jgaap", sourceIds: ["y"],
          incomeStatement: [{ role: "operating-income", label: "営業利益", amount: 200 }],
          balanceSheet: [],
          cashFlowStatement: [
            { role: "operating-cash-flow", label: "営業活動によるキャッシュ・フロー", amount: 150 },
            { role: "investing-cash-flow", label: "投資活動によるキャッシュ・フロー", amount: -60 },
          ],
        },
      ],
    } as unknown as Company;
    const r = compareRow(company, () => "自動車");
    expect(r).toMatchObject({
      salary: 8_000_000, tenureYears: 15, tenureMonths: 3, parentEmployees: 20, parentRatio: 40,
      revenuePerEmployee: 20, netIncomePerEmployee: 2, operatingIncome: 200, operatingIncomeLabel: "営業利益",
      operatingMargin: 20, operatingCashFlow: 150, freeCashFlow: 90, equityRatio: 60,
      netAssetsLabel: "純資産額", dividendPerShare: 50,
    });
    expect(r.tenure).toBeCloseTo(15.25);
  });

  it("never mixes an older year's statements into the latest year's row", () => {
    const company = {
      id: "x", name: "X", industries: [], businesses: [], sources: [],
      financials: [
        { fiscalYear: "2025年3月期", periodEnd: "2025-03-31", revenue: 1000, revenueLabel: "売上高", netIncome: 100, netIncomeLabel: "当期純利益", employees: 50, sourceIds: [] },
      ],
      financialStatements: [
        {
          fiscalYear: "2024年3月期", periodEnd: "2024-03-31", accountingStandard: "jgaap", sourceIds: [],
          incomeStatement: [{ role: "operating-income", label: "営業利益", amount: 200 }],
          balanceSheet: [],
          cashFlowStatement: [{ role: "operating-cash-flow", label: "営業活動によるキャッシュ・フロー", amount: 150 }],
        },
      ],
    } as unknown as Company;
    const r = compareRow(company, () => null);
    expect(r.operatingIncome).toBeNull();
    expect(r.operatingCashFlow).toBeNull();
    expect(r.freeCashFlow).toBeNull();
  });
});

describe("the pinned company names (JCE-308)", () => {
  it("take their offset from the site header, not a fixed top-16", () => {
    const tool = readFileSync("src/components/compare/compare-tool.tsx", "utf8");
    const header = tool.match(/<div\s+data-compare-header\s+className="([^"]*)"/);
    expect(header).not.toBeNull();
    expect(header![1]).toContain("sticky");
    expect(header![1]).not.toMatch(/\btop-/);
  });
  it("ride with the header's 1:1 scroll offset (JCE-319)", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    // Under the header while it shows, rising by exactly the hidden amount.
    expect(css).toMatch(
      /\[data-compare-header\]\s*\{[^}]*top:\s*calc\(var\(--header-height\) - var\(--bar-offset, 0px\)\)/,
    );
    // Focus revealing the header steps the names back under it.
    expect(css).toMatch(
      /html:has\(\[data-site-header\]:focus-within\) \[data-compare-header\]\s*\{\s*top:\s*var\(--header-height\)/,
    );
    // No timed slide: the bars are glued to the scroll position.
    expect(css).not.toMatch(/data-bars/);
  });
});
