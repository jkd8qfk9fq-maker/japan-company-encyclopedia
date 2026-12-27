import { describe, expect, it } from "vitest";
import { actOf, cellsOf, companyOf, GO_KEYS, isPrimarySource } from "../src/lib/research-panel";

/** JCE-444: the keys, the page's company, primary sources only, and tables that land under their own headings. */
describe("the research panel", () => {
  it("answers its keys and leaves the browser's own alone", () => {
    expect(actOf("/", false, false)).toEqual({ type: "search" });
    expect(actOf("P", false, false)).toEqual({ type: "panel" });
    expect(actOf("p", false, true)).toBeNull();
    expect(actOf("s", false, false)).toBeNull();
    for (const g of GO_KEYS) expect(actOf(g.key, true, false)).toEqual({ type: "go", href: g.href });
    expect(actOf("z", true, false)).toBeNull();
    expect(new Set(GO_KEYS.map((g) => g.key)).size).toBe(GO_KEYS.length);
  });

  it("knows which company a page is about", () => {
    expect(["/companies/toyota", "/companies/toyota/", "/companies/toyota/report", "/companies", "/industries/toyota"].map(companyOf)).toEqual(["toyota", "toyota", "toyota", null, null]);
  });

  it("lists primary sources by host, not by likeness", () => {
    expect(isPrimarySource("https://disclosure2.edinet-fsa.go.jp/WZEK0040.aspx?S100")).toBe(true);
    expect(isPrimarySource("https://www.e-stat.go.jp/x")).toBe(true);
    expect(["https://ja.wikipedia.org/wiki/x", "https://edinet-fsa.go.jp.example.com/", "http://www.e-stat.go.jp/", "/companies"].map(isPrimarySource)).toEqual([false, false, false, false]);
  });

  it("keeps figures under their headings where cells are merged", () => {
    const cell = (text: string, colSpan = 1, rowSpan = 1) => ({ text, colSpan, rowSpan });
    expect(cellsOf([[cell("会社", 1, 2), cell("売上高", 2)], [cell("前"), cell("後")], [cell("A"), cell("1"), cell("2")]])).toEqual([["会社", "売上高", ""], ["", "前", "後"], ["A", "1", "2"]]);
  });
});
