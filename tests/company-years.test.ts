import { describe, expect, it } from "vitest";
import { indicators } from "../src/data/indicators";
import { CYCLES, cyclesFor } from "../src/lib/business-cycles";
import { companyYearRows } from "../src/lib/company-year-rows";
import { COMPANY_YEAR_SHARDS, companyYearShardOf, MIN_YEAR_PAIRS, readPairs, yearPairs, type CompanyYear } from "../src/lib/company-years";
import { companyRepository } from "../src/lib/repositories";
import { shiftMonths, type Series } from "../src/lib/series-math";
import { UI_DICTIONARY_EN } from "../src/lib/ui-dictionary-en";

/** JCE-442: a company's printed years beside an economic indicator. */
const rising: Series = { frequency: "monthly", unit: "指数", points: Array.from({ length: 48 }, (_, i) => ({ date: shiftMonths("2020-04-01", i), value: 100 + 10 * Math.floor(i / 12) })) };
const year = (end: string, revenue: number | null, same = true): CompanyYear => ({ end, revenue, profit: 10, netIncome: 5, ...(same ? { same: true as const } : {}) });

describe("a company beside an indicator", () => {
  it("averages the indicator over the company's own fiscal year", () => {
    const pairs = yearPairs({ margins: true, years: [year("2021-03", 100, false), year("2022-03", 120), year("2023-03", 90)] }, rising, "revenue", 0);
    expect(pairs).toEqual([
      { end: "2022-03", indicator: expect.closeTo(10), company: expect.closeTo(20) },
      { end: "2023-03", indicator: expect.closeTo((120 / 110 - 1) * 100), company: expect.closeTo(-25) },
    ]);
    // Twelve months earlier the first pair has no year before it to compare with.
    expect(yearPairs({ margins: true, years: [year("2021-03", 100, false), year("2022-03", 120), year("2023-03", 90)] }, rising, "revenue", 12).map((p) => p.end)).toEqual(["2023-03"]);
  });

  it("computes nothing across a break, from a missing figure, or a margin of a bank's top line", () => {
    expect(yearPairs({ margins: true, years: [year("2021-03", 100, false), year("2022-03", 120, false)] }, rising, "revenue", 0)).toEqual([]);
    expect(yearPairs({ margins: true, years: [year("2021-03", null, false), year("2022-03", 120)] }, rising, "revenue", 0)).toEqual([]);
    expect(yearPairs({ margins: false, years: [year("2021-03", 100, false), year("2022-03", 120)] }, rising, "net-margin", 0)).toEqual([]);
  });

  it("uses a quarterly series only where the year ends with a quarter", () => {
    const quarterly: Series = { frequency: "quarterly", unit: "指数", points: Array.from({ length: 16 }, (_, i) => ({ date: shiftMonths("2020-04-01", i * 3), value: 100 + i })) };
    const of = (month: string) => yearPairs({ margins: true, years: [year(`2022-${month}`, 100, false), year(`2023-${month}`, 110)] }, quarterly, "revenue", 0);
    expect(of("03")).toHaveLength(1);
    expect(of("02")).toHaveLength(0);
  });

  it("gives no coefficient on fewer than ten years", () => {
    const rows = Array.from({ length: MIN_YEAR_PAIRS }, (_, i) => ({ end: `${2010 + i}-03`, indicator: i % 3, company: (i * 7) % 5 }));
    expect(readPairs(rows)).not.toBeNull();
    expect(readPairs(rows.slice(1))).toBeNull();
  });

  it("puts every company with enough years in one shard, with only comparable years marked", async () => {
    const companies = await companyRepository.list();
    const rows = companyYearRows(companies);
    expect(rows.length).toBeGreaterThan(3000);
    const sizes = new Array<number>(COMPANY_YEAR_SHARDS).fill(0);
    for (const r of rows) {
      sizes[companyYearShardOf(r.id)]! += 1;
      expect(r.years[0]!.same, r.id).toBeUndefined();
    }
    expect(Math.min(...sizes)).toBeGreaterThan(0);
    expect(Math.max(...sizes)).toBeLessThan((rows.length / COMPANY_YEAR_SHARDS) * 2);
  });
});

describe("the long indicators", () => {
  it("name every series, unit and source in English", () => {
    for (const i of indicators) for (const text of [i.name, i.unit, i.source.name]) expect(UI_DICTIONARY_EN[text], text).toBeTruthy();
  });

  it("start in 2000 or where the publisher's series does, never before", () => {
    for (const i of indicators) expect(i.observations[0]!.date >= "2000-01-01", i.id).toBe(true);
    for (const id of ["japan-cpi", "japan-real-gdp", "usd-jpy", "us-cpi", "japan-business-conditions-coincident"]) expect(indicators.find((i) => i.id === id)!.observations[0]!.date, id).toBe("2000-01-01");
  });

  it("shade only dated recessions, in order, and none for a world series", () => {
    for (const list of Object.values(CYCLES)) list.forEach((c, i) => { expect(c.peak < c.trough).toBe(true); if (i > 0) expect(list[i - 1]!.trough < c.peak).toBe(true); });
    expect(cyclesFor("us-cpi")).toBe(CYCLES.us);
    expect(cyclesFor("usd-jpy")).toBe(CYCLES.japan);
    expect(cyclesFor("oecd-leading-g7")).toEqual([]);
  });
});
