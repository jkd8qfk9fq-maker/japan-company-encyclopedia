import { describe, expect, it } from "vitest";
import { drawnBars, FIGURE_SIZES, figureSvg, widthOf, wrap, type FigureSize, type FigureSpec } from "@/lib/figure-image";
import { applyConditions, EMPTY_CONDITIONS, relaxed, type ScreeningRow } from "@/lib/screening";

const sizes = Object.keys(FIGURE_SIZES) as FigureSize[];
const bars = Array.from({ length: 20 }, (_, i) => ({ label: `とても長い名前のホールディングス株式会社その${i}・グローバルソリューションズ`, note: "2026年3月期", value: i === 3 ? null : 100 - i * 12, text: `${100 - i * 12}%` }));
const spec: FigureSpec = {
  title: "売上総利益率（粗利率）と、とても長い見出しが二行にわたるときの折り返し",
  subtitle: "条件：半導体・売上高100億〜1,000億円・営業利益率10%以上。当てはまる48社のうち、大きい順",
  bars,
  notes: ["計算値：売上総利益 ÷ 売上高", "出典：各社の有価証券報告書（EDINET）<2026-12-25>"],
  site: "日本企業百科事典 kigyo-hyakka.com/screening/",
};

describe("a chart as a picture (JCE-398)", () => {
  it.each(sizes)("keeps every text inside the picture and carries its source: %s", (size) => {
    const svg = figureSvg(spec, size);
    const { width, height } = FIGURE_SIZES[size];
    expect(svg).toContain("有価証券報告書（EDINET）&lt;2026-12-25&gt;");
    expect(svg).toContain("kigyo-hyakka.com");
    const texts = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)" ([^>]*)>([^<]*)</g)];
    expect(texts.length).toBeGreaterThan(10);
    for (const [, x, y, font, more, body] of texts) {
      const w = widthOf(body!.replace(/&(amp|lt|gt|quot);/g, "&")) * Number(font);
      expect(more!.includes('text-anchor="end"') ? Number(x) - w : Number(x) + w, body).toSatisfy((edge: number) => edge >= 0 && edge <= width);
      expect(Number(y)).toBeLessThanOrEqual(height - 60);
    }
    for (const [, x, , w] of svg.matchAll(/<rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)"/g)) expect(Number(x) + Number(w)).toBeLessThanOrEqual(width);
  });
  it("does not draw a company without the figure", () => {
    expect(drawnBars(bars, "square").some((b) => b.label.endsWith("その3・グローバルソリューションズ"))).toBe(false);
    expect(drawnBars(bars, "square")).toHaveLength(FIGURE_SIZES.square.rows);
  });
  it("breaks a line where the publisher skipped a period", () => {
    const points = ["2025-01-01", "2025-02-01", "2025-03-01", "2025-09-01", "2025-10-01"].map((date, i) => ({ date, value: i }));
    const path = figureSvg({ ...spec, bars: undefined, lines: [{ name: "指標", unit: "%", points }] }, "wide").match(/<path d="([^"]+)"/)![1]!;
    expect(path.match(/M/g)).toHaveLength(2);
  });
  it("never starts a line with a closing mark", () => {
    for (const line of wrap("あいうえおかきくけこ、さしすせそ。たちつてと", 10)) expect(line).not.toMatch(/^[、。]/);
  });
});

describe("which condition emptied the result (JCE-398)", () => {
  const row = (id: string, revenue: number, employees: number | null, industries = ["food"]) => ({ id, name: id, industries, prefecture: "東京都", fiscalYear: null, revenue, growth5y: null, netMargin: null, overseas: null, employees, topLine: null, operatingMargin: null, equityRatio: null, operatingCashFlow: null, growthStreak: null, salary: null, backlog: null }) as ScreeningRow;
  const rows = [row("a", 2e12, 50), row("b", 1e9, 5000), row("c", 1e9, null)];
  const c = { ...EMPTY_CONDITIONS, industries: ["food"], employeesMin: 1000, rules: [{ field: "revenue" as const, op: "gte" as const, value: 1e12 }] };
  it("counts the result without each one", () => {
    expect(applyConditions(rows, c).matches).toHaveLength(0);
    expect(relaxed(rows, c).map((r) => [r.key, r.count])).toEqual([["employeesMin", 1], ["rule", 1], ["industries", 0]]);
  });
  it("offers no rule to take off when any one of several is enough", () => {
    expect(relaxed(rows, { ...c, join: "any", rules: [...c.rules, { field: "employees", op: "gte", value: 1 }] }).some((r) => r.key === "rule")).toBe(false);
  });
});
