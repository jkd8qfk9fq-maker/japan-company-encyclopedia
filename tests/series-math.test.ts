import { describe, expect, it } from "vitest";
import { correlate, isDifference, pairsOf, rolling, scanLags, shiftMonths, toQuarters, transform, yearAverage, type Point, type Series } from "../src/lib/series-math";
import { industryYearGrowth } from "../src/lib/industry-year-growth";
import type { Company } from "../src/types/company";

/** JCE-394: the arithmetic behind 「経済指標を比べる」, on series whose answers are known beforehand. */
const months = (n: number, f: (i: number) => number, start = "2016-01-01"): Point[] => Array.from({ length: n }, (_, i) => ({ date: shiftMonths(start, i), value: f(i) }));
const monthly = (points: Point[], unit = "指数"): Series => ({ frequency: "monthly", unit, points });
/** A repeatable sequence without pattern (LCG), so no test depends on luck. */
const noise = (seed: number) => { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5; };

describe("series arithmetic", () => {
  it("moves across year ends", () => {
    expect(shiftMonths("2025-11-01", 3)).toBe("2026-02-01");
    expect(shiftMonths("2025-01-01", -1)).toBe("2024-12-01");
  });

  it("takes a year on year change as a rate for an index and as a difference for a rate", () => {
    expect(transform(monthly(months(13, (i) => 100 + i)), "yoy")).toEqual([{ date: "2017-01-01", value: expect.closeTo(12) }]);
    const rate = monthly(months(13, (i) => 0.5 + i / 24), "％（月平均）");
    expect(isDifference(rate)).toBe(true);
    expect(transform(rate, "yoy")[0]!.value).toBeCloseTo(0.5);
    expect(isDifference(monthly(months(3, (i) => i - 1)))).toBe(true); // a balance that can be negative
  });

  it("leaves out what a missing month would have to be invented for", () => {
    const gap = months(24, (i) => 100 + i).filter((p) => p.date !== "2016-06-01");
    expect(transform(monthly(gap), "yoy").some((p) => p.date === "2017-06-01")).toBe(false);
    expect(transform(monthly(gap), "average3").some((p) => p.date === "2016-08-01")).toBe(false);
    expect(toQuarters(gap).map((p) => p.date)).not.toContain("2016-04-01");
    expect(yearAverage(monthly(gap), "2016-12")).toBeNull();
    expect(yearAverage(monthly(gap), "2017-06")).toBeCloseTo(111.5);
  });

  it("gives no index for a series that can be negative, and centres a z-score", () => {
    expect(transform(monthly(months(5, (i) => i - 2)), "index")).toEqual([]);
    const z = transform(monthly(months(40, (i) => i)), "zscore").map((p) => p.value);
    expect(z.reduce((a, v) => a + v, 0)).toBeCloseTo(0);
  });
});

describe("correlation", () => {
  it("refuses too few observations", () => {
    const p = months(35, (i) => i);
    expect(correlate(pairsOf(p, p), 36)).toBeNull();
  });

  it("widens the interval for series whose neighbours resemble each other", () => {
    const [r1, r2] = [noise(1), noise(2)];
    const white = correlate(pairsOf(months(120, () => r1()), months(120, () => r2())), 36)!;
    expect(white.effective).toBeGreaterThan(100);
    expect(white.low! < 0 && white.high! > 0).toBe(true);
    let [x, y] = [0, 0];
    const walk = correlate(pairsOf(months(120, () => (x += r1())), months(120, () => (y += r2()))), 36)!;
    expect(walk.effective).toBeLessThan(20);
    if (walk.low !== null) expect(walk.high! - walk.low).toBeGreaterThan(white.high! - white.low!);
  });

  it("finds a lag that is there and confirms it in the later half", () => {
    const r = noise(7);
    const base = months(130, () => r());
    const later = base.map((p) => ({ date: shiftMonths(p.date, 4), value: p.value * 2 }));
    const scan = scanLags(base, later, "monthly");
    expect(scan.chosen!.lag).toBe(4);
    expect(scan.chosen!.later).toBeCloseTo(1);
    expect(scan.all.find((l) => l.lag === 0)!.r).toBeLessThan(0.4);
    expect(scan.all).toHaveLength(25);
  });

  it("shows a chance lag failing in the later half", () => {
    const [r1, r2] = [noise(11), noise(12)];
    const { chosen } = scanLags(months(130, () => r1()), months(130, () => r2()), "monthly");
    expect(Math.abs(chosen!.earlier)).toBeGreaterThan(0.15);
    expect(Math.abs(chosen!.later)).toBeLessThan(Math.abs(chosen!.earlier));
  });

  it("dates a moving coefficient by the end of its window", () => {
    const p = months(40, (i) => (i % 5) + i / 10);
    const moving = rolling(pairsOf(p, p), 36);
    expect(moving).toHaveLength(5);
    expect(moving[0]).toEqual({ date: "2018-12-01", value: expect.closeTo(1) });
  });
});

describe("an industry's yearly growth", () => {
  const company = (id: string, revenue: [string, number][], label = "売上高") =>
    ({ id, industries: [{ industryId: "retail", primary: true }], financials: revenue.map(([periodEnd, v]) => ({ periodEnd, revenue: v, revenueLabel: periodEnd > "2024" ? label : "売上高", accountingStandard: "jgaap" })) }) as unknown as Company;
  const ends = ["2020", "2021", "2022", "2023", "2024", "2025"].map((y) => `${y}-03-31`);

  it("takes the middle of March closings that kept one measure, and needs ten of them", () => {
    const list = Array.from({ length: 11 }, (_, k) => company(`c${k}`, ends.map((e, i) => [e, 100 * (1 + k / 100) ** i])));
    expect(industryYearGrowth(list)[0]!.years.at(-1)).toEqual({ month: "2025-03", growth: 5, companies: 11 });
    expect(industryYearGrowth(list.slice(0, 9))).toEqual([]);
    const renamed = [...list.slice(0, 10), company("r", ends.map((e) => [e, 100]), "営業収益")];
    expect(industryYearGrowth(renamed)[0]!.years.find((y) => y.month === "2024-03")!.companies).toBe(10);
  });
});
