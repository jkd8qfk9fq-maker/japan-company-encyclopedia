import { describe, expect, it } from "vitest";
import { estimate, fit, forMonths, gapTo, helpedOverall, outlook, regressors, relation, similarYears, yearChange, type Regressor } from "@/lib/industry-outlook";
import { industryHalves, industryYearGrowth, industryYears } from "@/lib/industry-year-growth";
import type { Series } from "@/lib/series-math";
import type { Company } from "@/types/company";

/** JCE-449: an estimate may use nothing that was not known at the time, and is shown only for what it proved to be worth. */

const monthly = (from: number, to: string, value: (year: number, month: number) => number, unit = "指数"): Series => {
  const points = [];
  for (let y = from; ; y++) for (let m = 1; m <= 12; m++) {
    const date = `${y}-${String(m).padStart(2, "0")}-01`;
    if (date > `${to}-01`) return { frequency: "monthly", unit, points };
    points.push({ date, value: value(y, m) });
  }
};
const years = (values: number[], first = 2014) => values.map((value, i) => ({ month: `${first + i}-03`, value, companies: 20 }));
const reg = (id: string, changes: number[], next: number): Regressor => ({ id, gap: 4, changes, next });

describe("the change of an indicator beside a fiscal year", () => {
  it("compares twelve-month averages: percent, or a difference for a rate", () => {
    expect(yearChange(monthly(2020, "2023-12", (y) => (y === 2020 ? 100 : 110)), "2021-12", 0)).toBeCloseTo(10);
    expect(yearChange(monthly(2020, "2023-12", (y) => (y === 2020 ? 1 : 1.5), "％"), "2021-12", 0)).toBeCloseTo(0.5);
    expect(yearChange(monthly(2020, "2023-12", () => 1), "2020-12", 0)).toBeNull();
  });
  it("reads every past year with the gap the series has today", () => {
    const s = monthly(2012, "2026-11", (y) => y);
    expect(gapTo(s, "2027-03")).toBe(4);
    expect(gapTo({ frequency: "quarterly", unit: "", points: [{ date: "2026-07-01", value: 1 }] }, "2027-03")).toBe(6);
    // 2020-03 with a gap of 4: the twelve months to 2019-11 against those to 2018-11
    const jump = monthly(2012, "2026-11", (y, m) => (y > 2019 || (y === 2019 && m === 12) ? 999 : 100));
    expect(regressors([{ id: "a", series: jump }], ["2020-03"], "2027-03")[0]!.changes).toEqual([0]);
  });
  it("leaves out a series that does not reach back to every year", () => {
    expect(regressors([{ id: "short", series: monthly(2018, "2026-11", (y) => y) }], ["2014-03", "2020-03"], "2027-03")).toEqual([]);
  });
});

describe("estimating a year", () => {
  const actual = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  it("never looks at the year itself or later: changing them changes nothing", () => {
    const x = [reg("a", actual.map((v) => v * 2), 26)];
    const later = actual.map((v, i) => (i >= 8 ? -50 : v));
    expect(estimate(actual, x, 8).value).toBeCloseTo(9);
    expect(estimate(later, x, 8).value).toBeCloseTo(9);
    const changed = [reg("a", x[0]!.changes.map((v, i) => (i > 8 ? 999 : v)), 999)];
    expect(estimate(actual, changed, 8).value).toBeCloseTo(9);
  });
  it("averages every indicator's own answer, and the parts add up to the way from the average", () => {
    const x = [reg("a", actual.map((v) => v * 2), 26), reg("b", [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0], 1)];
    const e = estimate(actual, x, 12);
    expect(e.parts).toHaveLength(2);
    expect(e.average + e.parts.reduce((a, p) => a + p.push, 0) / 2).toBeCloseTo(e.value);
  });
  it("shows the plain average where the indicators did not help, there or over all industries", () => {
    const good = outlook(years(actual), [reg("a", actual.map((v) => v * 2), 26)])!;
    expect(good.helped).toBe(true);
    expect(good.next).toBeCloseTo(13);
    expect(good.tests).toHaveLength(5);
    const flat = [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 6];
    const bad = outlook(years(flat), [reg("noise", [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8], 9)])!;
    expect(bad.helped).toBe(false);
    expect(bad.next).toBeCloseTo(flat.reduce((a, v) => a + v, 0) / 12);
    expect(outlook(years(actual), [reg("a", actual.map((v) => v * 2), 26)], false)!.next).toBeCloseTo(6.5);
    expect(helpedOverall([good])).toBe(true);
    expect(helpedOverall([bad])).toBe(false);
  });
  it("gives nothing on too few years or no indicator", () => {
    expect(outlook(years(actual.slice(0, 11)), [reg("a", actual, 1)])).toBeNull();
    expect(outlook(years(actual), [])).toBeNull();
  });
});

