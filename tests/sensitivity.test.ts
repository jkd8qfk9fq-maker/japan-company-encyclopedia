import { describe, expect, it } from "vitest";
import { companies } from "../src/data/companies";
import { companySensitivity } from "../src/lib/company-sensitivity";
import { getIndicator } from "../src/lib/indicators";
import { isDifference } from "../src/lib/series-math";
import { lineOf, sensitivity, SENSITIVITY_INDICATORS, studentP } from "../src/lib/sensitivity";
import type { YearPair } from "../src/lib/company-years";

const pairs = (x: number[], y: number[]): YearPair[] => x.map((indicator, i) => ({ end: `${2014 + i}-03`, indicator, company: y[i]! }));
// A line of slope 2 with small errors that no single year carries.
const X = [1, 4, -2, 6, 3, -5, 2, 7, -3, 5, 0, -1];
const NOISE = [0.4, -0.3, 0.2, -0.5, 0.3, 0.1, -0.2, 0.4, -0.4, 0.2, 0.1, -0.3];
const Y = X.map((v, i) => 1 + 2 * v + NOISE[i]!);

describe("a company's own relation to an indicator (JCE-470)", () => {
  it("gives the textbook slope, error, interval and p", () => {
    // x 1–5, y 2 4 5 4 5: slope 0.6, residual sum 2.4, so se = √(0.8 / 10); t = 2.1213 on 3 degrees of freedom.
    const line = lineOf([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])!;
    expect(line.slope).toBeCloseTo(0.6);
    expect(line.se).toBeCloseTo(0.28284, 4);
    expect(line.high - line.slope).toBeCloseTo(3.182 * 0.28284, 3);
    expect(line.p).toBeCloseTo(0.12403, 4);
    // The published 5% points, for an odd and an even number of degrees of freedom.
    for (const [t, df] of [[12.706, 1], [4.303, 2], [3.182, 3], [2.228, 10], [2.179, 12], [2.201, 11]] as const) expect(studentP(t, df)).toBeCloseTo(0.05, 3);
    expect(studentP(0, 7)).toBe(1);
  });

  it("passes a relation that holds throughout, in either direction", () => {
    const up = sensitivity(pairs(X, Y));
    expect("passed" in up && up.passed.slope).toBeCloseTo(2, 1);
    expect("passed" in up && up.passed.miss < up.passed.averageMiss).toBe(true);
    const down = sensitivity(pairs(X, Y.map((v) => -v)));
    expect("passed" in down && down.passed.slope).toBeCloseTo(-2, 1);
  });

  it("refuses too few years, and says how many there were", () => {
    expect(sensitivity(pairs(X.slice(0, 9), Y.slice(0, 9)))).toEqual({ failed: { test: "years", years: 9 } });
    expect(sensitivity([])).toEqual({ failed: { test: "years", years: 0 } });
  });

  it("refuses a relation that rests on one year", () => {
    const flat = [0.3, -0.2, 0.1, -0.4, 0.2, 0.4, -0.1, 0.3, -0.3, 0.1, -0.2];
    const result = sensitivity(pairs([...flat, 30], [...flat.map((_, i) => (i % 2 ? 1 : -1)), 60]));
    expect(result).toEqual({ failed: { test: "one-year", end: "2025-03" } });
  });

  it("finds next to nothing in random numbers", () => {
    let seed = 11;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5;
    const draw = () => Array.from({ length: 13 }, random);
    const passed = Array.from({ length: 2000 }, () => sensitivity(pairs(draw(), draw()))).filter((r) => "passed" in r).length;
    expect(passed / 2000).toBeLessThan(0.02);
  });

  it("guesses a year only from the years before it: later values do not move an earlier miss", () => {
    const eleven = sensitivity(pairs(X.slice(0, 11), Y.slice(0, 11)));
    const twelve = sensitivity(pairs(X, [...Y.slice(0, 11), Y[11]! + 0.5]));
    if (!("passed" in eleven) || !("passed" in twelve)) throw new Error("both should pass");
    // Years 9–11 are tried in both, 8 only in the first and 12 only in the second; the shared three have to cancel out.
    const own = (n: number) => { const f = lineOf(X.slice(0, n), Y.slice(0, n))!; return Math.abs((n === 11 ? Y[11]! + 0.5 : Y[n]!) - f.intercept - f.slope * X[n]!); };
    expect(twelve.passed.miss * 4 - eleven.passed.miss * 4).toBeCloseTo(own(11) - own(7), 10);
  });

  it("tries only indicators read as a percentage change, as the sentence on the page says", () => {
    for (const id of SENSITIVITY_INDICATORS) {
      const i = getIndicator(id)!;
      expect(isDifference({ frequency: i.frequency, unit: i.unit, points: i.observations }), id).toBe(false);
    }
  });

  it("leaves most companies without an estimate, and gives every refusal a reason", () => {
    const all = companies.flatMap((c) => companySensitivity(c) ?? []);
    const some = all.filter((s) => s.passed.length > 0).length;
    expect(some).toBeGreaterThan(0);
    expect(some / all.length).toBeLessThan(0.3);
    for (const s of all) {
      expect(s.passed.length + s.failed.length).toBe(SENSITIVITY_INDICATORS.length);
      for (const { line } of s.passed) expect(line.n >= 10 && line.low * line.high > 0 && line.p < 0.05 && line.miss < line.averageMiss).toBe(true);
    }
  });
});
