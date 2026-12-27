import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { axisOf, closest, corners, MAP_PRESETS, medianOf, nameRows, membersOf, placeOf, pointsOf, presetsFor } from "@/lib/positioning-map";
import type { ScreeningRow } from "@/lib/screening";

const row = (id: string, o: Partial<ScreeningRow> = {}): ScreeningRow => ({
  id, name: id, industries: ["food"], prefecture: null, fiscalYear: null, revenue: null, growth5y: null, netMargin: null, overseas: null, employees: null,
  topLine: null, operatingMargin: null, equityRatio: null, operatingCashFlow: null, growthStreak: null, salary: null, backlog: null, ...o,
});

describe("who stands on the map (JCE-427)", () => {
  const own = row("own", { industries: ["food", "retail"], revenue: 300 });
  const rows = [own, row("a", { revenue: 100 }), row("b", { revenue: 901 }), row("c", { industries: ["retail", "food"], revenue: 300 }), row("d")];

  it("takes companies by primary industry, and keeps the report's own company in each of its industries", () => {
    expect(membersOf(rows, own, "food", "all").map((r) => r.id)).toEqual(["own", "a", "b", "d"]);
    expect(membersOf(rows, own, "retail", "all").map((r) => r.id)).toEqual(["own", "c"]);
  });

  it("narrows to a third to three times the revenue; a company without revenue is not of similar size", () => {
    expect(membersOf(rows, own, "food", "size").map((r) => r.id)).toEqual(["own", "a"]);
  });

  it("places only companies with both figures, and never reads a bank's top line as revenue", () => {
    const bank = row("bank", { revenue: 500, topLine: "経常収益", netMargin: 10, employees: 5, equityRatio: 4 });
    expect(pointsOf([bank, row("x", { revenue: 1 }), row("y", { revenue: 1, netMargin: 0 })], "revenue", "netMargin").map((p) => p.row.id)).toEqual(["y"]);
    expect(presetsFor(bank).map((p) => p.id)).toEqual(["staff-equity"]);
  });
});

describe("the axes", () => {
  it("cover the middle of the values; a far-off one stands at the end and is counted", () => {
    const values = [...Array.from({ length: 99 }, (_, i) => i / 10), -1_541_667.9];
    const axis = axisOf("operatingMargin", values, 1);
    expect(axis.log).toBe(false);
    expect(axis.at(-1_541_667.9)).toBe(0);
    expect(axis.beyond(-1_541_667.9)).toBe(true);
    expect(axis.at(5)).toBeGreaterThan(0.4);
    expect(axis.at(5)).toBeLessThan(0.6);
  });

  it("step by tens for amounts, unless one is zero or less, and are round in the printed unit", () => {
    expect(axisOf("revenue", [2e8, 5e10, 3e12], 1e8).ticks).toEqual([1e9, 1e10, 1e11, 1e12]);
    const cash = axisOf("operatingCashFlow", [-3e9, 0, 1e9, 9e9], 1e8);
    expect(cash.log).toBe(false);
    for (const t of cash.ticks) expect((t / 1e8) % 10).toBeCloseTo(0);
  });

  it("still draw when every value is the same", () => {
    for (const v of [0, 7]) {
      const axis = axisOf("equityRatio", [v, v, v], 1);
      expect(axis.at(v)).toBeCloseTo(0.5);
      expect(axis.ticks.length).toBeGreaterThan(0);
      expect(axis.ticks.length).toBeLessThan(20);
    }
  });
});

describe("where a company stands", () => {
  const points = [[1, 9], [2, 8], [3, 7], [4, 1], [5, 2]].map(([x, y], i) => ({ row: row(`p${i}`), x: x!, y: y! }));

  it("is a place from the largest, ties sharing one", () => {
    expect([placeOf(5, [5, 5, 3]), placeOf(3, [5, 5, 3])]).toEqual([1, 3]);
  });

  it("finds the nearest by place on both figures, itself excluded", () => {
    expect(closest(points, points[0]!, 2).map((p) => p.row.id)).toEqual(["p1", "p2"]);
  });

  it("puts every company on one side of both medians", () => {
    const n = corners(points, medianOf([1, 2, 3, 4, 5]), medianOf([9, 8, 7, 1, 2]));
    expect(n).toEqual([2, 1, 0, 2]);
    expect(medianOf([1, 2, 3, 10])).toBe(2.5);
  });
});

describe("the names on the map", () => {
  const at = (y: number, left = 100) => ({ left, right: left + 80, y });
  it("keeps the first beside its dot and moves a later one that would be written over it", () => {
    const [a, b, c] = nameRows([at(50), at(52), at(48)], 15, 0, 200);
    expect(a).toBe(50);
    for (const [p, q] of [[a, b], [a, c], [b, c]]) expect(Math.abs(p! - q!)).toBeGreaterThanOrEqual(15);
  });
  it("moves nothing that does not overlap, and never past the edge of the map", () => {
    expect(nameRows([at(50), at(50, 300)], 15, 0, 200)).toEqual([50, 50]);
    expect(nameRows([at(198), at(199)], 15, 0, 200).every((y) => y <= 200)).toBe(true);
  });
});

describe("the chapter", () => {
  it("sits behind the report's chapter gate, and names no corner or angle as good", () => {
    const report = readFileSync("src/components/company/company-report.tsx", "utf8");
    expect(report).toMatch(/<ReportChapterGate>\s*<PositioningMap /);
    const words = /優良|割安|勝ち|負け|理想|おすすめ|有望|best|winner|leader/i;
    expect(MAP_PRESETS.filter((p) => words.test(p.ja + p.en))).toEqual([]);
  });
});
