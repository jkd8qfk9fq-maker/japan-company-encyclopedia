import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CompareRow } from "@/lib/compare";
import { toCsv, toJson } from "@/lib/csv";
import type { ScreeningRow } from "@/lib/screening";
import { compareTable, CSV_MAX_ROWS, screeningTable, type CsvText } from "@/lib/tool-csv";
import { formatChange } from "@/lib/utils/format";

/** JCE-356: a file says what the page says — the same rows, unrounded, with units, 計算値, the date and the page. */
const ja: CsvText = { en: false, company: (_id, name) => name, label: (s) => s, f: (s) => s };
const row = (id: string, extra: Partial<ScreeningRow> = {}) =>
  ({ id, name: id, industries: ["food"], prefecture: "東京都", fiscalYear: "2026年3月期", revenue: 123456789, growth5y: 1.2, netMargin: null, overseas: null, employees: 10, topLine: null, operatingMargin: null, equityRatio: null, operatingCashFlow: null, growthStreak: null, salary: null, ...extra }) as ScreeningRow;

describe("tool downloads", () => {
  it("has no way to a quarterly figure: nothing that builds or writes these files reads one", () => {
    const built = ["src/lib/tool-csv.ts", "src/lib/csv.ts", "src/lib/screening.ts", "src/lib/screening-more.ts", "src/lib/screening-figures.ts", "src/lib/screening-index.ts", "src/lib/compare.ts", "src/lib/compare-index.ts", "src/lib/figure-image.ts", "src/lib/financial-summary.ts"];
    for (const file of built) expect(readFileSync(file, "utf8"), file).not.toMatch(/quarterlyEarnings/);
  });

  it("quotes what a CSV must quote and never starts a formula from text", () => {
    const csv = toCsv([['a,"b"\n', "=1+1", -5, null]]);
    expect(csv).toBe('\uFEFF"a,""b""\n",\'=1+1,-5,\r\n');
  });

  it("writes the shown figures in full, a missing one as blank, and names a line that is not 売上高", () => {
    const names = new Map([["food", "食品"]]);
    const table = screeningTable([row("a"), row("bank", { topLine: "経常収益" })], ["revenue", "netMargin"], names, "2026-12-25", ja);
    expect(table[1]).toEqual(["企業", "業界", "本社の都道府県", "決算期", "売上高でない場合の項目名", "売上高（円）", "純利益率（%・計算値）", "ページ"]);
    expect(table[2]).toEqual(["a", "食品", "東京都", "2026年3月期", null, 123456789, null, "https://kigyo-hyakka.com/companies/a/"]);
    expect(table[3][4]).toBe("経常収益");
    const json = JSON.parse(toJson(table));
    expect(json.note).toContain("2026-12-25");
    expect(json.rows[0]["売上高（円）"]).toBe(123456789);
    expect(json.rows[0]["純利益率（%・計算値）"]).toBeNull();
  });

  it("is cut at the stated number of companies", () => {
    const many = Array.from({ length: CSV_MAX_ROWS + 5 }, (_, i) => row(`c${i}`));
    expect(screeningTable(many, ["employees"], new Map(), "2026-12-25", ja)).toHaveLength(CSV_MAX_ROWS + 2);
  });

  it("puts each compared company in a column with its source", () => {
    const company = { id: "a", name: "A", fiscalYear: "2026年3月期", source: { title: "有報", url: "https://example.com/a.pdf" } } as CompareRow;
    const table = compareTable([company], [{ label: "売上高（円）", note: "売上収益", values: [100] }], "2026-12-25", ja);
    expect(table).toContainEqual(["売上高（円）", "売上収益", 100]);
    expect(table).toContainEqual(["出典", "", "https://example.com/a.pdf"]);
  });

  it("marks a decrease with ▲ and never an increase", () => {
    expect(formatChange(0.032)).toBe("+3.2%");
    expect(formatChange(-0.032)).toBe("▲3.2%");
    expect(formatChange(-0.0001)).toBe("0.0%");
  });
});
