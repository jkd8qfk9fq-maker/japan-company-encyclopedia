import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { filled, findStale, findSuspects, loadCoverageInput, measureCoverage, METRICS } from "../scripts/pipeline/coverage-audit.mjs";

const year = (over: object = {}) => ({ fiscalYear: "2026年3月期", periodEnd: "2026-03-31", accountingStandard: "jgaap", revenueLabel: "売上高", revenue: 100, netIncome: 5, totalAssets: 200, netAssets: 80, employees: 10, ...over });
const company = (id: string, over: object = {}) => ({ id, name: id, status: { state: "published" }, financials: [year()], industries: [{ industryId: "retail", primary: true }], businesses: [], relatedCompanies: [], ...over });
const layers = { humanCapital: {}, shareholders: {}, businessDetail: {}, headquarters: {}, websites: {} };
const measure = (...companies: object[]) => measureCoverage({ companies, layers } as never).metrics;

describe("coverage audit (JCE-354)", () => {
  it("tells a filing's silence, a format without the line, and this site's gap apart", () => {
    const absence = (reason: string) => ({ regionalRevenueAbsence: { reason } });
    expect(measure(company("a", absence("mostly-home")), company("b", absence("other-note")), company("c")).overseas).toEqual({ have: 0, absent: 1, na: 0, gap: 2 });
    expect(measure(company("bank", { financials: [year({ revenueLabel: "連結経常収益" })] }), company("us", { financials: [year({ accountingStandard: "usgaap" })] }), company("c"))["operating-income"]).toEqual({ have: 0, absent: 0, na: 2, gap: 1 });
    expect(filled({ have: 3, absent: 5, na: 9, gap: 1 })).toBe(75);
    expect(filled({ have: 0, absent: 5, na: 9, gap: 0 })).toBeNull();
  });

  it("asks about figures that do not sit together, and about old years", () => {
    const odd = company("odd", { segmentRevenue: { fiscalYear: "2026年3月期", items: [{ amount: 28 }] } });
    expect(findSuspects([odd, company("fine")] as never).map((s) => [s.id, s.detail])).toEqual([["odd", "2026年3月期: 28.0%"]]);
    expect(findStale([company("old", { financials: [year({ periodEnd: "2025-03-31" })] }), company("new")] as never, "2026-12-25").map((s) => s.id)).toEqual(["old"]);
  });

  // The floor only moves with `npm run content:coverage`, in a diff someone reads: an import that quietly drops a
  // layer or a field fails here. Two companies' worth of slack per hundred covers corrections and delistings.
  it("no figure has fallen away since the committed floor", () => {
    const floor = JSON.parse(readFileSync("docs/quality/coverage-floor.json", "utf8")) as Record<string, number>;
    const { metrics } = measureCoverage(loadCoverageInput());
    const fallen = METRICS.filter((m) => metrics[m.key].have < (floor[m.key] ?? 0) * 0.98).map((m) => `${m.label}: ${floor[m.key]} → ${metrics[m.key].have}`);
    expect(fallen).toEqual([]);
  });
});
