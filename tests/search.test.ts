import { describe, expect, it } from "vitest";
import { normalizeForSearch } from "@/lib/search/normalize";
import { searchEntries, type SearchEntry } from "@/lib/search/search";

describe("normalizeForSearch", () => {
  it("folds half-width katakana, full-width Latin and case", () => {
    expect(normalizeForSearch("ｿﾆｰ")).toBe(normalizeForSearch("ソニー"));
    expect(normalizeForSearch("ＳＯＮＹ")).toBe("sony");
  });

  it("maps hiragana to katakana so a reading finds a katakana name", () => {
    expect(normalizeForSearch("とよた")).toBe("トヨタ");
  });

  it("drops spaces including the ideographic space", () => {
    expect(normalizeForSearch("三菱　商事")).toBe("三菱商事");
  });

  it("folds full-width digits in securities codes", () => {
    expect(normalizeForSearch("７２０３")).toBe("7203");
  });
});

// Synthetic entries: this tests ranking, not content.
const entry = (id: string, keys: string[], haystack: string, sortKey = keys[0]): SearchEntry => ({
  kind: "company",
  id,
  title: id,
  subtitle: "",
  href: `/companies/${id}`,
  keys: keys.map(normalizeForSearch),
  haystack: normalizeForSearch(haystack),
  sortKey,
});

describe("searchEntries", () => {
  const entries = [
    entry("a", ["アルファ電機"], "アルファ電機 電池"),
    entry("b", ["電池工業"], "電池工業"),
    entry("c", ["電池"], "電池"),
  ];

  it("puts an exact key first, then a name that starts with the query, then text that only mentions it", () => {
    expect(searchEntries(entries, "電池").map((e) => e.id)).toEqual(["c", "b", "a"]);
  });

  it("lists the company named by the query above one whose business text mentions it (トヨタ, 2026-11-23)", () => {
    const list = [entry("kamei", ["カメイ"], "カメイ トヨタ車の販売"), entry("toyota", ["トヨタ自動車"], "トヨタ自動車"), entry("mtoyota", ["豊田通商"], "豊田通商 トヨタグループ")];
    expect(searchEntries(list, "トヨタ").map((e) => e.id)).toEqual(["toyota", "kamei", "mtoyota"]);
  });

  it("orders by the reading when one is given, hiragana and katakana alike", () => {
    const list = [
      entry("sa", ["サービス"], "自動車", "さーびす"),
      entry("a", ["アイシン"], "自動車"),
      entry("ka", ["カ"], "自動車", "かいしゃ"),
    ];
    expect(searchEntries(list, "自動車").map((e) => e.id)).toEqual(["a", "ka", "sa"]);
  });

  it("treats space-separated words as an AND search across name and business text (JCE-242)", () => {
    const list = [
      entry("parts", ["アイシン"], "アイシン 自動車 部品"),
      entry("maker", ["トヨタ自動車"], "トヨタ自動車 完成車の製造"),
      entry("other-parts", ["部品商事"], "部品商事 住宅"),
    ];
    expect(searchEntries(list, "自動車 部品").map((e) => e.id)).toEqual(["parts"]);
    expect(searchEntries(list, "自動車　部品").map((e) => e.id)).toEqual(["parts"]);
  });

  it("returns nothing for an empty query", () => {
    expect(searchEntries(entries, "  ")).toEqual([]);
  });
});
