import { describe, expect, it } from "vitest";
import {
  affiliatesOf,
  rereadAffiliates,
  columnsOf,
  leadingLabel,
  majorShareholdersOf,
  ownershipOf,
  parseCsv,
  percentOf,
  relationLabel,
} from "../scripts/pipeline/shareholders/extract-shareholders.mjs";
import { shareholdersFileSchema } from "../scripts/pipeline/shareholders/schema.mjs";

/** The shareholder and group-company extractor (JCE-326). Every fixture is invented: no real person or company. */

const row = (element: string, context: string, value: string, name = "") => ({ 要素ID: `jpcrp_cor:${element}`, 項目名: name, コンテキストID: context, 値: value });
const rank = (n: number, name: string, shares: string, ratio: string, instant = "CurrentYearInstant") => [
  row("NameMajorShareholders", `${instant}_No${n}MajorShareholdersMember`, name),
  row("NumberOfSharesHeld", `${instant}_No${n}MajorShareholdersMember`, shares),
  row("ShareholdingRatio", `${instant}_No${n}MajorShareholdersMember`, ratio),
];

describe("percentOf — the tagged ratio as printed, by moving the decimal point", () => {
  it.each([
    ["0.1956", "19.56"],
    ["0.05", "5"],
    ["0.0500", "5.00"],
    ["1", "100"],
    ["0.0005", "0.05"],
    ["0.123456", "12.3456"],
  ])("%s → %s", (filed, printed) => expect(percentOf(filed)).toBe(printed));
  it("refuses what is not a filed number", () => {
    expect(percentOf("－")).toBeNull();
    expect(percentOf("-0.1")).toBeNull();
  });
});

describe("parseCsv", () => {
  it("reads EDINET's quoted, tab-separated rows", () => {
    const text = '\uFEFF"要素ID"\t"コンテキストID"\t"値"\r\n"jpcrp_cor:NameMajorShareholders"\t"CurrentYearInstant_No1MajorShareholdersMember"\t"架空商事株式会社"\r\n';
    expect(parseCsv(text)).toEqual([{ 要素ID: "jpcrp_cor:NameMajorShareholders", コンテキストID: "CurrentYearInstant_No1MajorShareholdersMember", 値: "架空商事株式会社" }]);
  });
});

describe("majorShareholdersOf", () => {
  const rows = [
    ...rank(1, "架空信託銀行株式会社（信託口）", "1200000", "0.1956"),
    ...rank(2, "試験 太郎", "300000", "0.0500"),
    row("NumberOfSharesHeld", "CurrentYearInstant", "1500000"),
    row("ShareholdingRatio", "CurrentYearInstant", "0.2456"),
  ];

  it("keeps each rank's printed name, shares and ratio, and the 計 row", () => {
    const { value, dropped } = majorShareholdersOf(rows);
    expect(dropped).toBe(0);
    expect(value).toEqual({
      instant: "CurrentYearInstant",
      rows: [
        { rank: 1, name: "架空信託銀行株式会社（信託口）", shares: "1200000", ratio: { filed: "0.1956", percent: "19.56" } },
        { rank: 2, name: "試験 太郎", shares: "300000", ratio: { filed: "0.0500", percent: "5.00" } },
      ],
      total: { shares: "1500000", ratio: { filed: "0.2456", percent: "24.56" } },
    });
  });

  it("drops a rank without a ratio and counts it — the ratio is never derived from the shares", () => {
    const { value, dropped, ranksSeen } = majorShareholdersOf([...rows, ...rank(3, "架空物産株式会社", "100000", "－")]);
    expect(ranksSeen).toBe(3);
    expect(dropped).toBe(1);
    expect(value?.rows.map((r: { rank: number }) => r.rank)).toEqual([1, 2]);
  });

  it("drops a name with U+FFFD", () => {
    expect(majorShareholdersOf(rank(1, "架空\uFFFD商事", "1", "0.1")).dropped).toBe(1);
  });

  it("reads a table tagged at the record date, and not one tagged at the prior year", () => {
    expect(majorShareholdersOf(rank(1, "架空商事株式会社", "10", "0.1", "RecordDateInstant")).value?.instant).toBe("RecordDateInstant");
    expect(majorShareholdersOf(rank(1, "架空商事株式会社", "10", "0.1", "Prior1YearInstant")).value).toBeNull();
  });
});

