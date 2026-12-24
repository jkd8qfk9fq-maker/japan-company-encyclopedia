import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HelpPage from "@/app/help/page";
import { figureEn } from "@/lib/figure-en";
import { buildNamesEn } from "@/lib/names-en-index";
import { PREFECTURES } from "@/lib/prefectures";
import { FIELD_IDS, FIELDS, FIELDS_EN, REVENUE_BANDS } from "@/lib/screening";
import { REGIONAL_ABSENCE } from "@/lib/regional-absence";
import type { Company } from "@/types/company";

/** JCE-355: the comparison and screening tools read in English with nothing left in Japanese. */
const JAPANESE = /[぀-ヿ一-鿿]/;

describe("english tools", () => {
  it("has English for every figure, band and absence reason", () => {
    for (const id of FIELD_IDS) {
      const { label, short, unit, missing } = FIELDS_EN[id];
      for (const text of [label, short, unit, missing]) {
        expect(text).not.toBe("");
        expect(text).not.toMatch(JAPANESE);
      }
    }
    for (const band of REVENUE_BANDS) expect(band.nameEn).toBe(figureBand(band.name));
    for (const reason of Object.values(REGIONAL_ABSENCE)) expect(reason.shortEn).not.toMatch(JAPANESE);
  });

  it("scales a typed amount to the unit it names, in both languages", () => {
    // ¥10 billion and 100億円 are one condition: a link shared across languages must mean the same.
    expect(10 * FIELDS_EN.revenue.scale).toBe(100 * FIELDS.revenue.scale);
    expect(7 * FIELDS_EN.salary.scale).toBe(700 * FIELDS.salary.scale);
    expect(FIELDS_EN.operatingCashFlow.scale).toBe(10 * FIELDS.operatingCashFlow.scale);
  });

  it("reads lengths of service and ages as printed", () => {
    expect(figureEn("18年11ヶ月")).toBe("18 years 11 months");
    expect(figureEn("43歳11ヶ月")).toBe("43 years 11 months old");
    expect(figureEn("40.5歳")).toBe("40.5 years old");
  });

  it("names prefectures, industries and filing labels, and leaves out what the dictionary lacks", () => {
    const company = {
      id: "a",
      nameEn: "Ａ　Ｃｏｒｐ．",
      financials: [{ periodEnd: "2026-03-31", revenueLabel: "売上高", netIncomeLabel: "辞書にない行名" }],
    } as unknown as Company;
    const names = buildNamesEn([company], [{ id: "food", name: "食品", nameEn: "Food" }], PREFECTURES.map((p) => p.name));
    expect(names.companies).toEqual({ a: "A Corp." });
    expect(names.labels["食品"]).toBe("Food");
    expect(names.labels["売上高"]).toBeTruthy();
    expect(names.labels["辞書にない行名"]).toBeUndefined();
    for (const p of PREFECTURES) expect(names.labels[p.name], p.name).toBeTruthy();
  });
});

describe("english help page", () => {
  it("leaves no Japanese outside the Japanese spans", () => {
    const html = renderToStaticMarkup(createElement(HelpPage)).replace(/<script[\s\S]*?<\/script>/g, "");
    // <T>'s spans hold plain text; a step's Japanese body also holds links, so it is cut up to its English twin.
    const english = html.replace(/<span data-l="ja">[\s\S]*?<\/span>(?=<span data-l="en")/g, "").replace(/<[^>]+>/g, "\n");
    expect(english.split("\n").filter((line) => JAPANESE.test(line))).toEqual([]);
    expect(english).toContain("Do I need to sign up?");
  });
});

function figureBand(name: string): string {
  return { "1兆円以上": "¥1 trillion or more", "1,000億〜1兆円": "¥100 billion to ¥1 trillion", "100億〜1,000億円": "¥10 billion to ¥100 billion", "100億円未満": "Under ¥10 billion" }[name] ?? "";
}
