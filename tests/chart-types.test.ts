import { describe, expect, it } from "vitest";
import { distributionStats, jitterOf, logTicks, percentTicks, treemapLayout } from "@/lib/chart-types";

describe("treemapLayout", () => {
  it("fills the rectangle with areas proportional to amount, largest first", () => {
    const rects = treemapLayout(
      [
        { name: "small", amount: 100 },
        { name: "large", amount: 300 },
        { name: "mid", amount: 200 },
      ],
      720,
      420,
    );
    expect(rects.map((r) => r.name)).toEqual(["large", "mid", "small"]);
    const totalArea = rects.reduce((acc, r) => acc + r.width * r.height, 0);
    expect(totalArea).toBeCloseTo(720 * 420, 4);
    for (const rect of rects) {
      expect((rect.width * rect.height) / totalArea).toBeCloseTo(rect.amount / 600, 6);
      expect(rect.sharePercent).toBeCloseTo((rect.amount / 600) * 100, 6);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(720.001);
      expect(rect.y + rect.height).toBeLessThanOrEqual(420.001);
    }
  });

  it("leaves out non-positive amounts and returns nothing when none are positive", () => {
    expect(treemapLayout([{ name: "a", amount: 0 }, { name: "b", amount: -5 }], 100, 100)).toEqual([]);
    const rects = treemapLayout([{ name: "a", amount: 10 }, { name: "b", amount: 0 }], 100, 100);
    expect(rects).toHaveLength(1);
    expect(rects[0]!.sharePercent).toBe(100);
  });
});

describe("distributionStats", () => {
  it("computes quartiles and a clipped axis with counts", () => {
    const values = [-50, ...Array.from({ length: 98 }, (_, i) => i / 10), 80];
    const stats = distributionStats(values)!;
    expect(stats.count).toBe(100);
    expect(stats.median).toBeCloseTo(4.85, 6);
    expect(stats.q1).toBeLessThan(stats.median);
    expect(stats.q3).toBeGreaterThan(stats.median);
    expect(Math.abs(stats.axisMin % 5)).toBe(0);
    expect(stats.axisMax % 5).toBe(0);
    expect(stats.clippedLow).toBe(1);
    expect(stats.clippedHigh).toBe(1);
    expect(stats.min).toBe(-50);
    expect(stats.max).toBe(80);
  });

  it("returns null for no values", () => {
    expect(distributionStats([])).toBeNull();
  });

  it("keeps the axis on the middle half when a tail is extreme (JCE-288)", () => {
    // A margin of ▲1,553,513% (revenue of a few ten-thousand yen against a
    // billion-yen loss) among ~140 ordinary margins: the 1st percentile sat
    // near ▲380,000%, the axis followed, and ~76,000 axis ticks bloated the
    // page past the Workers 25 MiB asset limit. The quartile fences must not.
    const values = [-1553513, -608766, -38178, ...Array.from({ length: 138 }, (_, i) => -20 + i / 4)];
    const stats = distributionStats(values)!;
    expect(stats.axisMin).toBeGreaterThan(-200);
    expect(stats.axisMax).toBeLessThan(200);
    expect(stats.clippedLow).toBeGreaterThanOrEqual(3);
    expect(stats.min).toBe(-1553513);
    expect(percentTicks(stats.axisMin, stats.axisMax).length).toBeLessThanOrEqual(21);
  });
});

describe("percentTicks", () => {
  it("ticks every 5 points on an ordinary axis", () => {
    expect(percentTicks(-10, 20)).toEqual([-10, -5, 0, 5, 10, 15, 20]);
  });

  it("widens the step instead of multiplying ticks on a wide axis", () => {
    const ticks = percentTicks(-380000, 40);
    expect(ticks.length).toBeLessThanOrEqual(21);
    expect(ticks).toContain(0);
  });
});

describe("jitterOf and logTicks", () => {
  it("jitter is deterministic and inside [0, 1)", () => {
    expect(jitterOf("toyota")).toBe(jitterOf("toyota"));
    expect(jitterOf("toyota")).toBeGreaterThanOrEqual(0);
    expect(jitterOf("toyota")).toBeLessThan(1);
  });

  it("log ticks are the powers of ten inside the range", () => {
    expect(logTicks(3e9, 2e12)).toEqual([1e10, 1e11, 1e12]);
    expect(logTicks(1e8, 9e8)).toEqual([1e8]);
  });
});
