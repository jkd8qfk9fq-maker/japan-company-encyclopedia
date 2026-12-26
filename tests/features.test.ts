import { FEATURE_READINGS } from "@/lib/feature-readings";
import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { features } from "@/data/features";
import { companyMetrics } from "@/lib/company-metrics";
import { leadBarValue } from "@/lib/feature-meta";
import { buildIndustryFigures, median } from "@/lib/industry-figures";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { withHumanCapital } from "@/lib/human-capital";
import { isReleased } from "@/lib/release";
import type { Company, FinancialRecord, IndustryId } from "@/types/company";
import type { FeatureBlock } from "@/types/feature";

/**
 * The editorial features (JCE-074): built from the released companies at build time. The tables are checked
 * here against the same industry figures the industry pages and rankings use, recomputed from the data
 * files — a feature's number must be the encyclopedia's number, not a second copy of it.
 */

const released = companies.filter(isReleased);
const figures = buildIndustryFigures(released);

const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;
const times2 = (v: number) => `${v.toFixed(2)}倍`;
const manYen = (v: number) =>
  `${(v / 10000).toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}万円`;
const people = (n: number) => `${n.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}人`;
const manYen0 = (v: number) => `${Math.round(v / 10000).toLocaleString("ja-JP")}万円`;
const count = (n: number) => `${n.toLocaleString("ja-JP")}社`;

