import { describe, expect, it } from "vitest";
import { indicatorIndex } from "../src/lib/indicators";
import { buildIndustryFigures, median, revenueGrowth5y, revenueIndexSeries } from "../src/lib/industry-figures";
import type { Company, IndustryId } from "../src/types/company";

/** The industry figures are sums and ratios of printed figures: a missing figure is left out, never guessed. */

const years = (revenues: (number | null)[], netIncomes: (number | null)[] = revenues.map(() => null)) =>
  revenues.map((revenue, i) => ({
    fiscalYear: `${2022 + i}年3月期`,
    periodEnd: `${2022 + i}-03-31`,
    revenue,
    revenueLabel: "売上高",
    netIncome: netIncomes[i],
    netIncomeLabel: "当期純利益",
    employees: null,
    sourceIds: ["s"],
  }));

const company = (id: string, industry: IndustryId, financials: ReturnType<typeof years>, extra: Partial<Company> = {}): Company =>
  ({ id, name: id, industries: [{ industryId: industry, primary: true }], relatedCompanies: [], financials, ...extra }) as unknown as Company;

describe("buildIndustryFigures", () => {
  it("sums the latest year per company and counts what it had to leave out", () => {
    const data = buildIndustryFigures([
      company("a", "automotive", years([100, 110, 120, 130, 200], [null, null, null, null, 20])),
      company("b", "automotive", years([50, 50, 50, 50, 100], [null, null, null, null, null])),
      company("c", "automotive", years([null])),
    ]);
    const auto = data.industries[0];
    expect(auto.companies).toBe(3);
    expect(auto.revenue).toEqual({ total: 300, companies: 2, excluded: 1 });
    // Only "a" prints both revenue and net income, so the margin is a's alone — not 20 ÷ 300.
    expect(auto.netProfitMargin).toEqual({ value: 0.1, formula: expect.any(String), companies: 1 });
    // Five full years: a grew ×2, b ×2 → median 2. "c" has one year and is left out.
    expect(auto.revenueGrowth5y).toEqual({ value: 2, formula: expect.any(String), companies: 2 });
    expect(auto.top3Share?.value).toBe(1);
    expect(auto.ranking.map((r) => r.id)).toEqual(["a", "b"]);
    expect(auto.ranking[0]).toMatchObject({ revenue: 200, netProfitMargin: 0.1, revenueGrowth5y: 2 });
    expect(auto.overseasSalesRatio).toBeNull();
    expect(data.totals).toEqual({ companies: 3, revenue: 300, netIncome: 20, employees: 0, totalAssets: 0, lossMaking: 0, withNetIncome: 1 });
  });

  it("adds balance-sheet and headcount ratios only over companies that print both lines (JCE-047)", () => {
    const withSheet = (id: string, revenue: number, netIncome: number, totalAssets: number | null, netAssets: number | null, employees: number | null) =>
      company(id, "machinery", years([revenue], [netIncome]).map((r) => ({ ...r, totalAssets, netAssets, employees, accountingStandard: "jgaap" as const })) as unknown as ReturnType<typeof years>);
    const data = buildIndustryFigures([
      withSheet("a", 2e12, 100, 1000, 400, 1000),
      withSheet("b", 5e10, -10, 1000, 200, null),
      withSheet("c", 1e9, 5, null, 50, 10),
    ]);
    const m = data.industries[0];
    // c prints no 総資産, so its 純資産 is left out of the ratio: (400 + 200) ÷ (1000 + 1000).
    expect(m.equityRatio?.value).toBeCloseTo(0.3);
    expect(m.equityRatio?.companies).toBe(2);
    // b prints no 従業員数: (2e12 + 1e9) ÷ (1000 + 10).
    expect(m.revenuePerEmployee?.value).toBeCloseTo((2e12 + 1e9) / 1010);
    expect(m.lossMaking).toEqual({ companies: 1, of: 3 });
    expect(m.sizeBands.map((b) => [b.id, b.companies])).toEqual([["1-cho", 1], ["100-oku", 1], ["under-100-oku", 1]]);
    expect(m.standards).toEqual([{ id: "jgaap", name: "日本基準", companies: 3 }]);
    expect(m.rankingByAssets.map((r) => r.id)).toEqual(["a", "b"]);
    expect(m.revenueMedian).toBe(5e10);
  });

  it("takes the overseas ratio only from a filing with exactly one domestic region", () => {
    const regional = (items: { region: string; domestic: boolean; amount: number }[]) => ({
      fiscalYear: "2026年3月期",
      periodEnd: "2026-03-31",
      label: "売上高",
      items,
      sourceIds: ["s"],
    });
    const data = buildIndustryFigures([
      company("a", "chemicals", years([1, 1, 1, 1, 1]), { regionalRevenue: regional([{ region: "日本", domestic: true, amount: 30 }, { region: "海外", domestic: false, amount: 70 }]) } as Partial<Company>),
      company("b", "chemicals", years([1, 1, 1, 1, 1]), { regionalRevenue: regional([{ region: "東日本", domestic: true, amount: 1 }, { region: "西日本", domestic: true, amount: 1 }]) } as Partial<Company>),
    ]);
    expect(data.industries[0].overseasSalesRatio).toEqual({ value: 0.7, formula: expect.any(String), companies: 1 });
  });

  it("counts seller → buyer between industries once per pair, from either entry", () => {
    const data = buildIndustryFigures([
      company("steel", "chemicals", years([1]), { relatedCompanies: [{ companyId: "car", relationship: "customer", description: "", sourceIds: ["s"] }] } as Partial<Company>),
      company("car", "automotive", years([1]), { relatedCompanies: [{ companyId: "steel", relationship: "supplier", description: "", sourceIds: ["s"] }] } as Partial<Company>),
    ]);
    expect(data.flows).toEqual([{ from: "chemicals", to: "automotive", ties: 1 }]);
  });

  it("orders industries by revenue, largest first", () => {
    const data = buildIndustryFigures([company("a", "retail", years([5])), company("b", "food", years([9]))]);
    expect(data.industries.map((i) => i.id)).toEqual(["food", "retail"]);
  });
});

