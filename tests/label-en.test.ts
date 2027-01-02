import { describe, expect, it } from "vitest";
import { labelEn } from "@/lib/label-en";
import { figuresOnlyNoteText } from "@/lib/release";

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

describe("places in the filings' tables (JCE-414)", () => {
  it("reads 中国 as the country, and puts known places together", () => {
    const cases: [string, string][] = [
      ["中国", "China"], ["その他アジア", "Other Asia"], ["その他のアジア", "Other Asia"], ["アジアその他", "Asia and others"], ["中国その他", "China and others"], ["アジア他", "Asia and others"], ["アジア・その他", "Asia and others"],
      ["アジア(中国を除く)", "Asia (excluding China)"], ["アジア（中国・タイを除く）", "Asia (excluding China and Thailand)"], ["中国(香港含む)", "China (including Hong Kong)"],
      ["欧州・中東・アフリカ", "Europe, Middle East and Africa"], ["その他の地域", "Other regions"], ["北米(注)1", "North America"], ["その他海外", "Other overseas"],
    ];
    for (const [ja, en] of cases) expect(labelEn(ja), ja).toBe(en);
  });

  it("leaves a place it does not know, and a business, as printed", () => {
    for (const ja of ["環インド洋", "アジア・某地域", "不動産・建設", "その他サービス"]) expect(labelEn(ja), ja).toBeUndefined();
  });
});

describe("the note of a figures-only page (JCE-479)", () => {
  const financials = [{ periodEnd: "2025-03-31", fiscalYear: "2025年3月期" }] as Parameters<typeof figuresOnlyNoteText>[0]["financials"];
  it("is read in English with its dates, with or without a delisting date", () => {
    expect(labelEn(figuresOnlyNoteText({ financials }, "2025-09-29"))).toBe("A formerly listed company (delisted on Sep 29, 2025). This page carries financial figures only, from the annual securities report for the FY ended Mar 2025.");
    expect(labelEn(figuresOnlyNoteText({ financials }))).toMatch(/^A formerly listed company\. /);
  });
});