describe("ownershipOf — 【所有者別状況】", () => {
  const ctx = "CurrentYearInstant_OrdinaryShareMember";
  const rows = [
    row("NumberOfShareholdersNationalAndLocalGovernments", ctx, "－", "株主数－政府及び地方公共団体"),
    row("NumberOfShareholdersFinancialInstitutions", ctx, "12", "株主数－金融機関"),
    row("NumberOfSharesHeldNumberOfUnitsFinancialInstitutions", ctx, "3456", "所有株式数－金融機関"),
    row("PercentageOfShareholdingsFinancialInstitutions", ctx, "0.3456", "所有株式数の割合－金融機関"),
    row("NumberOfShareholdersTotal", ctx, "1000", "株主数－計"),
    row("NumberOfShareholdersFinancialInstitutions", "Prior1YearInstant_OrdinaryShareMember", "99", "株主数－金融機関"),
  ];

  it("keeps printed values, 「－」 as null, and gives the 計 row no ratio it does not tag", () => {
    expect(ownershipOf(rows)).toEqual([{
      instant: "CurrentYearInstant",
      shareClass: "OrdinaryShareMember",
      rows: [
        { category: "government", label: "政府及び地方公共団体", shareholders: null, units: null, ratio: null },
        { category: "financial-institutions", label: "金融機関", shareholders: "12", units: "3456", ratio: { filed: "0.3456", percent: "34.56" } },
        { category: "total", label: "計", shareholders: "1000", units: null, ratio: null },
      ],
    }]);
  });

  it("is absent when only the text block is filed", () => {
    expect(ownershipOf([row("ShareholdingByShareholderCategoryTextBlock", "FilingDateInstant", "<p>…</p>")])).toBeNull();
  });
});

const table = (rows: string[], before = "") => `${before}<table>${rows.join("")}</table>`;
const tr = (...cells: string[]) => `<tr>${cells.map((c) => (c.startsWith("<td") ? c : `<td>${c}</td>`)).join("")}</tr>`;
const HEAD = tr("名称", "住所", "資本金(百万円)", "主要な事業の内容", "議決権の所有割合(％)", "関係内容");

