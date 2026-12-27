import { describe, expect, it } from "vitest";
import type { CompanyYears } from "../src/lib/company-years";
import { falls, fiscalYearOf, movement, yearsHeld } from "../src/lib/industry-years";

/** JCE-443: ranks, shares and recoveries, on companies whose answers are known beforehand. */
const company = (id: string, revenues: (number | null)[], breaks: number[] = []): CompanyYears => ({
  id, name: id, industry: "retail", revenueLabel: "売上高", profitLabel: null, margins: true,
  years: revenues.map((revenue, i) => ({ end: `${2020 + i}-03`, revenue, profit: null, netIncome: null, ...(i > 0 && !breaks.includes(i) ? { same: true as const } : {}) })),
});

describe("an industry over the years", () => {
  it("puts a closing in January to March in the year before", () => {
    expect([fiscalYearOf("2026-03"), fiscalYearOf("2026-04"), fiscalYearOf("2025-12")]).toEqual([2025, 2026, 2025]);
  });

  it("ranks and shares only the companies comparable across the whole span", () => {
    const rows = [company("a", [100, 110, 90]), company("b", [80, 100, 150]), company("c", [500, 500, 500], [1]), company("d", [20, null, 60])];
    const m = movement(rows, 2019, 2021);
    expect(m.rows.map((r) => [r.id, r.rankBefore, r.rankAfter])).toEqual([["b", 2, 1], ["a", 1, 2], ["d", 3, 3]]);
    expect(m.left).toBe(1);
    expect(m.leftLargest).toEqual([{ id: "c", name: "c" }]);
    expect(m.growth).toBeCloseTo(50);
    expect(m.rows.reduce((n, r) => n + r.contribution, 0)).toBeCloseTo(m.growth);
    expect(m.rows.reduce((n, r) => n + r.shareAfter, 0)).toBeCloseTo(100);
  });

  it("counts the years back to the level before a fall, and says when that is not known", () => {
    const rows = [company("quick", [100, 80, 100, 90]), company("slow", [100, 80, 90, 101]), company("not-yet", [100, 70, 75, 80]), company("broken", [100, 80, 200, 300], [2]), company("rose", [100, 120, 120, 120])];
    const result = falls(rows, 2020);
    expect(result.compared).toBe(5);
    expect(Object.fromEntries(result.rows.map((r) => [r.id, [r.back, r.known]]))).toEqual({ quick: [1, true], slow: [2, true], "not-yet": [null, true], broken: [null, false] });
  });

  it("offers the years enough companies closed in", () => {
    expect(yearsHeld(Array.from({ length: 5 }, (_, i) => company(`x${i}`, [1, i === 0 ? null : 1, 1])))).toEqual([2019, 2021]);
  });
});
