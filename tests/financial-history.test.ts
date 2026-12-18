import { describe, expect, it } from "vitest";
import {
  basisChangeShortNotes,
  basisChanges,
  comparableYears,
  hasLongHistory,
  recentFinancials,
} from "../src/lib/financial-history";
import { revenueGrowth5y } from "../src/lib/industry-figures";
import { periodComparisons } from "../src/lib/period-change";
import type { Company, FinancialRecord } from "../src/types/company";

/**
 * JCE-283: older years registered for the long history must not move the
 * five-year displays or calculations, and a change of standard / 連結・個別 /
 * revenue scope must divide the series instead of being read across.
 */

const rec = (year: number, over: Partial<FinancialRecord> = {}): FinancialRecord =>
  ({
    fiscalYear: `${year}年3月期`,
    periodEnd: `${year}-03-31`,
    revenue: year * 1000,
    revenueLabel: "売上高",
    profit: 100,
    profitLabel: "経常利益",
    netIncome: 50,
    netIncomeLabel: "当期純利益",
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

// Ten years, 2017–2026: the first five under 日本基準・個別, then IFRS・連結 from 2022.
const tenYears: FinancialRecord[] = Array.from({ length: 10 }, (_, i) => {
  const year = 2017 + i;
  return year < 2022
    ? rec(year, { consolidated: false })
    : rec(year, { accountingStandard: "ifrs", revenueLabel: "売上収益", profitLabel: "税引前利益" });
});

describe("financial history windows", () => {
  it("keeps the five-year window on the latest five of ten", () => {
    expect(hasLongHistory(tenYears)).toBe(true);
    expect(hasLongHistory(tenYears.slice(-5))).toBe(false);
    expect(recentFinancials(tenYears).map((r) => r.fiscalYear)).toEqual([
      "2022年3月期",
      "2023年3月期",
      "2024年3月期",
      "2025年3月期",
      "2026年3月期",
    ]);
  });

  it("computes 5期の伸び from the latest five, not from the oldest registered year", () => {
    const company = { financials: tenYears } as Company;
    // 2026 revenue ÷ 2022 revenue, not ÷ 2017.
    expect(revenueGrowth5y(company)).toBeCloseTo(2026000 / 2022000, 10);
  });
});

describe("basis changes", () => {
  it("marks the year the standard and the perimeter change, with both stated", () => {
    const changes = basisChanges(tenYears);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.fiscalYear).toBe("2022年3月期");
    expect(changes[0]!.notes.join("")).toContain("日本基準から国際会計基準（IFRS）");
    expect(changes[0]!.notes.join("")).toContain("個別から連結");
  });

  it("marks a revenue-scope change on its own", () => {
    const records = [
      rec(2024, { revenueBasis: "金融事業を含む" }),
      rec(2025, { revenueBasis: "金融事業を含まない" }),
    ];
    const changes = basisChanges(records);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.notes[0]).toContain("売上の集計範囲が変わっています");
  });

  it("treats years across a basis change as not comparable, same-basis years as comparable", () => {
    expect(comparableYears(tenYears[0]!, tenYears.at(-1)!, true)).toBe(false);
    expect(comparableYears(tenYears.at(-2)!, tenYears.at(-1)!, true)).toBe(true);
    // Scope-bound lines only: a scope change alone does not break other lines.
    const a = rec(2024, { revenueBasis: "含む" });
    const b = rec(2025, { revenueBasis: "含まない" });
    expect(comparableYears(a, b, true)).toBe(false);
    expect(comparableYears(a, b, false)).toBe(true);
  });
});

describe("short basis-change notes for the 業績の推移 chart (JCE-316)", () => {
  it("gives one ja/en pair per kind of change, at the year it first shows", () => {
    const notes = basisChangeShortNotes(tenYears);
    expect(notes).toEqual([
      { periodEnd: "2022-03-31", ja: "2022年3月期から国際会計基準（IFRS）", en: "IFRS from FY ended Mar 2022" },
      { periodEnd: "2022-03-31", ja: "2022年3月期から連結", en: "Consolidated from FY ended Mar 2022" },
    ]);
  });

  it("names a revenue-scope change and a move to 個別 on their own", () => {
    expect(basisChangeShortNotes([rec(2024, { revenueBasis: "含む" }), rec(2025, { revenueBasis: "含まない" })])).toEqual([
      { periodEnd: "2025-03-31", ja: "2025年3月期から売上の集計範囲が変更", en: "Revenue scope changed from FY ended Mar 2025" },
    ]);
    expect(basisChangeShortNotes([rec(2024), rec(2025, { consolidated: false })])).toEqual([
      { periodEnd: "2025-03-31", ja: "2025年3月期から個別", en: "Non-consolidated from FY ended Mar 2025" },
    ]);
  });

  it("is empty for one unbroken series", () => {
    expect(basisChangeShortNotes([rec(2024), rec(2025), rec(2026)])).toEqual([]);
  });
});

describe("change-point comparison over the long history", () => {
  it("offers the older years too, with no difference computed across the basis change", () => {
    const options = periodComparisons(tenYears);
    expect(options.map((o) => o.periodsBack)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const oldest = options.at(-1)!;
    expect(oldest.baseFiscalYear).toBe("2017年3月期");
    const revenue = oldest.rows.find((r) => r.key === "revenue")!;
    expect(revenue.baseValue).toBe(2017000);
    expect(revenue.diff).toBeNull();
    expect(revenue.changeRate).toBeNull();
    // Within the same basis the difference is computed as before.
    const fourBack = options.find((o) => o.periodsBack === 4)!;
    expect(fourBack.rows.find((r) => r.key === "revenue")!.diff).toBe(2026000 - 2022000);
  });
});