describe("affiliatesOf — 【関係会社の状況】 from the inline XBRL table", () => {
  it("keeps printed cells, takes the group from the label rows, skips summaries", () => {
    const html = table([
      HEAD,
      tr("(連結子会社)", "", "", "", "", ""),
      tr("架空工業株式会社(注)２", "東京都千代田区", "300", "部品の製造", "100.0〔20.0〕", "役員の兼任"),
      tr("その他3社", "", "", "", "", ""),
      tr("(持分法適用関連会社)", "", "", "", "", ""),
      tr("Fictional Trading Co., Ltd.", "米国 デラウェア州", "千米ドル 1,000", "販売", "35.0", "―"),
    ]);
    const { value, stats } = affiliatesOf(html);
    expect(value).toEqual([
      { name: "架空工業株式会社", address: "東京都千代田区", capital: "300", capitalHeader: "資本金(百万円)", business: "部品の製造", voting: [{ header: "議決権の所有割合(％)", printed: "100.0〔20.0〕" }], relation: "subsidiary", relationLabel: "連結子会社" },
      { name: "Fictional Trading Co., Ltd.", address: "米国 デラウェア州", capital: "千米ドル 1,000", capitalHeader: "資本金(百万円)", business: "販売", voting: [{ header: "議決権の所有割合(％)", printed: "35.0" }], relation: "associate", relationLabel: "持分法適用関連会社" },
    ]);
    expect(stats).toMatchObject({ targetTables: 1, dataRows: 2, kept: 2, dropped: 0, summaryRows: 1, labelRows: 2 });
  });

  it("drops a row whose columns cannot be identified, and counts why — nothing is filled in", () => {
    const html = table([
      HEAD,
      tr("架空電機株式会社", "大阪市北区", "100", "電機", "51.0", "―"),
      tr("架空化学株式会社", "名古屋市中区", "化学", "60.0"),
      tr("", "横浜市西区", "50", "物流", "100.0", "―"),
      tr("架空食品株式会社", "札幌市中央区", "10", "食品", "", "―"),
    ]);
    const { value, stats } = affiliatesOf(html);
    expect(value?.map((a: { name: string }) => a.name)).toEqual(["架空電機株式会社"]);
    expect(stats.dropped).toBe(3);
    expect(stats.dropReasons).toEqual({ 列数が見出しと違う: 1, 名称が空: 1, 議決権割合が空: 1 });
  });

  it("applies a unit line to the rows under it until the next one", () => {
    const html = table([
      tr("名称", "住所", "資本金", "主要な事業の内容", "議決権の所有割合(％)", "関係内容"),
      tr("", "", "百万円", "", "", ""),
      tr("架空システム株式会社", "東京都港区", "80", "ソフトウェア", "100", "―"),
      tr("", "", "千タイバーツ", "", "", ""),
      tr("FICTIONAL SYSTEMS CO.,LTD.", "タイ王国", "3,000", "ソフトウェア", "49", "―"),
    ]);
    expect(affiliatesOf(html).value?.map((a: { capitalHeader: string }) => a.capitalHeader)).toEqual(["資本金／百万円", "資本金／千タイバーツ"]);
  });

  it("keeps a two-line voting heading's sub-columns apart and a colspan name together", () => {
    const html = table([
      tr('<td colspan="2">名称</td>', "住所", "資本金又は出資金(千円)", "主要な事業の内容", '<td colspan="2">議決権の所有(被所有)割合</td>', "関係内容"),
      tr('<td colspan="2">名称</td>', "住所", "資本金又は出資金(千円)", "主要な事業の内容", "所有割合(％)", "被所有割合(％)", "関係内容"),
      tr("架空海運㈱", "(注）２", "東京都港区", "10,000", "海運業", "51.0", "―", "―"),
      tr("架空観光㈱", "架空別名㈱", "東京都大島町", "10,000", "ホテル業", "100.0", "―", "―"),
    ]);
    const { value, stats } = affiliatesOf(html);
    expect(value).toHaveLength(1);
    expect(value?.[0]).toMatchObject({ name: "架空海運㈱", voting: [{ header: "議決権の所有(被所有)割合／所有割合(％)", printed: "51.0" }, { header: "議決権の所有(被所有)割合／被所有割合(％)", printed: "―" }] });
    expect(stats.dropReasons).toEqual({ 結合列の値が食い違う: 1 });
  });

  it("takes a group printed in front of the name, or as the heading above the table, and none from an unknown label", () => {
    expect(affiliatesOf(table([HEAD, tr("（連結子会社） 架空銀行株式会社", "横浜市西区", "1,000", "銀行業", "100", "―")])).value?.[0])
      .toMatchObject({ name: "架空銀行株式会社", relation: "subsidiary" });
    expect(affiliatesOf(table([HEAD, tr("架空開発㈱", "千葉市", "10", "開発", "被所有 52.9", "―")], "<p>（親会社）</p>")).value?.[0].relation).toBe("parent");
    const unknown = affiliatesOf(table([HEAD, tr("(連結子会社)", "", "", "", "", ""), tr("架空一㈱", "a", "1", "b", "100", ""), tr("(持分法適用会社)", "", "", "", "", ""), tr("架空二㈱", "a", "1", "b", "20", "")]));
    expect(unknown.value?.map((a: { relation: string | null }) => a.relation)).toEqual(["subsidiary", null]);
  });

  it("does not read a note sentence as a group heading", () => {
    expect(affiliatesOf(table([HEAD, tr("架空商事㈱", "東京都", "10", "卸売", "100", "")], "<p>（注）1. 連結子会社のうち特定子会社に該当します。</p>")).value?.[0].relation).toBeNull();
  });

  it("skips tables without the five headings", () => {
    expect(affiliatesOf(table([tr("① 売上高", "1,000", "百万円")])).stats.targetTables).toBe(0);
    expect(columnsOf(["名称", "住所", "主要な事業の内容", "議決権の所有割合"])).toBeNull();
  });

  it("knows the printed group labels", () => {
    expect(relationLabel("(1)連結子会社")).toEqual({ label: "連結子会社", relation: "subsidiary" });
    expect(relationLabel("持分法適用会社")).toBeNull();
    expect(leadingLabel("（親会社） 架空ホールディングス㈱")).toEqual({ label: "親会社", relation: "parent", rest: "架空ホールディングス㈱" });
    expect(leadingLabel("（株）架空")).toBeNull();
  });
});