const latestOf = (c: Company): FinancialRecord | undefined =>
  [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
const primaryId = (c: Company): IndustryId | null =>
  (c.industries.find((ref) => ref.primary) ?? c.industries[0])?.industryId ?? null;

function tables(featureId: string): Extract<FeatureBlock, { type: "data-table" }>[] {
  const feature = features.find((f) => f.id === featureId);
  expect(feature, featureId).toBeDefined();
  return feature!.body.filter((b): b is Extract<FeatureBlock, { type: "data-table" }> => b.type === "data-table");
}

function prose(featureId: string): string {
  const feature = features.find((f) => f.id === featureId)!;
  return feature.body
    .filter((b) => b.type === "paragraph")
    .map((b) => (b as { text: string }).text)
    .join("\n");
}

describe("other readings (JCE-404)", () => {
  it("stand beside every feature, in both languages, without a figure or a verdict", () => {
    expect(Object.keys(FEATURE_READINGS).sort()).toEqual(features.map((f) => f.id).sort());
    for (const [id, r] of Object.entries(FEATURE_READINGS)) for (const m of [r.other, r.cannot]) {
      expect(m.en, id).toBeTruthy();
      expect(m.ja, id).not.toMatch(/\d{2,}|％|おすすめ|優良|割安|買い時|買うべき/);
    }
  });
});

describe("features (JCE-074)", () => {
  it("publishes the twenty-one editorial features", () => {
    expect(features.map((f) => f.id).sort()).toEqual([
      "average-salary-by-industry",
      "average-tenure-by-industry",
      "capital-investment-and-depreciation",
      "employee-scale-distribution",
      "employees-by-industry",
      "equity-ratio-by-industry",
      "five-year-employee-growth",
      "five-year-revenue-growth",
      "founding-decades",
      "headquarters-concentration",
      "how-many-companies-pay-dividends",
      "human-capital-disclosure",
      "industry-company-counts",
      "net-margin-and-loss-making",
      "overseas-sales-geography",
      "research-and-development-intensity",
      "revenue-per-employee-by-industry",
      "revenue-scale-distribution",
      "salary-and-tenure-by-industry",
      "segment-concentration",
      "working-conditions",
    ]);
    for (const f of features) {
      // JCE-237: every feature carries the first-screen scope line's data — coverage
      // always, a period unless the feature has none (head office, founding year).
      expect(f.scope.coverage.ja, f.id).toMatch(/社/);
      expect(f.scope.coverage.en, f.id).toMatch(/companies/);
      if (f.id === "headquarters-concentration" || f.id === "founding-decades") {
        expect(f.scope.period, f.id).toBeUndefined();
        expect(f.scope.source?.ja, f.id).toBeTruthy();
      } else {
        expect(f.scope.period?.ja, f.id).toBeTruthy();
        expect(f.scope.period?.en, f.id).toBeTruthy();
      }
      expect(f.status.state).toBe("published");
      // JCE-299: every feature carries a real last-revision date, never before its publication.
      expect(f.updatedAt, f.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(f.updatedAt >= f.publishedAt, f.id).toBe(true);
      expect(f.body.some((b) => b.type === "data-table")).toBe(true);
      for (const block of f.body) {
        if (block.type === "data-table") expect(block.note).toContain("計算値");
      }
    }
  });

  it("salary table rows are the industry figures' salary medians", () => {
    const [table] = tables("average-salary-by-industry");
    const expected = figures.industries
      .filter((i) => i.salaryMedian && i.salaryMedian.companies >= 10)
      .sort((a, b) => b.salaryMedian!.value - a.salaryMedian!.value);
    expect(table!.rows).toHaveLength(expected.length);
    table!.rows.forEach((row, k) => {
      const industry = expected[k]!;
      expect(row.label).toBe(INDUSTRY_LABELS[industry.id].name);
      // JCE-119: the industry rows link to the feature×industry company ranking, not the industry page.
      expect(row.href).toBe(`/features/average-salary-by-industry/rankings/${industry.id}`);
      expect(row.values[0]).toBe(manYen(industry.salaryMedian!.value));
      expect(row.values[1]).toBe(`${industry.salaryMedian!.companies.toLocaleString("ja-JP")}社`);
    });
    // The prose carries the same top and bottom medians (injected, not retyped).
    const text = prose("average-salary-by-industry");
    expect(text).toContain(manYen(expected[0]!.salaryMedian!.value));
    expect(text).toContain(manYen(expected.at(-1)!.salaryMedian!.value));
  });

  it("overseas company table rows match companyMetrics for each company", () => {
    const [, companyTable] = tables("overseas-sales-geography");
    expect(companyTable!.rows.length).toBeGreaterThan(0);
    let previous = Infinity;
    for (const row of companyTable!.rows) {
      const id = row.href!.replace("/companies/", "");
      const company = released.find((c) => c.id === id)!;
      const ratio = companyMetrics(company)!.overseasSalesRatio!;
      expect(row.values[0]).toBe(pct1(ratio.percent / 100));
      expect(row.values[1]).toBe(ratio.fiscalYear);
      expect(ratio.percent).toBeLessThanOrEqual(previous);
      previous = ratio.percent;
    }
  });

  it("growth table rows are the industry figures' five-year growth medians", () => {
    const [table] = tables("five-year-revenue-growth");
    const expected = figures.industries
      .filter((i) => i.revenueGrowth5y && i.revenueGrowth5y.companies >= 10)
      .sort((a, b) => b.revenueGrowth5y!.value - a.revenueGrowth5y!.value);
    expect(table!.rows).toHaveLength(expected.length);
    table!.rows.forEach((row, k) => {
      expect(row.values[0]).toBe(times2(expected[k]!.revenueGrowth5y!.value));
    });
    // No industry median below 1.00 — the prose's central claim is a property of the data, checked here.
    expect(expected.at(-1)!.revenueGrowth5y!.value).toBeGreaterThanOrEqual(1);
  });

  it("employees tables are the industry figures' totals, the raw-data medians and the largest employers", () => {
    const [totalTable, medianTable, companyTable] = tables("employees-by-industry");
    const byTotal = [...figures.industries].sort((a, b) => b.employees.total - a.employees.total);
    expect(totalTable!.rows).toHaveLength(byTotal.length);
    totalTable!.rows.forEach((row, k) => {
      expect(row.label).toBe(INDUSTRY_LABELS[byTotal[k]!.id].name);
      expect(row.values[0]).toBe(people(byTotal[k]!.employees.total));
      expect(row.values[1]).toBe(count(byTotal[k]!.employees.companies));
    });

    const withEmp = released
      .map((c) => ({ c, latest: latestOf(c) }))
      .filter((x): x is { c: Company; latest: FinancialRecord } => x.latest !== undefined && x.latest.employees !== null);
    const expectedMedians = figures.industries
      .map((i) => {
        const values = withEmp.filter((x) => primaryId(x.c) === i.id).map((x) => x.latest.employees!);
        return { i, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(medianTable!.rows).toHaveLength(expectedMedians.length);
    medianTable!.rows.forEach((row, k) => {
      expect(row.values[0]).toBe(people(expectedMedians[k]!.m!));
      expect(row.values[1]).toBe(count(expectedMedians[k]!.n));
    });

    const top = [...withEmp].sort((a, b) => b.latest.employees! - a.latest.employees!).slice(0, 10);
    expect(companyTable!.rows).toHaveLength(top.length);
    companyTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${top[k]!.c.id}`);
      expect(row.values[0]).toBe(people(top[k]!.latest.employees!));
      expect(row.values[1]).toBe(top[k]!.latest.fiscalYear);
    });

    // The prose's headline numbers are the same aggregates (injected, not retyped).
    const text = prose("employees-by-industry");
    expect(text).toContain(people(figures.totals.employees));
    expect(text).toContain(pct1(byTotal.slice(0, 3).reduce((acc, i) => acc + i.employees.total, 0) / figures.totals.employees));
  });

  it("dividend tables count the printed 1株当たり配当額: payers, the zero companies and the amount bands", () => {
    const [industryTable, zeroTable, bandTable] = tables("how-many-companies-pay-dividends");
    const withDiv = released.filter((c) => c.shareFacts && c.shareFacts.dividendPerShare !== null);
    const paying = withDiv.filter((c) => c.shareFacts!.dividendPerShare! > 0);

    const expectedIndustries = [...new Set(withDiv.map(primaryId).filter((v): v is IndustryId => v !== null))]
      .map((id) => {
        const cs = withDiv.filter((c) => primaryId(c) === id);
        const pay = cs.filter((c) => c.shareFacts!.dividendPerShare! > 0).length;
        return { id, n: cs.length, pay, share: pay / cs.length };
      })
      .filter((x) => x.n >= 10)
      .sort((a, b) => b.share - a.share || b.n - a.n);
    expect(industryTable!.rows).toHaveLength(expectedIndustries.length);
    industryTable!.rows.forEach((row, k) => {
      expect(row.label).toBe(INDUSTRY_LABELS[expectedIndustries[k]!.id].name);
      // JCE-111: the share comes first because the bar draws it; the bar is that share, not a figure of its own.
      expect(row.values[0]).toBe(pct1(expectedIndustries[k]!.share));
      expect(row.values[1]).toBe(count(expectedIndustries[k]!.pay));
      expect(row.values[2]).toBe(count(expectedIndustries[k]!.n));
      expect(row.bar).toBe(expectedIndustries[k]!.share);
    });

    const zero = withDiv.filter((c) => c.shareFacts!.dividendPerShare === 0).sort((a, b) => a.id.localeCompare(b.id));
    expect(zeroTable!.rows).toHaveLength(zero.length);
    zeroTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${zero[k]!.id}`);
      expect(row.values[0]).toBe("0円");
      expect(row.values[1]).toBe(zero[k]!.shareFacts!.fiscalYear);
    });

    const bands: [(v: number) => boolean, string][] = [
      [(v) => v < 10, "10円未満"],
      [(v) => v >= 10 && v < 50, "10円以上50円未満"],
      [(v) => v >= 50 && v < 100, "50円以上100円未満"],
      [(v) => v >= 100, "100円以上"],
    ];
    expect(bandTable!.rows).toHaveLength(bands.length);
    bandTable!.rows.forEach((row, k) => {
      const n = paying.filter((c) => bands[k]![0](c.shareFacts!.dividendPerShare!)).length;
      expect(row.label).toBe(bands[k]![1]);
      expect(row.values[0]).toBe(pct1(n / paying.length));
      expect(row.values[1]).toBe(count(n));
      expect(row.bar).toBe(n / paying.length);
    });

    const text = prose("how-many-companies-pay-dividends");
    expect(text).toContain(pct1(paying.length / withDiv.length));
    expect(text).toContain(count(withDiv.length));
  });

  it("revenue-per-employee table rows are the raw-data industry medians of 最新期の売上高 ÷ 従業員数", () => {
    const [table] = tables("revenue-per-employee-by-industry");
    const withRpe = released
      .map((c) => ({ c, latest: latestOf(c) }))
      .filter(
        (x): x is { c: Company; latest: FinancialRecord } =>
          x.latest !== undefined && x.latest.revenue !== null && x.latest.employees !== null && x.latest.employees > 0,
      )
      .map((x) => ({ c: x.c, value: x.latest.revenue! / x.latest.employees! }));
    const expected = figures.industries
      .map((i) => {
        const values = withRpe.filter((x) => primaryId(x.c) === i.id).map((x) => x.value);
        return { i, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(table!.rows).toHaveLength(expected.length);
    table!.rows.forEach((row, k) => {
      expect(row.label).toBe(INDUSTRY_LABELS[expected[k]!.i.id].name);
      expect(row.values[0]).toBe(manYen0(expected[k]!.m!));
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });

    const text = prose("revenue-per-employee-by-industry");
    expect(text).toContain(manYen0(median(withRpe.map((x) => x.value))!));
    expect(text).toContain(manYen0(figures.reference.revenuePerEmployee!));
    expect(text).toContain(times2(expected[0]!.m! / expected.at(-1)!.m!));
  });

  it("gives every feature its card and top-of-article material (JCE-111), built from the same data", () => {
    for (const f of features) {
      expect(f.topic, f.id).toBeTruthy();
      expect(f.keyFigures?.length, f.id).toBeGreaterThanOrEqual(2);
      expect(f.keyFigures!.length, f.id).toBeLessThanOrEqual(3);
      expect(f.takeaways?.length, f.id).toBeGreaterThanOrEqual(2);
      expect(f.takeaways!.length, f.id).toBeLessThanOrEqual(3);
      // A bar draws the row's own value: present on a chart's every row or none, and never negative.
      for (const b of f.body) {
        if (b.type !== "data-table") continue;
        const withBar = b.rows.filter((r) => r.bar !== undefined);
        expect([0, b.rows.length], `${f.id}: ${b.title}`).toContain(withBar.length);
        for (const r of withBar) expect(r.bar!, `${f.id}: ${r.label}`).toBeGreaterThanOrEqual(0);
      }
      // Every table sits under a heading, so the table of contents reaches it.
      const firstTable = f.body.findIndex((b) => b.type === "data-table");
      const firstHeading = f.body.findIndex((b) => b.type === "heading");
      if (firstTable >= 0) expect(firstHeading, f.id).toBeLessThan(firstTable);
    }
    // The headline figure of the overseas feature is the median the body states.
    const overseas = features.find((f) => f.id === "overseas-sales-geography")!;
    expect(prose("overseas-sales-geography")).toContain(overseas.keyFigures![0]!.value);
  });

  it("equity ratio tables are the raw-data medians, the distribution bands and the negative companies (JCE-159)", () => {
    const [industryTable, bandTable, negativeTable] = tables("equity-ratio-by-industry");
    const withEq = released
      .map((c) => ({ c, latest: latestOf(c) }))
      .filter(
        (x): x is { c: Company; latest: FinancialRecord } =>
          x.latest !== undefined && x.latest.netAssets !== null && x.latest.totalAssets !== null && x.latest.totalAssets > 0,
      )
      .map((x) => ({ ...x, ratio: x.latest.netAssets! / x.latest.totalAssets! }));
    const expected = figures.industries
      .map((i) => {
        const values = withEq.filter((x) => primaryId(x.c) === i.id).map((x) => x.ratio);
        return { i, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(industryTable!.rows).toHaveLength(expected.length);
    industryTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/features/equity-ratio-by-industry/rankings/${expected[k]!.i.id}`);
      expect(row.values[0]).toBe(pct1(expected[k]!.m!));
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });

    const bands: [(v: number) => boolean, string][] = [
      [(v) => v < 0, "マイナス"],
      [(v) => v >= 0 && v < 0.3, "0%以上30%未満"],
      [(v) => v >= 0.3 && v < 0.5, "30%以上50%未満"],
      [(v) => v >= 0.5 && v < 0.7, "50%以上70%未満"],
      [(v) => v >= 0.7, "70%以上"],
    ];
    expect(bandTable!.rows).toHaveLength(bands.length);
    bandTable!.rows.forEach((row, k) => {
      const n = withEq.filter((x) => bands[k]![0](x.ratio)).length;
      expect(row.label).toBe(bands[k]![1]);
      expect(row.values[0]).toBe(pct1(n / withEq.length));
      expect(row.values[1]).toBe(count(n));
    });

    const negative = withEq.filter((x) => x.ratio < 0).sort((a, b) => a.ratio - b.ratio);
    expect(negativeTable!.rows).toHaveLength(negative.length);
    negativeTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${negative[k]!.c.id}`);
      expect(row.values[0]).toBe(pct1(negative[k]!.ratio));
      expect(row.values[1]).toBe(negative[k]!.latest.fiscalYear);
    });

    const text = prose("equity-ratio-by-industry");
    expect(text).toContain(pct1(median(withEq.map((x) => x.ratio))!));
    expect(text).toContain(pct1(figures.reference.equityRatio!));
  });

  it("net margin tables are the raw-data loss shares, margin medians and distribution bands (JCE-159)", () => {
    const [lossTable, marginTable, bandTable] = tables("net-margin-and-loss-making");
    const withNI = released
      .map((c) => ({ c, latest: latestOf(c) }))
      .filter(
        (x): x is { c: Company; latest: FinancialRecord } => x.latest !== undefined && x.latest.netIncome !== null,
      );
    const expectedLoss = figures.industries
      .map((i) => {
        const cs = withNI.filter((x) => primaryId(x.c) === i.id);
        const l = cs.filter((x) => x.latest.netIncome! < 0).length;
        return { i, n: cs.length, loss: l, share: cs.length > 0 ? l / cs.length : 0 };
      })
      .filter((x) => x.n >= 10)
      .sort((a, b) => b.share - a.share || b.n - a.n);
    expect(lossTable!.rows).toHaveLength(expectedLoss.length);
    lossTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/features/net-margin-and-loss-making/rankings/${expectedLoss[k]!.i.id}`);
      expect(row.values[0]).toBe(pct1(expectedLoss[k]!.share));
      expect(row.values[1]).toBe(count(expectedLoss[k]!.loss));
      expect(row.values[2]).toBe(count(expectedLoss[k]!.n));
    });

    const withMargin = withNI
      .filter((x) => x.latest.revenue !== null && x.latest.revenue > 0)
      .map((x) => ({ ...x, margin: x.latest.netIncome! / x.latest.revenue! }));
    const expectedMargin = figures.industries
      .map((i) => {
        const values = withMargin.filter((x) => primaryId(x.c) === i.id).map((x) => x.margin);
        return { i, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(marginTable!.rows).toHaveLength(expectedMargin.length);
    marginTable!.rows.forEach((row, k) => {
      expect(row.values[0]).toBe(pct1(expectedMargin[k]!.m!));
      expect(row.values[1]).toBe(count(expectedMargin[k]!.n));
    });

    const bands: [(v: number) => boolean, string][] = [
      [(v) => v < 0, "マイナス（赤字）"],
      [(v) => v >= 0 && v < 0.05, "0%以上5%未満"],
      [(v) => v >= 0.05 && v < 0.1, "5%以上10%未満"],
      [(v) => v >= 0.1, "10%以上"],
    ];
    expect(bandTable!.rows).toHaveLength(bands.length);
    bandTable!.rows.forEach((row, k) => {
      const n = withMargin.filter((x) => bands[k]![0](x.margin)).length;
      expect(row.label).toBe(bands[k]![1]);
      expect(row.values[0]).toBe(pct1(n / withMargin.length));
      expect(row.values[1]).toBe(count(n));
    });

    const text = prose("net-margin-and-loss-making");
    const lossCount = withNI.filter((x) => x.latest.netIncome! < 0).length;
    expect(text).toContain(pct1(lossCount / withNI.length));
    expect(text).toContain(pct1(median(withMargin.map((x) => x.margin))!));
  });

  it("tenure table rows are the raw-data industry medians of 平均勤続年数 (JCE-159)", () => {
    const [table] = tables("average-tenure-by-industry");
    const years1 = (v: number) => `${v.toFixed(1)}年`;
    const expected = figures.industries
      .map((i) => {
        const values = released
          .filter((c) => primaryId(c) === i.id)
          .map((c) => c.workforce?.averageTenureYears ?? null)
          .filter((v): v is number => v !== null);
        return { i, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(table!.rows).toHaveLength(expected.length);
    table!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/features/average-tenure-by-industry/rankings/${expected[k]!.i.id}`);
      expect(row.values[0]).toBe(years1(expected[k]!.m!));
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });

    const all = released.map((c) => c.workforce?.averageTenureYears ?? null).filter((v): v is number => v !== null);
    expect(prose("average-tenure-by-industry")).toContain(years1(median(all)!));
  });

  it("segment concentration tables are the raw-data medians and the extreme companies (JCE-159)", () => {
    const [industryTable, concentratedTable, diversifiedTable] = tables("segment-concentration");
    const withSeg = released
      .filter((c) => c.segmentRevenue !== undefined && c.segmentRevenue.items.length >= 2)
      .map((c) => {
        const total = c.segmentRevenue!.items.reduce((acc, i) => acc + i.amount, 0);
        const max = Math.max(...c.segmentRevenue!.items.map((i) => i.amount));
        return { c, share: total > 0 ? max / total : null, segments: c.segmentRevenue!.items.length, fiscalYear: c.segmentRevenue!.fiscalYear };
      })
      .filter((x): x is { c: Company; share: number; segments: number; fiscalYear: string } => x.share !== null);
    const expected = figures.industries
      .map((i) => {
        const values = withSeg.filter((x) => primaryId(x.c) === i.id).map((x) => x.share);
        return { i, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(industryTable!.rows).toHaveLength(expected.length);
    industryTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/features/segment-concentration/rankings/${expected[k]!.i.id}`);
      expect(row.values[0]).toBe(pct1(expected[k]!.m!));
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });

    const byName = (a: (typeof withSeg)[number], b: (typeof withSeg)[number]) => a.c.name.localeCompare(b.c.name, "ja");
    const concentrated = [...withSeg].sort((a, b) => b.share - a.share || byName(a, b)).slice(0, 10);
    expect(concentratedTable!.rows).toHaveLength(concentrated.length);
    concentratedTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${concentrated[k]!.c.id}`);
      expect(row.values[0]).toBe(pct1(concentrated[k]!.share));
      expect(row.values[1]).toBe(`${concentrated[k]!.segments}事業`);
      expect(row.values[2]).toBe(concentrated[k]!.fiscalYear);
    });
    const diversified = [...withSeg].sort((a, b) => a.share - b.share || byName(a, b)).slice(0, 10);
    expect(diversifiedTable!.rows).toHaveLength(diversified.length);
    diversifiedTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${diversified[k]!.c.id}`);
      expect(row.values[0]).toBe(pct1(diversified[k]!.share));
    });

    expect(prose("segment-concentration")).toContain(pct1(median(withSeg.map((x) => x.share))!));
  });

  it("capex/depreciation tables are the raw-data medians, bands and largest outlays (features expansion)", () => {
    const [industryTable, bandTable, companyTable] = tables("capital-investment-and-depreciation");
    const oku = (v: number) => `${(v / 100_000_000).toLocaleString("ja-JP", { maximumFractionDigits: 0 })}億円`;
    const withCf = released
      .map((c) => {
        const blocks = (c.financialStatements ?? []).filter((b) => b.cashFlowStatement);
        if (blocks.length === 0) return null;
        const latest = [...blocks].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1)!;
        const lines = latest.cashFlowStatement!;
        const capex = lines.find((l) => l.role === "capital-expenditure");
        const depreciation = lines.find((l) => l.role === "depreciation");
        const operating = lines.find((l) => l.role === "operating-cash-flow");
        if (!capex || !depreciation || !operating || depreciation.amount <= 0) return null;
        return { c, fiscalYear: latest.fiscalYear, capex: Math.abs(capex.amount), depreciation: depreciation.amount, ratio: Math.abs(capex.amount) / depreciation.amount };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const expected = [...new Set(withCf.map((x) => primaryId(x.c)).filter((v): v is IndustryId => v !== null))]
      .map((id) => {
        const values = withCf.filter((x) => primaryId(x.c) === id).map((x) => x.ratio);
        return { id, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(industryTable!.rows).toHaveLength(expected.length);
    industryTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/features/capital-investment-and-depreciation/rankings/${expected[k]!.id}`);
      expect(row.values[0]).toBe(times2(expected[k]!.m!));
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });

    const bands: [(v: number) => boolean, string][] = [
      [(v) => v < 0.5, "0.5倍未満"],
      [(v) => v >= 0.5 && v < 1, "0.5倍以上1.0倍未満"],
      [(v) => v >= 1 && v < 2, "1.0倍以上2.0倍未満"],
      [(v) => v >= 2, "2.0倍以上"],
    ];
    expect(bandTable!.rows).toHaveLength(bands.length);
    bandTable!.rows.forEach((row, k) => {
      const n = withCf.filter((x) => bands[k]![0](x.ratio)).length;
      expect(row.label).toBe(bands[k]![1]);
      expect(row.values[0]).toBe(pct1(n / withCf.length));
      expect(row.values[1]).toBe(count(n));
    });

    const top = [...withCf].sort((a, b) => b.capex - a.capex).slice(0, 10);
    expect(companyTable!.rows).toHaveLength(top.length);
    companyTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${top[k]!.c.id}`);
      expect(row.values[0]).toBe(oku(top[k]!.capex));
      expect(row.values[1]).toBe(oku(top[k]!.depreciation));
      expect(row.values[2]).toBe(top[k]!.fiscalYear);
    });

    const text = prose("capital-investment-and-depreciation");
    expect(text).toContain(times2(median(withCf.map((x) => x.ratio))!));
    expect(text).toContain(count(withCf.filter((x) => x.ratio >= 1).length));
  });

  it("R&D tables are the raw-data medians, bands and high-ratio companies (features expansion)", () => {
    const [industryTable, bandTable, companyTable] = tables("research-and-development-intensity");
    const oku = (v: number) => `${(v / 100_000_000).toLocaleString("ja-JP", { maximumFractionDigits: 0 })}億円`;
    const withRd = released
      .map((c) => {
        const rd = c.researchAndDevelopment;
        if (!rd) return null;
        const record = c.financials.find((f) => f.periodEnd === rd.periodEnd && f.revenue !== null && f.revenue > 0);
        if (!record) return null;
        return { c, rd, revenue: record.revenue!, ratio: rd.amount / record.revenue! };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const expected = [...new Set(withRd.map((x) => primaryId(x.c)).filter((v): v is IndustryId => v !== null))]
      .map((id) => {
        const values = withRd.filter((x) => primaryId(x.c) === id).map((x) => x.ratio);
        return { id, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(industryTable!.rows).toHaveLength(expected.length);
    industryTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/features/research-and-development-intensity/rankings/${expected[k]!.id}`);
      expect(row.values[0]).toBe(pct1(expected[k]!.m!));
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });

    const bands: [(v: number) => boolean, string][] = [
      [(v) => v < 0.01, "1%未満"],
      [(v) => v >= 0.01 && v < 0.03, "1%以上3%未満"],
      [(v) => v >= 0.03 && v < 0.05, "3%以上5%未満"],
      [(v) => v >= 0.05 && v < 0.1, "5%以上10%未満"],
      [(v) => v >= 0.1, "10%以上"],
    ];
    expect(bandTable!.rows).toHaveLength(bands.length);
    bandTable!.rows.forEach((row, k) => {
      const n = withRd.filter((x) => bands[k]![0](x.ratio)).length;
      expect(row.label).toBe(bands[k]![1]);
      expect(row.values[0]).toBe(pct1(n / withRd.length));
      expect(row.values[1]).toBe(count(n));
    });

    const top = withRd.filter((x) => x.revenue >= 1_000_000_000).sort((a, b) => b.ratio - a.ratio).slice(0, 10);
    expect(companyTable!.rows).toHaveLength(top.length);
    companyTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${top[k]!.c.id}`);
      expect(row.values[0]).toBe(pct1(top[k]!.ratio));
      expect(row.values[1]).toBe(oku(top[k]!.rd.amount));
      expect(row.values[2]).toBe(top[k]!.rd.fiscalYear);
    });

    expect(prose("research-and-development-intensity")).toContain(pct1(median(withRd.map((x) => x.ratio))!));
  });

  it("employee growth tables are the raw-data medians, the revenue cross-counts and the extremes (features expansion)", () => {
    const [industryTable, crossTable, grownTable, shrunkTable] = tables("five-year-employee-growth");
    const withGrowth = released
      .map((c) => {
        const records = [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
        if (records.length < 5) return null;
        const first = records.at(-5)!;
        const last = records.at(-1)!;
        if (first.employees === null || last.employees === null || first.employees <= 0) return null;
        const revGrowth =
          first.revenue !== null && last.revenue !== null && first.revenue > 0 && last.revenue > 0
            ? last.revenue / first.revenue
            : null;
        return { c, first, last, ratio: last.employees / first.employees, revGrowth };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const expected = [...new Set(withGrowth.map((x) => primaryId(x.c)).filter((v): v is IndustryId => v !== null))]
      .map((id) => {
        const values = withGrowth.filter((x) => primaryId(x.c) === id).map((x) => x.ratio);
        return { id, m: median(values), n: values.length };
      })
      .filter((x) => x.m !== null && x.n >= 10)
      .sort((a, b) => b.m! - a.m!);
    expect(industryTable!.rows).toHaveLength(expected.length);
    industryTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/features/five-year-employee-growth/rankings/${expected[k]!.id}`);
      expect(row.values[0]).toBe(times2(expected[k]!.m!));
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });

    const both = withGrowth.filter((x) => x.revGrowth !== null);
    const crosses = [
      both.filter((x) => x.revGrowth! > 1 && x.ratio > 1).length,
      both.filter((x) => x.revGrowth! > 1 && x.ratio <= 1).length,
      both.filter((x) => x.revGrowth! <= 1 && x.ratio > 1).length,
      both.filter((x) => x.revGrowth! <= 1 && x.ratio <= 1).length,
    ];
    expect(crossTable!.rows).toHaveLength(4);
    crossTable!.rows.forEach((row, k) => {
      expect(row.values[0]).toBe(pct1(crosses[k]! / both.length));
      expect(row.values[1]).toBe(count(crosses[k]!));
    });

    const floor = withGrowth.filter((x) => x.first.employees! >= 100);
    const grown = [...floor].sort((a, b) => b.ratio - a.ratio).slice(0, 8);
    expect(grownTable!.rows).toHaveLength(grown.length);
    grownTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${grown[k]!.c.id}`);
      expect(row.values[0]).toBe(times2(grown[k]!.ratio));
      expect(row.values[2]).toBe(`${people(grown[k]!.first.employees!)}→${people(grown[k]!.last.employees!)}`);
    });
    const shrunk = [...floor].sort((a, b) => a.ratio - b.ratio).slice(0, 8);
    expect(shrunkTable!.rows).toHaveLength(shrunk.length);
    shrunkTable!.rows.forEach((row, k) => {
      expect(row.href).toBe(`/companies/${shrunk[k]!.c.id}`);
      expect(row.values[0]).toBe(times2(shrunk[k]!.ratio));
    });

    const text = prose("five-year-employee-growth");
    expect(text).toContain(times2(median(withGrowth.map((x) => x.ratio))!));
    expect(text).toContain(count(withGrowth.filter((x) => x.ratio > 1).length));
  });
  it("human-capital tables are the printed 提出会社 ratios, aggregated per coverage and per childcare basis (JCE-299)", () => {
    const merged = withHumanCapital(companies).filter(isReleased);
    const ages = merged
      .map((c) => (c.workforce?.averageAgeYears != null ? c.workforce.averageAgeYears + (c.workforce.averageAgeMonths ?? 0) / 12 : null))
      .filter((v): v is number => v !== null);
    const female = merged.map((c) => c.workforce?.femaleManagerRatio ?? null).filter((v): v is number => v !== null);
    const wageGap = merged.map((c) => c.workforce?.genderWageGapRatio ?? null).filter((v): v is number => v !== null);
    const feature = features.find((f) => f.id === "human-capital-disclosure")!;
    expect(feature.publishedAt).toBe("2026-12-17");
    expect(feature.updatedAt).toBe("2026-12-17");
    expect(feature.keyFigures![0].value).toBe(`${median(ages)!.toFixed(1)}歳`);
    expect(feature.keyFigures![1].value).toBe(pct1(median(female)!));
    expect(feature.keyFigures![2].value).toBe(pct1(median(wageGap)!));
    const text = prose("human-capital-disclosure");
    expect(text).toContain(count(ages.length));
    expect(text).toContain(count(female.length));
    expect(text).toContain("印字のない会社は「0」ではなく");
    // Childcare leave: one row per statutory basis, medians from that basis only, never mixed.
    const [, , methodTable] = tables("human-capital-disclosure");
    const byMethod = new Map<string, number[]>();
    for (const c of merged) {
      const ratio = c.workforce?.maleChildcareLeaveRatio;
      const method = c.workforce?.maleChildcareLeaveMethod;
      if (ratio == null || !method) continue;
      byMethod.set(method, [...(byMethod.get(method) ?? []), ratio]);
    }
    expect(methodTable!.rows).toHaveLength(byMethod.size);
    const labels: Record<string, string> = {
      "childcare-leave": "育児・介護休業法施行規則第71条の6第1号",
      "childcare-leave-etc": "育児・介護休業法施行規則第71条の6第2号",
      "womens-act": "女性活躍推進法に基づく算出",
    };
    for (const row of methodTable!.rows) {
      const method = Object.keys(labels).find((k) => labels[k] === row.label)!;
      const values = byMethod.get(method)!;
      expect(row.values[0], row.label).toBe(pct1(median(values)!));
      expect(row.values[1], row.label).toBe(count(values.filter((v) => v > 1).length));
      expect(row.values[2], row.label).toBe(count(values.length));
    }
    expect(methodTable!.note).toContain("方法をまたいだ中央値は出していません");
  });

  it("salary-and-tenure carries the average-age industry medians from the same printed workforce (JCE-299)", () => {
    const merged = withHumanCapital(companies).filter(isReleased);
    const feature = features.find((f) => f.id === "salary-and-tenure-by-industry")!;
    expect(feature.updatedAt).toBe("2026-12-17");
    const [, ageTable] = tables("salary-and-tenure-by-industry");
    const byIndustry = new Map<string, number[]>();
    for (const c of merged) {
      const id = primaryId(c);
      const w = c.workforce;
      if (!id || !w || w.averageAgeYears == null) continue;
      byIndustry.set(id, [...(byIndustry.get(id) ?? []), w.averageAgeYears + (w.averageAgeMonths ?? 0) / 12]);
    }
    const expected = [...byIndustry.entries()]
      .filter(([, v]) => v.length >= 10)
      .map(([id, v]) => ({ id: id as IndustryId, age: median(v)!, n: v.length }))
      .sort((a, b) => b.age - a.age);
    expect(ageTable!.rows).toHaveLength(expected.length);
    ageTable!.rows.forEach((row, k) => {
      expect(row.label).toBe(INDUSTRY_LABELS[expected[k]!.id].name);
      expect(row.values[0]).toBe(`${expected[k]!.age.toFixed(1)}歳`);
      expect(row.values[1]).toBe(count(expected[k]!.n));
    });
  });
});

describe("feature bar lead rows (JCE-150)", () => {
  // The pure rule (which value leads) is unit-tested in tests/feature-meta.test.ts, which needs no
  // company data; this file checks the rule against the published features themselves.
  it("every published feature table with bars has a lead value among its rows", () => {
    for (const f of features) {
      for (const b of f.body) {
        if (b.type !== "data-table") continue;
        const lead = leadBarValue(b.rows);
        if (lead === null) continue;
        expect(b.rows.some((r) => Math.abs(r.bar!) === lead), `${f.id}: ${b.title ?? ""}`).toBe(true);
      }
    }
  });
});

describe("feature photographs (JCE-113)", () => {
  it("are keyed by published feature ids only", async () => {
    const { FEATURE_IMAGES } = await import("@/assets/magazine");
    const ids = new Set(features.map((f) => f.id));
    for (const id of Object.keys(FEATURE_IMAGES)) expect(ids, id).toContain(id);
  });
});
