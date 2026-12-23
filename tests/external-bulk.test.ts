import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { externalDataRecordSchema } from "@/lib/content/external-data-schemas";
import { SOURCE_ATTRIBUTIONS } from "@/types/external-data";
import { GbizinfoConfigError, GbizinfoStopError } from "../scripts/pipeline/external/gbizinfo-client.mjs";
import {
  GBIZINFO_DOWNLOAD_KINDS,
  GbizinfoDownloadFormatError,
  buildDownloadRequest,
  convertDownloadRows,
  downloadKind,
  parseCsvStream,
  requireDownloadToken,
  toIsoDate,
} from "../scripts/pipeline/external/gbizinfo-download.mjs";
import {
  ESTAT_TABLE_CANDIDATES,
  EstatDataError,
  INDUSTRY_STAT_CANDIDATES,
  convertStatsData,
} from "../scripts/pipeline/external/estat-industry.mjs";
import { ESTAT_CREDIT } from "../scripts/pipeline/external/estat-client.mjs";

/**
 * JCE-324: the gBizINFO download route and the e-Stat industry-statistics foundation. Every fixture is SYNTHETIC —
 * made-up names, dummy 13-digit numbers starting with 9, made-up values — and no test reaches a real server.
 */

const collect = async (chunks: Iterable<string | Uint8Array>) => {
  const rows: string[][] = [];
  for await (const row of parseCsvStream(chunks)) rows.push(row);
  return rows;
};
async function* toRows(rows: string[][]) {
  yield* rows;
}

const FAKE_TOKEN = "synthetic-token-not-real";

describe("parseCsvStream", () => {
  it("handles quotes, doubled quotes, commas and line breaks inside a field", async () => {
    const csv = 'a,b,c\r\n"架空, 株式会社","いう""引用""",x\r\n"1行目\n2行目",,z\n';
    expect(await collect([csv])).toEqual([
      ["a", "b", "c"],
      ["架空, 株式会社", 'いう"引用"', "x"],
      ["1行目\n2行目", "", "z"],
    ]);
  });

  it("does not depend on where the chunks break (bytes split mid-character, \\r\\n split, quote split)", async () => {
    const csv = '\uFEFF法人番号,名称\r\n9000000000001,"架空""商事""\r\n二行"\r\n9000000000002,\r\n';
    const bytes = new TextEncoder().encode(csv);
    const whole = await collect([bytes]);
    expect(whole).toEqual([
      ["法人番号", "名称"],
      ["9000000000001", '架空"商事"\r\n二行'],
      ["9000000000002", ""],
    ]);
    const oneByte = Array.from(bytes, (b) => Uint8Array.of(b));
    expect(await collect(oneByte)).toEqual(whole);
  });

  it("keeps blank fields, skips blank lines, and reads a last row without a newline", async () => {
    expect(await collect(["a,,c\n\n,b,\nx,y"])).toEqual([
      ["a", "", "c"],
      ["", "b", ""],
      ["x", "y"],
    ]);
  });

  it("fails on an unterminated quote and on bytes that are not UTF-8", async () => {
    await expect(collect(['a,"open\n'])).rejects.toBeInstanceOf(GbizinfoDownloadFormatError);
    await expect(collect([Uint8Array.of(0x82, 0xa0)])).rejects.toThrow(); // S-JIS あ
  });
});

const targets = new Map([
  ["9000000000001", "synthetic-alpha"],
  ["9000000000002", "synthetic-beta"],
]);

const subsidyRows = [
  ["法人番号", "法人名", "認定日", "補助金等", "金額", "府省"],
  ["9000000000001", "架空アルファ株式会社", "2025/4/1", "架空補助事業A", "1,200,000", "架空省"],
  ["9999999999999", "対象外の架空法人", "2025-04-01", "対象外事業", "5", "架空省"],
  ["9000000000002", "架空ベータ株式会社", "", "架空補助事業B", "", ""],
  ["9000000000002", "架空ベータ株式会社", "令和7年", "", "金額不明", "架空省"],
];

