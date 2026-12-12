import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * JCE-279: existing charts carry the same form as the JCE-278 preview —
 * serif heading, ruled legend list, and a note under the figure stating the
 * period, that shares are computed (formula), and that size is not superiority.
 */
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("chart display form (JCE-279)", () => {
  it("industry donut: serif heading, ruled legend, computed-share note", () => {
    const source = read("src/components/industry/industry-charts.tsx");
    expect(source).toContain('className="font-serif text-lg font-semibold">{title}');
    expect(source).toContain("割合は計算値（各部分 ÷ 合計）。円の大きさは優劣を示しません。");
  });

  it("financial bars: serif heading and period note under the figure", () => {
    const source = read("src/components/company/financial-bars.tsx");
    expect(source).toContain('className="font-serif text-base font-semibold"');
    expect(source).toContain("有価証券報告書の印字値で、濃い棒が最新期です。棒の長さは優劣を示しません。");
  });

  it("report charts: donut legend carries amounts; trend note states period, formula, source", () => {
    const source = read("src/components/company/report-charts.tsx");
    expect(source).toContain("割合は計算値（各区分 ÷ 合計）。円の大きさは優劣を示しません。出典：有価証券報告書。");
    expect(source).toContain("棒は有価証券報告書の印字値、線は計算値");
    expect(source).toContain("formatYen(s.amount)");
  });

  it("industry bar rows are ruled like the legend list", () => {
    const source = read("src/components/industry/industry-figures.tsx");
    expect(source).toContain("border-b border-border py-1.5 text-sm last:border-b-0");
  });
});
