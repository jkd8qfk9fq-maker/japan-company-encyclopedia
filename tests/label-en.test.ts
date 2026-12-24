import { describe, expect, it } from "vitest";
import { labelEn } from "@/lib/label-en";

describe("the English of a filing's label (JCE-362)", () => {
  it("puts known words together", () => {
    expect(labelEn("2026年３月期 （実績）")).toBe("FY ended Mar 2026 (Actual)");
    expect(labelEn("2025年度実績")).toBe("FY2025 actual");
    expect(labelEn("当連結会計年度 (計画)")).toBe("Current fiscal year (Plan)");
    expect(labelEn("連結ＲＯＩＣ")).toBeUndefined();
    expect(labelEn("その他の事業")).toBe("Other businesses");
    expect(labelEn("不動産賃貸事業")).toBe("Real estate leasing business");
    expect(labelEn("投下資本利益率（ＲＯＩＣ）")).toBe("Return on invested capital (ROIC)");
    expect(labelEn("連結売上高（百万円）")).toMatch(/^Consolidated .*\(¥ million\)$/);
  });
  it("leaves a label with one unknown word as printed", () => {
    for (const s of ["みらい創生事業", "2026年３月期 みらい", "時計関連", "constructor", "(注)"]) expect(labelEn(s)).toBeUndefined();
  });
});
