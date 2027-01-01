import { describe, expect, it } from "vitest";
import { companies } from "../src/data/companies";
import { readPercent, valuation, weightedCost, type Assumptions } from "../src/lib/valuation";
import { valuationBasis } from "../src/lib/valuation-basis";

const FLAT: Assumptions = { growth: 0, margin: 0.1, tax: 0.3, depreciation: 0.03, capex: 0.05, workingCapital: 0.2, discount: 0.1, terminal: 0 };

describe("事業価値の試算 (JCE-472)", () => {
  it("equals a perpetuity when nothing grows: 5 a year at 10% is 50", () => {
    const v = valuation(100, FLAT);
    if (!("value" in v)) throw new Error("should compute");
    expect(v.years.map((y) => y.cashFlow)).toEqual([5, 5, 5, 5, 5].map((n) => expect.closeTo(n, 10)));
    expect(v.value).toBeCloseTo(50, 10);
    expect(v.explicit).toBeCloseTo(18.95393, 5); // 5 × (1 − 1.1⁻⁵) ÷ 0.1
  });

  it("matches a case worked by hand with growth", () => {
    const v = valuation(100, { ...FLAT, growth: 0.1, terminal: 0.02 });
    if (!("value" in v)) throw new Error("should compute");
    // Year 1: 110 × 10% = 11, less 3.3 tax = 7.7; + 3.3 − 5.5 − (10 × 20% = 2) = 3.5. Each later year is 10% larger, which
    // the 10% discount takes back: five times 3.5 ÷ 1.1.
    expect(v.years[0]!.cashFlow).toBeCloseTo(3.5, 10);
    expect(v.explicit).toBeCloseTo((5 * 3.5) / 1.1, 10);
    // Year 6 at 2%: revenue 161.051 × 1.02 = 164.27202; 5% of it is 8.213601, less 20% of the 3.22102 increase = 7.569397.
    expect(v.terminal).toBeCloseTo(7.569397 / 0.08 / 1.61051, 5);
  });

  it("does not compute without an input, and names it: a blank is not zero", () => {
    expect(valuation(100, { ...FLAT, discount: null, workingCapital: null })).toEqual({ missing: ["workingCapital", "discount"] });
    expect("value" in valuation(100, { ...FLAT, workingCapital: 0 })).toBe(true);
  });

  it("refuses a discount rate at or under the terminal growth, and a business that never earns cash", () => {
    expect(valuation(100, { ...FLAT, discount: 0.02, terminal: 0.02 })).toEqual({ refused: "rate" });
    expect(valuation(100, { ...FLAT, discount: 0.01, terminal: 0.02 })).toEqual({ refused: "rate" });
    expect(valuation(100, { ...FLAT, discount: 0, terminal: -0.02 })).toEqual({ refused: "rate" });
    expect(valuation(100, { ...FLAT, margin: -0.1 })).toEqual({ refused: "terminal-flow" });
  });

  it("gives a loss no tax refund", () => {
    const v = valuation(100, { ...FLAT, margin: -0.01, depreciation: 0.1, capex: 0.05 });
    expect("value" in v && v.years[0]!.afterTax).toBeCloseTo(-1, 10);
  });

  it("reads what a Japanese keyboard types, and nothing else", () => {
    expect(readPercent("5.2")).toBeCloseTo(0.052);
    expect(readPercent("５．２％")).toBeCloseTo(0.052);
    expect(readPercent("▲3")).toBeCloseTo(-0.03);
    expect(readPercent("−3")).toBeCloseTo(-0.03);
    for (const bad of ["", " ", "-", "abc", "1.2.3", "1e5"]) expect(readPercent(bad), bad).toBeNull();
  });

  it("averages the cost of capital only from what was typed", () => {
    expect(weightedCost(0.08, 0.6, 0.01)).toBeCloseTo(0.052);
    expect(weightedCost(0.08, 1, null)).toBe(0.08);
    expect(weightedCost(0.08, 0.6, null)).toBeNull();
    expect(weightedCost(0.08, 1.2, 0.01)).toBeNull();
  });

  it("starts from printed years only, and never sets a discount rate itself", () => {
    const all = companies.flatMap((c) => { const b = valuationBasis(c); return typeof b !== "string" ? [{ c, b }] : []; });
    expect(all.length).toBeGreaterThan(2500);
    for (const { c, b } of all) {
      expect(b.years.length, c.id).toBe(5);
      expect(b.years[0]!.growth, c.id).toBeNull();
      for (const r of [b.growth, b.margin]) expect(r.low <= r.base && r.base <= r.high, c.id).toBe(true);
      expect(b.revenue, c.id).toBe([...c.financialStatements!].sort((x, y) => x.periodEnd.localeCompare(y.periodEnd)).at(-1)!.incomeStatement.find((l) => l.role === "revenue")!.amount);
      expect(Object.keys(b)).not.toContain("discount");
      for (const share of [b.depreciation, b.capex]) expect(share === null || share >= 0, c.id).toBe(true);
    }
    for (const id of ["mitsubishi-ufj-financial-group", "dai-ichi-life-holdings"]) expect(valuationBasis(companies.find((c) => c.id === id)!)).toBe("financial");
  });
});
