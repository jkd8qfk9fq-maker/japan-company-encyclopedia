import { describe, expect, it } from "vitest";
import data from "@/data/gbiz-records.json";
import { gbizRecordsSchema } from "@/lib/content/schemas";
import { requireDownloadToken } from "../scripts/pipeline/external/gbizinfo-download.mjs";
import { groupRecords, rowsByCompany, sameName, sumUpProcurement } from "../scripts/pipeline/external/gbizinfo-records.mjs";

/** 国の記録 (JCE-447). Rows are synthetic; only the last block reads the published file. */
const award = (over: Record<string, string>) => ({ 証明日: "", 名称: "架空の認定", 部門: "", 発行元: "架空省", 備考: "", ...over });
const contract = (over: Record<string, string>) => ({ 受注日: "2025-04-01", 件名: "架空の業務", 落札価格: "1000", 組織名: "架空庁", ...over });

describe("groupRecords", () => {
  it("puts the years of one award on one line, whether the date or 部門 carries them", () => {
    expect(groupRecords([award({ 部門: "２０１６" }), award({ 部門: "２０１９" }), award({ 証明日: "2021-06-01" })])).toEqual([
      { title: "架空の認定", issuer: "架空省", years: [2021, 2019, 2016] },
    ]);
  });
  it("keeps classes apart, gives no year where none is printed, and drops a row without a name", () => {
    expect(groupRecords([award({ 備考: "３段階目" }), award({ 部門: "大臣表彰", 証明日: "2020-01-24" }), award({ 名称: "" })])).toEqual([
      { title: "架空の認定", issuer: "架空省", detail: "大臣表彰", years: [2020] },
      { title: "架空の認定", issuer: "架空省", detail: "３段階目", years: [] },
    ]);
  });
});

describe("sumUpProcurement", () => {
  it("counts, and keeps a blank price blank and a zero a zero", () => {
    const p = sumUpProcurement([contract({}), contract({ 受注日: "2026-02-01", 落札価格: "" }), contract({ 受注日: "2024-02-01", 落札価格: "0" })])!;
    expect(p.total).toBe(3);
    expect(p.byYear).toEqual([{ year: 2024, count: 1 }, { year: 2025, count: 1 }, { year: 2026, count: 1 }]);
    expect(p.recent.map((r) => r.price)).toEqual([null, 1000, 0]);
    expect(p.largest).toEqual([]);
  });
  it("lists the largest only when there are more than the newest ones show", () => {
    const p = sumUpProcurement(Array.from({ length: 12 }, (_, i) => contract({ 落札価格: String(i) })))!;
    expect(p.recent).toHaveLength(8);
    expect(p.largest.map((r) => r.price)).toEqual([11, 10, 9, 8, 7]);
  });
});

describe("matching", () => {
  it("takes rows by 法人番号 only, and refuses a file that lacks a column", async () => {
    const targets = new Map([["9000000000001", "synthetic-alpha"]]);
    const header = ["法人番号", "商号または名称", "証明日", "名称", "発行元"];
    async function* rows(...r: string[][]) { yield* r; }
    const found = await rowsByCompany(rows(header, ["9000000000001", "架空", "", "認定", "架空省"], ["9000000000009", "架空", "", "認定", "架空省"]), "certification", targets);
    expect([...found.keys()]).toEqual(["synthetic-alpha"]);
    await expect(rowsByCompany(rows(["法人番号", "名称"]), "certification", targets)).rejects.toThrow("列がありません");
  });
  it("tells a changed name from the same name in other widths", () => {
    expect(sameName("ＴＤＫ株式会社", "TDK株式会社")).toBe(true);
    expect(sameName("ＴＩＳＩ株式会社", "TIS株式会社")).toBe(false);
  });
  it("sends the token without the line break it was pasted with", () => {
    expect(requireDownloadToken({ GBIZINFO_API_TOKEN: " synthetic\n" })).toBe("synthetic");
    expect(() => requireDownloadToken({ GBIZINFO_API_TOKEN: " \n" })).toThrow("GBIZINFO_API_TOKEN");
  });
});

describe("the published file", () => {
  it("fits its schema", () => {
    expect(Object.keys(gbizRecordsSchema.parse(data).companies).length).toBeGreaterThan(1500);
  });
});
