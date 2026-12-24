import { describe, expect, it } from "vitest";
import { excerpt, hitsOf, intersect, searchable, termsOf, type FilingMeta, type FilingSection } from "@/lib/filing-search";
import { bucketOf, BUCKETS, decodeList, encodeBucket, encodeList, fold, pairs, readPair } from "@/lib/filing-text-format";
import { buildFilingText, paragraphs } from "../scripts/filing-text/build.mjs";

/** Full-text search of the filings (JCE-372): what the build writes, the browser reads back, and only real matches show. */
describe("the index format", () => {
  it("round-trips lists of any gap", () => {
    for (const list of [[], [0], [0, 1, 2], [5, 200, 20_000, 3_000_000]]) expect(decodeList(encodeList(list))).toEqual(list);
    const bucket = encodeBucket([["為替", encodeList([3, 9])], ["替変", encodeList([9])]]);
    expect(readPair(bucket, "為替")).toEqual([3, 9]);
    expect(readPair(bucket, "替変")).toEqual([9]);
    expect(readPair(bucket, "原材")).toEqual([]);
  });

  it("indexes pairs of letters and digits, not punctuation and not two hiragana", () => {
    expect([...pairs(fold("為替の変動、ＡＩ など"))]).toEqual(["為替", "替の", "の変", "変動", "ai", "iな"]);
    for (const pair of ["為替", "ai", "髙島"]) expect(bucketOf(pair)).toBeLessThan(BUCKETS);
  });
});

const p = (text: string) => ({ type: "paragraph", text });
const line = (id: string, risks: string[], business: string[] = []) => ({ id, docId: `S100${id}`, periodEnd: "2026-03-31", sections: { BusinessRisksTextBlock: [risks.map(p)], DescriptionOfBusinessTextBlock: [business.map(p)] } });
const entry = (id: string, name: string, industry: string, original?: string) => ({
  id, name, industries: [{ industryId: industry, primary: true }],
  sources: [{ id: "yuho", docId: `S100${id}` }, ...(original ? [{ id: "yuho-original", docId: original }] : [])],
});

describe("building and searching", () => {
  const entries: Record<string, unknown> = { a: entry("a", "A社", "food"), b: entry("b", "B社", "steel", "S100ORIG"), c: { ...entry("c", "C社", "food"), sources: [] } };
  const { meta, texts, lists } = buildFilingText(
    [line("b", ["為替の変動により、業績に影響を受ける可能性があります。", "原材料の価格と為替の変動が影響します。", "地震などの災害の影響があります。"]), line("a", ["急激な為替変動が影響を及ぼす可能性があります。"], ["当社は食品を製造し、海外では為替の影響を受けます。"]), line("c", ["為替の変動が影響します。引用がない会社です。"])],
    (id: string) => entries[id],
  );
  const find = (query: string, sections: FilingSection[] = ["business", "issues", "risks", "analysis", "research"], industry: string | null = null) =>
    hitsOf(meta as FilingMeta, intersect(termsOf(query).flatMap((t) => [...pairs(t)]).map((x) => lists.get(x) ?? [])), new Set(sections), industry);

  it("leaves out a filing the entry does not cite, and links the original of a correction", () => {
    expect(meta.companies.map((c) => [c.id, c.pdf])).toEqual([["a", "S100a"], ["b", "S100ORIG"]]);
  });

  it("finds paragraphs with every word, by section and industry", () => {
    expect(find("為替").map((h) => [h.company.id, h.paragraphs.length])).toEqual([["a", 2], ["b", 2]]);
    expect(find("為替 原材料").map((h) => h.company.id)).toEqual(["b"]);
    expect(find("為替", ["business"]).map((h) => h.paragraphs)).toEqual([[{ section: "business", at: 0 }]]);
    expect(find("為替", undefined, "steel").map((h) => h.company.id)).toEqual(["b"]);
    const [hit] = find("地震");
    expect((texts.get("b") as Record<string, string[]>)[hit.paragraphs[0].section][hit.paragraphs[0].at]).toContain("地震");
    expect(find("洪水")).toEqual([]);
  });

  it("refuses a word it cannot look up", () => {
    expect(searchable("ある")).toBe(false);
    expect(searchable("株")).toBe(false);
    expect(searchable("ai")).toBe(true);
  });

  it("drops titles, tables, repeats and short lines", () => {
    expect(paragraphs([[p("３ 【事業等のリスク】"), { type: "table", rows: [["為替の変動による影響の一覧表"]] }, p("為替の変動が影響します。"), p("為替の変動が影響します。"), p("(1) 市場")]])).toEqual(["為替の変動が影響します。"]);
  });
});

describe("excerpt", () => {
  it("marks the words as printed, whatever their width, and none that is not there", () => {
    expect(excerpt("当社は生成 ＡＩを使います。", ["生成ai"])).toEqual([{ text: "当社は", mark: false }, { text: "生成 ＡＩ", mark: true }, { text: "を使います。", mark: false }]);
    expect(excerpt("為替に替変動", ["為替変動"])).toBeNull();
  });

  it("cuts a long paragraph around the first match and says so", () => {
    const pieces = excerpt(`${"あ".repeat(300)}為替${"い".repeat(300)}`, ["為替"])!;
    expect(pieces[0].text).toBe("…");
    expect(pieces.at(-1)!.text).toBe("…");
    expect(pieces.map((x) => x.text).join("").length).toBe(152);
    expect(pieces.some((x) => x.mark && x.text === "為替")).toBe(true);
  });
});
