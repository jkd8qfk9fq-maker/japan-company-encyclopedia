import { describe, expect, it } from "vitest";
import { profitBridge, salesBridge, segmentChange } from "../src/lib/segment-change";
import { companies } from "../src/data/companies";
import { isReleased } from "../src/lib/release";
import type { Company, FinancialRecord } from "../src/types/company";

/**
 * The segment note's two years side by side (JCE-205). The fixture copies A&A Material's figures as printed
 * in its FY2026 filing (the probe behind tests/segment-revenue.test.ts), so the golden shares stay fixed
 * even when the registered data moves on. Suppression cases follow the analysis layer's rule: a company
 * whose two years cannot be read as one filing's pair gets nothing, never an approximation.
 */

const rec = (over: Partial<FinancialRecord> = {}): FinancialRecord =>
  ({
    fiscalYear: "2026年3月期",
    periodEnd: "2026-03-31",
    revenue: 45_700_000_000,
    revenueLabel: "売上高",
    profit: 3_600_000_000,
    profitLabel: "営業利益",
    netIncome: 2_500_000_000,
    netIncomeLabel: "親会社株主に帰属する当期純利益",
    totalAssets: 60_000_000_000,
    totalAssetsLabel: "総資産",
    netAssets: 30_000_000_000,
    netAssetsLabel: "純資産",
    employees: 1000,
    currency: "JPY",
    accountingStandard: "jgaap",
    sourceIds: ["s"],
    ...over,
  }) as FinancialRecord;

const prevRec = rec({ fiscalYear: "2025年3月期", periodEnd: "2025-03-31", revenue: 45_700_000_000 });

const fixture = (over: Partial<Company> = {}): Company =>
  ({
    id: "fixture",
    name: "フィクスチャ",
    businesses: [
      { id: "construction-materials", name: "建設・建材事業", shortName: "建設・建材" },
      { id: "industrial-products-engineering", name: "工業製品・エンジニアリング事業" },
      { id: "other", name: "その他" },
    ],
    financials: [prevRec, rec()],
    segmentRevenue: {
      fiscalYear: "2026年3月期",
      periodEnd: "2026-03-31",
      label: "外部顧客への売上高",
      items: [
        { businessId: "construction-materials", amount: 23_067_000_000 },
        { businessId: "industrial-products-engineering", amount: 22_575_000_000 },
        { businessId: "other", amount: 56_000_000 },
      ],
      previous: {
        fiscalYear: "2025年3月期",
        periodEnd: "2025-03-31",
        items: [
          { businessId: "construction-materials", amount: 18_688_000_000 },
          { businessId: "industrial-products-engineering", amount: 24_675_000_000 },
          { businessId: "other", amount: 57_000_000 },
        ],
      },
      profit: {
        label: "営業利益",
        items: [
          { businessId: "construction-materials", profit: 2_253_000_000, sales: 23_129_000_000 },
          { businessId: "industrial-products-engineering", profit: 1_323_000_000, sales: 22_653_000_000 },
          { businessId: "other", profit: 35_000_000, sales: 56_000_000 },
        ],
      },
      sourceIds: ["yuho-2026"],
    },
    ...over,
  }) as unknown as Company;