describe("relations and similar years", () => {
  it("gives the slope with an interval that widens with the scatter", () => {
    const x = [1, 2, 3, 4, 5, 6];
    expect(fit(x, x.map((v) => 2 * v + 1))).toMatchObject({ n: 6 });
    const exact = relation(x, x.map((v) => 2 * v + 1))!;
    expect([exact.slope, exact.low, exact.high].map((v) => Math.round(v * 1000) / 1000)).toEqual([2, 2, 2]);
    // slope 0.5, residual sum of squares 5.5 on 4 degrees of freedom, t = 2.776
    const loose = relation(x, [1, 3, 1, 4, 2, 4])!;
    const left = x.reduce((a, v, i) => a + ([1, 3, 1, 4, 2, 4][i]! - loose.intercept - loose.slope * v) ** 2, 0);
    expect(loose.high - loose.slope).toBeCloseTo(2.776 * Math.sqrt(left / 4 / 17.5));
    expect(relation([1, 2, 3], [1, 2, 3])).toBeNull();
  });
  it("finds the year whose changes were closest, each indicator by its own spread", () => {
    expect(similarYears(["2024-03", "2025-03", "2026-03"], [reg("a", [0, 10, 20], 19), reg("b", [0.1, 0.2, 0.3], 0.3)])[0]!.month).toBe("2026-03");
    expect(forMonths([reg("a", [1, 2, 3], 4)], ["2024-03", "2025-03", "2026-03"], ["2025-03", "2026-03"])[0]!.changes).toEqual([2, 3]);
  });
});

describe("the middle company of an industry", () => {
  const year = (y: number, revenue: number, profit: number | null, extra = {}) => ({ periodEnd: `${y}-03-31`, revenue, profit, revenueLabel: "売上高", profitLabel: "経常利益", accountingStandard: "jgaap", ...extra });
  const company = (i: number, last = {}) => ({
    id: `c${i}`, industries: [{ industryId: "machinery", primary: true }],
    financials: [2021, 2022, 2023, 2024, 2025, 2026].map((y, k) => year(y, 100 * 1.1 ** k, 10 * 1.1 ** k + (k === 5 ? 1.61051 * i : 0), k === 5 ? last : {})),
    interimFinancials: [{ ...year(2025, 50, 5), periodStart: "2025-04-01", periodEnd: "2025-09-30" }, { ...year(2026, 60, 9), periodStart: "2026-04-01", periodEnd: "2026-09-30" }],
  }) as unknown as Company;
  const ten = Array.from({ length: 11 }, (_, i) => company(i));
  it("is unchanged for revenue, and adds the change of the margin in points", () => {
    expect(industryYearGrowth(ten)[0]!.years.at(-1)).toEqual({ month: "2026-03", growth: 10, companies: 11 });
    expect(industryYears(ten, "margin")[0]!.years.at(-1)).toEqual({ month: "2026-03", value: 5, companies: 11 });
  });
  it("leaves out a company whose row or standard changed, and an industry with fewer than ten left", () => {
    const changed = ten.map((c, i) => (i < 2 ? company(i, { revenueLabel: "売上収益" }) : c));
    expect(industryYears(changed, "revenue")).toEqual([]);
  });
  it("reads the first half of the coming year against the half a year before", () => {
    expect(industryHalves(ten, "2027-03", "revenue").get("machinery")).toEqual({ value: 20, companies: 11 });
    expect(industryHalves(ten, "2027-03", "margin").get("machinery")).toEqual({ value: 5, companies: 11 });
    expect(industryHalves(ten, "2028-03", "revenue").size).toBe(0);
  });
});