describe("convertDownloadRows", () => {
  it("keeps only target companies and makes one record per non-blank item", async () => {
    const { companies, stats } = await convertDownloadRows(toRows(subsidyRows), { kind: "subsidy", targets, retrievedAt: "2026-12-19" });
    expect(Object.keys(companies).sort()).toEqual(["synthetic-alpha", "synthetic-beta"]);
    expect(stats).toMatchObject({ rows: 4, matchedRows: 3, records: 3, skippedBlank: 2, skippedNonNumeric: 1 });

    const alpha = companies["synthetic-alpha"];
    expect(alpha.map((r) => [r.dataItem, r.value])).toEqual([
      ["title", "架空補助事業A"],
      ["amount", 1200000],
    ]);
    expect(alpha[0]).toMatchObject({
      corporateNumber: "9000000000001",
      sourceId: "gbizinfo",
      sourceUrl: "https://info.gbiz.go.jp/hojin/DownloadTop",
      dataCategory: "subsidy",
      valueKind: "printed",
      retrievedAt: "2026-12-19",
      publishedAt: "2025-04-01",
      verificationStatus: "officially-verified",
      licenseClass: SOURCE_ATTRIBUTIONS.gbizinfo.licenseClass,
    });
    expect(alpha[0].basisNote).toContain("府省: 架空省");
    // A blank amount and a non-numeric amount make no record — never a zero.
    expect(companies["synthetic-beta"].map((r) => [r.dataItem, r.value])).toEqual([["title", "架空補助事業B"]]);
    expect(companies["synthetic-beta"][0].publishedAt).toBeUndefined();
    for (const r of Object.values(companies).flat()) expect(externalDataRecordSchema.safeParse(r).success).toBe(true);
  });

  it("classifies 職場情報 as company-published and the government records as officially-verified", async () => {
    const rows = [
      ["法人番号", "労働者に占める女性労働者の割合", "男性平均継続勤務年数", "女性平均継続勤務年数", "管理職に占める女性労働者の割合", "役員に占める女性の割合"],
      ["9000000000001", "31.5", "", "12", "-", "10"],
    ];
    const { companies } = await convertDownloadRows(toRows(rows), { kind: "workplace", targets, retrievedAt: "2026-12-19" });
    const records = companies["synthetic-alpha"];
    expect(records.map((r) => r.dataItem)).toEqual(["female-workers-proportion", "average-continuous-service-years-female", "female-share-of-officers"]);
    expect(new Set(records.map((r) => r.verificationStatus))).toEqual(new Set(["company-published"]));
    expect(records[0].basisNote).toContain("企業提出情報");
    for (const kind of ["basic", "certification", "commendation", "subsidy", "procurement"]) {
      expect(GBIZINFO_DOWNLOAD_KINDS[kind].verificationStatus).toBe("officially-verified");
    }
  });

  it("refuses a file whose headers are not the assumed ones instead of guessing columns", async () => {
    const rows = [["法人番号", "別の列"], ["9000000000001", "x"]];
    await expect(convertDownloadRows(toRows(rows), { kind: "subsidy", targets, retrievedAt: "2026-12-19" })).rejects.toBeInstanceOf(
      GbizinfoDownloadFormatError,
    );
  });

  it("refuses kinds without a column definition and a retrieval date that is not ISO", async () => {
    await expect(convertDownloadRows(toRows(subsidyRows), { kind: "patent", targets, retrievedAt: "2026-12-19" })).rejects.toBeInstanceOf(
      GbizinfoConfigError,
    );
    await expect(convertDownloadRows(toRows(subsidyRows), { kind: "subsidy", targets, retrievedAt: "2026/12/19" })).rejects.toBeInstanceOf(
      GbizinfoConfigError,
    );
  });

  it("normalises only unambiguous dates", () => {
    expect(toIsoDate("2025/4/1")).toBe("2025-04-01");
    expect(toIsoDate("2025年12月3日")).toBe("2025-12-03");
    expect(toIsoDate("令和7年")).toBeUndefined();
    expect(toIsoDate("2025-04")).toBeUndefined();
  });
});