describe("segmentChange", () => {
  it("computes each business's share of both years and the share's move, from the printed amounts", () => {
    const result = segmentChange(fixture())!;
    expect(result).not.toBeNull();
    expect(result.currentTotal).toBe(45_698_000_000);
    expect(result.previousTotal).toBe(43_420_000_000);
    const construction = result.rows.find((r) => r.businessId === "construction-materials")!;
    expect(construction.currentShare).toBeCloseTo(23_067 / 45_698, 10);
    expect(construction.previousShare).toBeCloseTo(18_688 / 43_420, 10);
    expect(construction.shareChange).toBeCloseTo(23_067 / 45_698 - 18_688 / 43_420, 10);
    expect(result.oneSided).toBe(0);
    expect(result.profitLabel).toBe("営業利益");
  });

  it("carries the latest year's segment margin, and never one for the residual その他", () => {
    const result = segmentChange(fixture())!;
    const construction = result.rows.find((r) => r.businessId === "construction-materials")!;
    expect(construction.margin).toBeCloseTo(2_253 / 23_129, 10);
    const other = result.rows.find((r) => r.businessId === "other")!;
    expect(other.margin).toBeNull();
  });

  it("shows no margin change: the prior year's segment profit is not registered", () => {
    const result = segmentChange(fixture())!;
    for (const row of result.rows) expect(Object.keys(row)).not.toContain("previousMargin");
  });

  it("is absent whole when the filing prints no prior-year column", () => {
    const c = fixture();
    delete (c.segmentRevenue as { previous?: unknown }).previous;
    expect(segmentChange(c)).toBeNull();
  });

  it("is absent whole when the segment years are not the records' own pair", () => {
    const c = fixture({ financials: [prevRec, rec({ periodEnd: "2026-06-30", fiscalYear: "2026年6月期" })] });
    expect(segmentChange(c)).toBeNull();
  });

  it("is absent whole when the accounting standard changed between the two years", () => {
    const c = fixture({ financials: [rec({ fiscalYear: "2025年3月期", periodEnd: "2025-03-31", accountingStandard: "ifrs" }), rec()] });
    expect(segmentChange(c)).toBeNull();
  });

  it("is absent whole when fewer than two businesses are in both years", () => {
    const c = fixture();
    c.segmentRevenue!.previous!.items = [{ businessId: "construction-materials", amount: 18_688_000_000 }];
    expect(segmentChange(c)).toBeNull();
  });

  it("counts a business present in only one year as one-sided, in the totals but not the rows", () => {
    const c = fixture();
    c.segmentRevenue!.items.push({ businessId: "new-business", amount: 100_000_000 });
    (c.businesses as { id: string; name: string }[]).push({ id: "new-business", name: "新規事業" });
    const result = segmentChange(c)!;
    expect(result.oneSided).toBe(1);
    expect(result.rows.some((r) => r.businessId === "new-business")).toBe(false);
    expect(result.currentTotal).toBe(45_798_000_000);
  });

  it("reaches the measured share of released companies (JCE-205: 1,633 of 3,673 released at writing)", () => {
    const released = companies.filter(isReleased);
    const shown = released.filter((c) => segmentChange(c) !== null);
    const withMargin = shown.filter((c) => segmentChange(c)!.profitLabel !== null);
    // Floors, not exact counts: registration batches keep adding companies, and a fall below these
    // floors means the display conditions broke, not that the data moved.
    expect(shown.length).toBeGreaterThanOrEqual(1000);
    expect(withMargin.length).toBeGreaterThanOrEqual(850);
    expect(shown.length).toBeLessThanOrEqual(released.length);
  });
});

describe("bridges (JCE-360)", () => {
  it("closes on the printed totals for every company that has one", () => {
    let sales = 0;
    let profit = 0;
    for (const company of companies) {
      const change = company.segmentRevenue ? segmentChange(company) : null;
      const bars = [change ? salesBridge(change) : null, company.segmentRevenue ? profitBridge(company) : null];
      if (bars[0]) sales += 1;
      if (bars[1]) profit += 1;
      for (const b of bars) {
        if (!b) continue;
        for (const [i, bar] of b.entries()) if (bar.kind === "step") expect(bar.from, company.id).toBe(b[i - 1]?.to ?? 0);
        expect(b.at(-2)!.to, company.id).toBe(b.at(-1)!.value);
      }
    }
    expect(sales).toBeGreaterThan(1400);
    expect(profit).toBeGreaterThan(900);
  }, 60_000);

  it("draws no profit bridge from a 経常利益 note", () => {
    const company = companies.find((c) => c.id === "adeka")!;
    const seg = company.segmentRevenue!;
    expect(profitBridge({ ...company, segmentRevenue: { ...seg, profit: { ...seg.profit!, label: "経常利益" } } })).toBeNull();
  });
});
