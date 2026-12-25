import { describe, expect, it } from "vitest";
import { filingTables } from "@/lib/filing-tables-data";
import { readCapital, readLoanClasses } from "../scripts/pipeline/bank-figures.mjs";

const p = (text: string) => ({ type: "paragraph", text });
const t = (...rows: string[][]) => ({ type: "table", rows });
const END = "2026-03-31";
const DATES = ["", "2025年３月31日", "2026年３月31日"];

describe("a bank's 自己資本比率 (JCE-422)", () => {
  const domestic = (ratio: string[]) => [p("連結自己資本比率（国内基準）"), t(["", "", "（単位：億円、％）"], [...DATES, "比較"], ["１．連結自己資本比率（２／３）", ...ratio, "△0.36"], ["２．連結における自己資本の額", "6,051", "6,080", "29"], ["３．リスク・アセットの額", "59,597", "62,072", "2,474"])];

  it("is read as printed, without the column of changes", () => {
    expect(readCapital(domestic(["10.15", "9.79"]), END)).toEqual({ value: { scope: "連結", basis: "国内基準", periods: [{ date: "2025-03-31", ratio: "10.15" }, { date: END, ratio: "9.79" }] } });
  });

  it("is refused when the capital and the risk assets under it give another figure", () => {
    expect(readCapital(domestic(["10.15", "9.99"]), END)).toHaveProperty("reason");
  });

  it("carries the Tier 1 ratios under the international standard, and prefers the group to the bank alone", () => {
    const table = (scope: string, ratio: string) => t(["", "2026年３月31日"], ["１．", `${scope}総自己資本比率（４／７）`, ratio], ["２．", `${scope}Tier１比率（５／７）`, "11.69"], ["３．", `${scope}普通株式等Tier１比率（６／７）`, "11.69"], ["４．", `${scope}における総自己資本の額`, "3,193"], ["７．", "リスク・アセットの額", "24,681"]);
    expect(readCapital([p("単体自己資本比率（国際統一基準）"), table("単体", "12.93"), p("連結自己資本比率（国際統一基準）"), table("連結", "12.93")], END)).toEqual({ value: { scope: "連結", basis: "国際統一基準", periods: [{ date: END, ratio: "12.93", tier1: "11.69", cet1: "11.69" }] } });
  });

  it("is not taken from a table that sets a group beside its banks", () => {
    expect(readCapital([p("連結（単体）自己資本比率(国内基準)"), t(["", "2025年３月31日", "2026年３月31日"], ["１．連結（単体）自己資本比率（２／３）", "11.67", "11.34"], ["２．連結（単体）における自己資本の額", "6,805", "6,940"], ["３．リスク・アセットの額", "58,304", "61,184"])], END)).toHaveProperty("reason");
  });
});

describe("a bank's 資産の査定 (JCE-422)", () => {
  const classes = (...columns: number[]) => ["破産更生債権及びこれらに準ずる債権", "危険債権", "要管理債権", "正常債権"].map((name, i) => [name, ...columns.map((c) => (i === 3 ? "1,000" : String(c + i)))]);

  it("gives each bank its own columns", () => {
    const read = readLoanClasses([t(["債権の区分", "株式会社常陽銀行", "株式会社足利銀行"], ["2025年３月31日", "2026年３月31日", "2025年３月31日", "2026年３月31日"], ["金額(億円)", "金額(億円)", "金額（億円）", "金額（億円）"], ...classes(10, 20, 30, 40))], END, 300_000_000_000);
    expect("value" in read && read.value?.map((b) => [b.bank, b.periods.map((x) => [x.date, x.bankrupt])])).toEqual([["常陽銀行", [["2025-03-31", 1e9], [END, 2e9]]], ["足利銀行", [["2025-03-31", 3e9], [END, 4e9]]]]);
  });

  it("is not shown for a trust account, or for banks the filing leaves unnamed", () => {
    const one = t(["債権の区分", "2025年３月31日", "2026年３月31日"], ["金額(億円)", "金額(億円)"], ...classes(1, 2));
    expect(readLoanClasses([one], END, 200_000_000_000)).toHaveProperty("value");
    expect(readLoanClasses([one], END, 75_000_000_000_000)).toHaveProperty("reason");
    expect(readLoanClasses([one, one], END, 400_000_000_000)).toHaveProperty("reason");
  });
});

describe("the bank figures on file", () => {
  it("belong to the year of the filing, and りそな's trust account is not among them", () => {
    const banks = Object.entries(filingTables).filter(([, own]) => own.capitalRatio || own.loanClasses);
    expect(banks.length).toBeGreaterThan(75);
    expect(banks.filter(([, own]) => [own.capitalRatio, ...(own.loanClasses ?? [])].some((x) => x && !x.periods.some((q) => q.date === own.periodEnd))).map(([id]) => id)).toEqual([]);
    expect(filingTables["resona-holdings"]?.loanClasses).toBeUndefined();
  });
});