describe("download request", () => {
  it("fails clearly when the token is missing", () => {
    expect(() => requireDownloadToken({})).toThrow(GbizinfoConfigError);
    expect(() => requireDownloadToken({})).toThrow("GBIZINFO_API_TOKEN");
  });

  it("puts the token only in the form body, never in the URL", () => {
    const { url, init } = buildDownloadRequest("subsidy", FAKE_TOKEN);
    expect(url).toBe("https://info.gbiz.go.jp/hojin/Download");
    expect(url).not.toContain(FAKE_TOKEN);
    const body = init.body as URLSearchParams;
    expect(body.get("downfile")).toBe("Hojokinjoho");
    expect(body.get("downenc")).toBe("UTF-8");
    expect(body.get("apiToken")).toBe(FAKE_TOKEN);
    expect(() => buildDownloadRequest("unknown-kind", FAKE_TOKEN)).toThrow(GbizinfoConfigError);
  });

  it.each([403, 429])("stops on %i without leaking the token", async (status) => {
    const fetch = vi.fn(async () => new Response("", { status }));
    const run = downloadKind("subsidy", { dir: "/tmp/never-written", env: { GBIZINFO_API_TOKEN: FAKE_TOKEN }, fetch });
    await expect(run).rejects.toBeInstanceOf(GbizinfoStopError);
    await expect(run).rejects.not.toThrow(FAKE_TOKEN);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rejects an HTML answer instead of saving it as data", async () => {
    const fetch = vi.fn(async () => new Response("<html></html>", { status: 200, headers: { "content-type": "text/html;charset=UTF-8" } }));
    await expect(downloadKind("subsidy", { dir: "/tmp/never-written", env: { GBIZINFO_API_TOKEN: FAKE_TOKEN }, fetch })).rejects.toBeInstanceOf(
      GbizinfoDownloadFormatError,
    );
  });

  it("does not request when the token is missing", async () => {
    const fetch = vi.fn();
    await expect(downloadKind("subsidy", { dir: "/tmp/never-written", env: {}, fetch })).rejects.toBeInstanceOf(GbizinfoConfigError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("never writes a token into the scripts", () => {
    const dir = join(__dirname, "../scripts/pipeline/external");
    for (const file of readdirSync(dir)) {
      const source = readFileSync(join(dir, file), "utf8");
      expect(source).not.toMatch(/apiToken:\s*["'][A-Za-z0-9]{20,}/);
      expect(source).not.toMatch(/appId=[A-Za-z0-9]{20,}/);
    }
  });
});

const statsResponse = {
  GET_STATS_DATA: {
    RESULT: { STATUS: 0, ERROR_MSG: "正常に終了しました。" },
    PARAMETER: { STATS_DATA_ID: "0000000001" },
    STATISTICAL_DATA: {
      TABLE_INF: { "@id": "0000000001", STAT_NAME: { "@code": "00000", $: "架空統計調査" }, GOV_ORG: { $: "架空省" }, TITLE: "架空の業種別販売額" },
      CLASS_INF: {
        CLASS_OBJ: [
          { "@id": "tab", "@name": "表章項目", CLASS: { "@code": "001", "@name": "販売額", "@unit": "百万円" } },
          { "@id": "cat01", "@name": "業種", CLASS: [{ "@code": "100", "@name": "架空小売業" }, { "@code": "200", "@name": "架空卸売業" }] },
          { "@id": "time", "@name": "時間軸（月次）", CLASS: [{ "@code": "2025000101", "@name": "2025年1月" }] },
        ],
      },
      DATA_INF: {
        VALUE: [
          { "@tab": "001", "@cat01": "100", "@time": "2025000101", $: "12345" },
          { "@tab": "001", "@cat01": "200", "@time": "2025000101", $: "x" },
          { "@tab": "001", "@cat01": "200", "@time": "2025000101", "@unit": "％", $: "-1.5" },
        ],
      },
    },
  },
};

describe("e-Stat industry statistics", () => {
  it("lists only industries that exist, and never an id nobody has seen", () => {
    const industryDir = join(__dirname, "../src/data/industries");
    const industryIds = new Set(readdirSync(industryDir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")));
    const candidateIds = new Set(ESTAT_TABLE_CANDIDATES.map((c) => c.id));
    for (const [industryId, ids] of Object.entries(INDUSTRY_STAT_CANDIDATES)) {
      expect(industryIds.has(industryId)).toBe(true);
      for (const id of ids) expect(candidateIds.has(id)).toBe(true);
    }
    const withId = ESTAT_TABLE_CANDIDATES.filter((c) => c.statsDataId).map((c) => c.statsDataId);
    expect(withId.sort()).toEqual(["0003030997", "0003395211"]);
    for (const c of ESTAT_TABLE_CANDIDATES) {
      expect(c.credit).toBe(ESTAT_CREDIT);
      if (!c.statsDataId) expect(c.note).toContain("要確認");
    }
  });

  it("converts printed values with unit, period, dimensions and the credit; skips marks that are not numbers", () => {
    const records = convertStatsData(statsResponse, { industryId: "retail", retrievedAt: "2026-12-19" });
    expect(records).toHaveLength(2);
    expect(records[0]).toEqual({
      industryId: "retail",
      statsDataId: "0000000001",
      statName: "架空統計調査",
      tableTitle: "架空の業種別販売額",
      value: 12345,
      unit: "百万円",
      period: "2025年1月",
      periodCode: "2025000101",
      dimensions: { 表章項目: "販売額", 業種: "架空小売業" },
      sourceUrl: "https://www.e-stat.go.jp/dbview?sid=0000000001",
      retrievedAt: "2026-12-19",
      credit: ESTAT_CREDIT,
      publisher: "架空省",
      verificationStatus: "officially-verified",
    });
    expect(records[1]).toMatchObject({ value: -1.5, unit: "％", dimensions: { 業種: "架空卸売業" } });
  });

  it("refuses a missing or altered credit, an error status, and a value without a period", () => {
    expect(() => convertStatsData(statsResponse, { industryId: "retail", retrievedAt: "2026-12-19", credit: "" })).toThrow(EstatDataError);
    expect(() => convertStatsData(statsResponse, { industryId: "retail", retrievedAt: "2026-12-19", credit: "出典：e-Stat" })).toThrow(EstatDataError);
    const failed = { GET_STATS_DATA: { RESULT: { STATUS: 100, ERROR_MSG: "架空のエラー" } } };
    expect(() => convertStatsData(failed, { industryId: "retail", retrievedAt: "2026-12-19" })).toThrow("STATUS 100");
    const noTime = structuredClone(statsResponse);
    delete (noTime.GET_STATS_DATA.STATISTICAL_DATA.DATA_INF.VALUE[0] as Record<string, string>)["@time"];
    expect(() => convertStatsData(noTime, { industryId: "retail", retrievedAt: "2026-12-19" })).toThrow(EstatDataError);
  });
});