describe("a group label whose row prints something else beside it (JCE-405)", () => {
  it("is a label, never a company, and ends the group above it", () => {
    const html = table([HEAD, tr("(連結子会社)", "札幌市", "10", "飲料", "100.0", ""), tr("架空一㈱", "札幌市", "10", "飲料", "100.0", ""), tr("(その他の関係会社)", "", "", "", "（被所有）", ""), tr("架空二㈱", "東京都", "5", "投資", "43.1", "")]);
    expect(affiliatesOf(html).value?.map((a: { name: string; relationLabel: string | null }) => [a.name, a.relationLabel])).toEqual([["架空一㈱", "連結子会社"], ["架空二㈱", "その他の関係会社"]]);
  });
  it("reads the kept table again, keeping the text read before", () => {
    const row = (name: string, printed: string, relationLabel: string | null) => ({ name, address: "東京都", capital: "5", capitalHeader: "資本金", business: "投資", voting: [{ header: "議決権", printed }], relation: relationLabel && "subsidiary", relationLabel });
    const rows = [["名称", "住所", "資本金", "事業の内容", "議決権の割合", "関係内容"], ["(親会社)", "", "", "(持株)", "", ""], ["架空\n親㈱", "東京都", "5", "投資", "被所有\n52.0", ""]];
    const again = rereadAffiliates([row("架空親㈱", "被所有 52.0", "連結子会社")], [{ type: "table", rows }]);
    expect(again).toEqual([{ ...row("架空親㈱", "被所有 52.0", "親会社"), relation: "parent" }]);
    expect(rereadAffiliates([row("架空親㈱", "被所有 52.0", null), row("表にない㈱", "1", null)], [{ type: "table", rows }])).toBeNull();
  });
});

describe("shareholdersFileSchema", () => {
  const valid = {
    companyId: "fictional-industries",
    source: { docId: "S100ABCD", periodEnd: "2026-03-31", documentTypes: ["csv"] },
    majorShareholders: { instant: "CurrentYearInstant", rows: [{ rank: 1, name: "架空商事株式会社", shares: "100", ratio: { filed: "0.1", percent: "10" } }], total: null },
    ownership: null,
    affiliates: null,
  };
  const without = (patch: (f: typeof valid) => unknown) => shareholdersFileSchema.safeParse(patch(structuredClone(valid))).success;

  it("accepts a file with a source and one part", () => expect(shareholdersFileSchema.safeParse(valid).success).toBe(true));
  it("refuses a missing or malformed source", () => {
    expect(without((f) => ({ ...f, source: undefined }))).toBe(false);
    expect(without((f) => ({ ...f, source: { ...f.source, docId: "ABC" } }))).toBe(false);
    expect(without((f) => ({ ...f, source: { ...f.source, periodEnd: null } }))).toBe(false);
  });
  it("takes a 訂正 target only as a docId, or null when the filing tags something else", () => {
    const source = (extra: object) => without((f) => ({ ...f, source: { ...f.source, filedAt: "2026-06-25", ...extra } }));
    expect(source({ amendsDocId: "S100WXYZ" })).toBe(true);
    expect(source({ amendsDocId: null })).toBe(true);
    expect(source({ amendsDocId: "E36431" })).toBe(false);
    expect(source({ filedAt: "2026/06/25" })).toBe(false);
  });
  it("refuses an empty name, U+FFFD and an unknown key", () => {
    expect(without((f) => { f.majorShareholders.rows[0].name = "  "; return f; })).toBe(false);
    expect(without((f) => { f.majorShareholders.rows[0].name = "架空\uFFFD"; return f; })).toBe(false);
    expect(without((f) => ({ ...f, marketValue: "1" }))).toBe(false);
  });
  it("refuses a ratio that is not a filed number", () => {
    expect(without((f) => { f.majorShareholders.rows[0].ratio.filed = "約10"; return f; })).toBe(false);
  });
  it("refuses a file with nothing extracted", () => {
    expect(without((f) => ({ ...f, majorShareholders: null }))).toBe(false);
  });
});
