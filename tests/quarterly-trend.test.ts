import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { quarterlyTrend } from "../src/lib/quarterly";
import type { Company } from "../src/types/company";

const quarter = (fyEnd: string, quarter: 1 | 3, revenue: number | null, netIncome: number | null, consolidated = true) => ({
  fiscalYearEnd: fyEnd, fiscalYear: "", quarter, revenue, operatingIncome: null, netIncome,
  accountingStandard: "jgaap" as const, consolidated, disclosedAt: "2026-08-05", sourceIds: [`q-${fyEnd}-${quarter}`],
});
const half = (periodEnd: string, revenue: number | null, netIncome: number | null) => ({ periodEnd, revenue, netIncome, sourceIds: ["h"] });
const year = (periodEnd: string, fiscalYear: string, revenue: number | null, netIncome: number | null) => ({
  periodEnd, fiscalYear, revenue, revenueLabel: "売上高", netIncome, sourceIds: ["y"],
});
const company = (extra: Partial<Company>) => ({ financials: [], interimFinancials: [], quarterlyEarnings: [], ...extra }) as unknown as Company;

describe("quarterlyTrend (JCE-184)", () => {
  it("differences the cumulative totals into standalone quarters and sums back to the full year", () => {
    // A March year-end chain whose cumulatives are known: Q1 80, half 160, Q3 250, full year 347.
    const v = quarterlyTrend(
      company({
        quarterlyEarnings: [quarter("2026-03-31", 1, 80, 4), quarter("2026-03-31", 3, 250, 12), quarter("2027-03-31", 1, 90, 5)],
        interimFinancials: [half("2025-09-30", 160, 8), half("2026-09-30", 176, 9)] as never,
        financials: [year("2026-03-31", "2026年3月期", 347, 15)] as never,
      }),
    )!;
    // The completed year differences into four quarters, then the year in progress adds Q1 and Q2 (176 − 90).
    expect(v.points.map((p) => [p.fiscalYear, p.quarter, p.revenue, p.netIncome])).toEqual([
      ["2026年3月期", 1, 80, 4],
      ["2026年3月期", 2, 80, 4],
      ["2026年3月期", 3, 90, 4],
      ["2026年3月期", 4, 97, 3],
      ["2027年3月期", 1, 90, 5],
      ["2027年3月期", 2, 86, 4],
    ]);
    // The four standalone quarters of a completed year sum back to its printed full year.
    const full = quarterlyTrend(
      company({
        quarterlyEarnings: [quarter("2026-03-31", 1, 80, 4), quarter("2026-03-31", 3, 250, 12)],
        interimFinancials: [half("2025-09-30", 160, 8)] as never,
        financials: [year("2026-03-31", "2026年3月期", 347, 15)] as never,
      }),
    )!;
    expect(full.points.reduce((s, p) => s + p.revenue, 0)).toBe(347);
    expect(full.points.reduce((s, p) => s + (p.netIncome ?? 0), 0)).toBe(15);
    expect(full.revenueLabel).toBe("売上高");
  });

  it("matches the stored cumulatives of a real entry (ABEJA, checked by hand)", () => {
    const abeja = JSON.parse(readFileSync("src/data/companies/abeja.json", "utf8")) as Company;
    const v = quarterlyTrend(abeja)!;
    expect(v.points).toHaveLength(8);
    expect(v.points.map((p) => [p.fiscalYear, p.quarter, p.revenue])).toEqual([
      ["2025年8月期", 1, 768000000],
      ["2025年8月期", 2, 1039951000], // 中間期 1,807,951,000 − 第1四半期 768,000,000
      ["2025年8月期", 3, 885049000],
      ["2025年8月期", 4, 892409000],
      ["2026年8月期", 1, 1199000000],
      ["2026年8月期", 2, 1152178000],
      ["2026年8月期", 3, 1017822000],
      ["2026年8月期", 4, 1208759000], // 通期 4,577,759,000 − 第3四半期累計 3,369,000,000
    ]);
    const fy2025 = v.points.filter((p) => p.fiscalYear === "2025年8月期");
    expect(fy2025.reduce((s, p) => s + p.revenue, 0)).toBe(3585409000);
    expect(fy2025.reduce((s, p) => s + (p.netIncome ?? 0), 0)).toBe(448268000);
    expect(v.points.at(-1)).toMatchObject({ quarterEnd: "2026-08-31", netIncome: 352905000 });
  });

  it("keeps a quarter's revenue when its net income cannot be differenced", () => {
    // JCE-049 keeps some EDINET DB quarters without net income; the bar stands, the point does not.
    const v = quarterlyTrend(
      company({
        quarterlyEarnings: [quarter("2026-03-31", 1, 80, null), quarter("2026-03-31", 3, 250, null)],
        interimFinancials: [half("2025-09-30", 160, null)] as never,
        financials: [year("2026-03-31", "2026年3月期", 347, null)] as never,
      }),
    )!;
    expect(v.points.map((p) => p.revenue)).toEqual([80, 80, 90, 97]);
    expect(v.points.every((p) => p.netIncome === null)).toBe(true);
  });

  it("is absent without a run of four standalone quarters", () => {
    expect(quarterlyTrend(company({}))).toBeNull();
    // Q1s alone: each year contributes one standalone quarter, never four in a row.
    expect(
      quarterlyTrend(
        company({
          quarterlyEarnings: [quarter("2025-03-31", 1, 70, 3), quarter("2026-03-31", 1, 80, 4), quarter("2027-03-31", 1, 90, 5)],
          financials: [year("2025-03-31", "2025年3月期", 300, 10), year("2026-03-31", "2026年3月期", 347, 15)] as never,
        }),
      ),
    ).toBeNull();
  });

  it("refuses to difference across a mixed consolidated basis", () => {
    const mixed = quarterlyTrend(
      company({
        quarterlyEarnings: [quarter("2026-03-31", 1, 80, 4, true), quarter("2026-03-31", 3, 250, 12, false)],
        interimFinancials: [half("2025-09-30", 160, 8)] as never,
        financials: [year("2026-03-31", "2026年3月期", 347, 15)] as never,
      }),
    );
    expect(mixed).toBeNull();
  });

  it("cuts a fiscal year off where a differenced revenue goes negative", () => {
    // Q3 cumulative below the half (a restatement artefact): the year's later differences share that
    // cumulative, so Q4 is cut too and the remaining run is too short to chart.
    const v = quarterlyTrend(
      company({
        quarterlyEarnings: [quarter("2026-03-31", 1, 80, 4), quarter("2026-03-31", 3, 150, 12), quarter("2027-03-31", 1, 90, 5), quarter("2027-03-31", 3, 260, 13)],
        interimFinancials: [half("2025-09-30", 160, 8), half("2026-09-30", 176, 9)] as never,
        financials: [year("2026-03-31", "2026年3月期", 347, 15)] as never,
      }),
    );
    expect(v).toBeNull();
  });

  it("caps the series at the latest eight quarters", () => {
    const quarters = [];
    const halves = [];
    const years = [];
    for (const fy of [2024, 2025, 2026]) {
      quarters.push(quarter(`${fy}-03-31`, 1, 100, 10), quarter(`${fy}-03-31`, 3, 300, 30));
      halves.push(half(`${fy - 1}-09-30`, 200, 20));
      years.push(year(`${fy}-03-31`, `${fy}年3月期`, 400, 40));
    }
    const v = quarterlyTrend(company({ quarterlyEarnings: quarters, interimFinancials: halves as never, financials: years as never }))!;
    expect(v.points).toHaveLength(8);
    expect(v.points[0]).toMatchObject({ fiscalYear: "2025年3月期", quarter: 1 });
    expect(v.points.every((p) => p.revenue === 100)).toBe(true);
  });
});
