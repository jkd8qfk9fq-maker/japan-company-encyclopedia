import { describe, expect, it } from "vitest";
import { trailingYear } from "@/lib/quarterly";
import type { Company } from "@/types/company";

/** JCE-357: the latest twelve months are a sum of filed figures, and absent wherever the three do not measure one thing. */
const quarter = (fiscalYearEnd: string, q: 1 | 3, revenue: number, netIncome: number | null, extra = {}) => ({ fiscalYearEnd, quarter: q, revenue, netIncome, accountingStandard: "jgaap", consolidated: true, sourceIds: [], ...extra });
const half = (periodEnd: string, revenue: number, netIncome: number, extra = {}) => ({ periodEnd, revenue, netIncome, revenueLabel: "売上高", accountingStandard: "jgaap", sourceIds: [], ...extra });
const year = (periodEnd: string, revenue: number, netIncome: number, extra = {}) => ({ periodEnd, revenue, netIncome, revenueLabel: "売上高", accountingStandard: "jgaap", sourceIds: [], ...extra });
const years = [year("2025-03-31", 300, 10), year("2026-03-31", 347, 15)];
const halves = [half("2025-09-30", 160, 8), half("2026-09-30", 176, 9)];
const of = (extra: object) => trailingYear({ financials: years, interimFinancials: [], quarterlyEarnings: [], ...extra } as unknown as Company);

describe("trailingYear", () => {
  it("adds this year's half to last year less its half", () => {
    expect(of({ interimFinancials: halves })).toEqual({ point: "h1", end: "2026-09-30", revenue: 363, netIncome: 16, revenueLabel: "売上高" });
  });

  it("uses the latest point that is out, and drops only the line that is missing", () => {
    const t = of({ interimFinancials: halves, quarterlyEarnings: [quarter("2026-03-31", 3, 250, null), quarter("2027-03-31", 3, 270, 14)] })!;
    expect([t.point, t.end, t.revenue, t.netIncome]).toEqual(["q3", "2026-12-31", 367, null]);
  });

  it.each([
    ["no figure at the same point last year", { interimFinancials: [halves[1]] }],
    ["another accounting standard", { interimFinancials: [halves[0], half("2026-09-30", 176, 9, { accountingStandard: "ifrs" })] }],
    ["another revenue line", { interimFinancials: [halves[0], half("2026-09-30", 176, 9, { revenueLabel: "営業収益" })] }],
    ["non-consolidated against consolidated", { quarterlyEarnings: [quarter("2026-03-31", 1, 80, 4), quarter("2027-03-31", 1, 90, 5, { consolidated: false })] }],
    ["a full year of qualified scope", { interimFinancials: halves, financials: [years[0], year("2026-03-31", 347, 15, { revenueBasis: "継続事業のみ" })] }],
    ["a last year that was not twelve months", { interimFinancials: halves, financials: [year("2025-06-30", 300, 10), years[1]] }],
    ["a half above its own full year", { interimFinancials: [half("2025-09-30", 400, 8), halves[1]] }],
    ["the full year already filed", { interimFinancials: halves, financials: [...years, year("2027-03-31", 380, 20)] }],
  ])("is absent with %s", (_name, extra) => {
    expect(of(extra)).toBeNull();
  });
});