describe("revenueGrowth5y", () => {
  it("needs five years with positive revenue at both ends", () => {
    expect(revenueGrowth5y(company("a", "it", years([10, 1, 1, 1, 25])))).toBe(2.5);
    expect(revenueGrowth5y(company("a", "it", years([10, 1, 1, 25])))).toBeNull();
    expect(revenueGrowth5y(company("a", "it", years([null, 1, 1, 1, 25])))).toBeNull();
    expect(revenueGrowth5y(company("a", "it", years([-5, 1, 1, 1, 25])))).toBeNull();
  });
});

describe("median", () => {
  it("is the middle value, or the mean of the two middle values", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe("revenueIndexSeries", () => {
  const years5 = (revenues: number[]) =>
    revenues.map((revenue, i) => ({ fiscalYear: `${2022 + i}年3月期`, periodEnd: `${2022 + i}-03-31`, revenue, revenueLabel: "売上高", netIncome: null, netIncomeLabel: "当期純利益", employees: null, sourceIds: ["s"] }));
  const c = (id: string, industry: IndustryId, financials: unknown[]): Company =>
    ({ id, name: id, industries: [{ industryId: industry, primary: true }], relatedCompanies: [], financials }) as unknown as Company;

  it("adds up only the companies with five complete years, and sets the oldest year to 100", () => {
    const { all, industries } = revenueIndexSeries([
      c("a", "retail", years5([100, 110, 120, 130, 150])),
      c("b", "retail", years5([100, 100, 100, 100, 100])),
      c("short", "retail", years5([1, 2, 3]).slice(0, 3)),
    ]);
    expect(all.companies).toBe(2);
    expect(all.values.map((v) => Math.round(v * 1000) / 1000)).toEqual([100, 105, 110, 115, 125]);
    expect(all.labels).toEqual(["2022", "2023", "2024", "2025", "2026"]);
    expect(industries).toHaveLength(1);
    expect(industries[0]).toMatchObject({ id: "retail", companies: 2 });
  });

  it("gives an empty line, not a guess, when no company has five years", () => {
    const { all } = revenueIndexSeries([c("a", "retail", years5([1, 2]).slice(0, 2))]);
    expect(all.companies).toBe(0);
    expect(all.values).toEqual([]);
  });
});

describe("indicatorIndex (JCE-366)", () => {
  const ends = ["2022-03-31", "2023-03-31", "2024-03-31", "2025-03-31", "2026-03-31"];
  const series = { id: "retail" as const, name: "小売", companies: 3, labels: ["2022", "2023", "2024", "2025", "2026"], ends, values: [100, 100, 100, 100, 100] };
  const monthly = (from: number, value: (i: number) => number) => Array.from({ length: 60 }, (_, i) => ({ date: `${from + Math.floor((i + 3) / 12)}-${String(((i + 3) % 12) + 1).padStart(2, "0")}-01`, value: value(i) }));
  const indicator = (observations: { date: string; value: number }[], unit = "円") => ({ id: "x", name: "指標", source: { name: "出典", url: "https://example.jp" }, unit, frequency: "monthly" as const, observations, updatedAt: "2026-12-24" });

  it("averages the twelve months ending with the closing month and sets the oldest year to 100", () => {
    const got = indicatorIndex(indicator(monthly(2021, (i) => 100 + 10 * Math.floor(i / 12))), series);
    expect(got?.values.map((v) => Math.round(v))).toEqual([100, 110, 120, 130, 140]);
  });

  it("draws nothing when a month is missing, or for a rate or a balance that can be negative", () => {
    const full = monthly(2021, () => 100);
    expect(indicatorIndex(indicator(full.slice(1)), series)).toBeNull();
    expect(indicatorIndex(indicator(full, "％（季節調整済）"), series)).toBeNull();
    expect(indicatorIndex(indicator([...full.slice(0, 59), { ...full[59]!, value: -1 }]), series)).toBeNull();
  });
});
