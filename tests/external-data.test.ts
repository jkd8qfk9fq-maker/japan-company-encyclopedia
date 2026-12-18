import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  externalDataFileSchema,
  externalDataRecordSchema,
  corporateNumberMatchSchema,
  isDisplayableExternalRecord,
} from "@/lib/content/external-data-schemas";
import { SOURCE_ATTRIBUTIONS, VERIFICATION_STATUS_LABELS, type ExternalDataRecord } from "@/types/external-data";
import { matchCorporateNumber, normalizeCompanyName, prefectureOf } from "../scripts/pipeline/external/corporate-number-match.mjs";
import {
  GbizinfoConfigError,
  GbizinfoStopError,
  buildGbizinfoUrl,
  createGbizinfoClient,
} from "../scripts/pipeline/external/gbizinfo-client.mjs";
import { ESTAT_CREDIT, EstatConfigError, buildStatsDataUrl, buildStatsListUrl } from "../scripts/pipeline/external/estat-client.mjs";
import { parseNtaCorporateCsv } from "../scripts/pipeline/external/nta-corporate-number.mjs";
import { corporateNumberCoverage } from "../scripts/pipeline/external/corporate-number-coverage.mjs";

/**
 * Database expansion Phase 1 (docs/external-data-phase1.md): the shared foundation for external data.
 *
 * Every fixture here is SYNTHETIC — made-up names, made-up 13-digit numbers, made-up values. None is a real company's
 * number or figure, and no test reaches a real API (fetch is a mock).
 */

const record: ExternalDataRecord = {
  companyId: "example-company",
  corporateNumber: "1234567890123",
  sourceId: "gbizinfo",
  sourceUrl: "https://api.info.gbiz.go.jp/hojin/v2/hojin/1234567890123",
  dataCategory: "basic",
  dataItem: "name",
  value: "架空商事株式会社",
  valueKind: "printed",
  retrievedAt: "2026-12-17",
  verificationStatus: "officially-verified",
  licenseClass: "government-standard-2.0",
};

describe("external data schemas", () => {
  it("accepts a well-formed record", () => {
    expect(externalDataRecordSchema.safeParse(record).success).toBe(true);
  });

  it("rejects a corporate number that is not 13 digits", () => {
    for (const corporateNumber of ["123456789012", "12345678901234", "123456789012A", "１２３４５６７８９０１２３"]) {
      expect(externalDataRecordSchema.safeParse({ ...record, corporateNumber }).success).toBe(false);
    }
  });

  it("rejects a non-ISO date and a missing licence or verification status", () => {
    expect(externalDataRecordSchema.safeParse({ ...record, retrievedAt: "2026/12/17" }).success).toBe(false);
    for (const key of ["licenseClass", "verificationStatus"]) {
      const without: Record<string, unknown> = { ...record };
      delete without[key];
      expect(externalDataRecordSchema.safeParse(without).success).toBe(false);
    }
  });

  it("requires a basis for an estimate or analysis", () => {
    const estimated = { ...record, valueKind: "calculated", value: 0.5, verificationStatus: "estimated-analysis" };
    expect(externalDataRecordSchema.safeParse(estimated).success).toBe(false);
    expect(externalDataRecordSchema.safeParse({ ...estimated, basisNote: " " }).success).toBe(false);
    expect(externalDataRecordSchema.safeParse({ ...estimated, basisNote: "架空の項目Aを架空の項目Bで割った値" }).success).toBe(true);
  });

  it("never displays a record whose licence is unconfirmed", () => {
    expect(isDisplayableExternalRecord(record)).toBe(true);
    const unconfirmed: ExternalDataRecord = { ...record, licenseClass: "unconfirmed" };
    expect(externalDataRecordSchema.safeParse(unconfirmed).success).toBe(true);
    expect(isDisplayableExternalRecord(unconfirmed)).toBe(false);
  });


  it("has a Japanese label for each of the three kinds", () => {
    expect(VERIFICATION_STATUS_LABELS).toEqual({
      "officially-verified": "公式確認済み",
      "company-published": "企業公表",
      "estimated-analysis": "推定・分析",
    });
  });
});

describe("corporate number matching", () => {
  const candidates = [
    { corporateNumber: "1111111111111", name: "株式会社架空商事", address: "東京都千代田区架空町1-1" },
    { corporateNumber: "2222222222222", name: "架空商事株式会社", address: "大阪府大阪市架空区2-2" },
    { corporateNumber: "3333333333333", name: "株式会社サンプル工業", address: "愛知県名古屋市架空区3-3" },
    { corporateNumber: "4444444444444", name: "株式会社サンプル工業", address: "愛知県豊田市架空町4-4" },
  ];

  it("normalises full-width characters, legal forms and spaces", () => {
    expect(normalizeCompanyName("株式会社 ＡＢＣ　ホールディングス")).toBe(normalizeCompanyName("ABCホールディングス㈱"));
    expect(normalizeCompanyName("（株）架空１２３")).toBe("架空123");
    expect(prefectureOf("神奈川県架空市1")).toBe("神奈川県");
    expect(prefectureOf("Somewhere abroad")).toBeNull();
  });

  it("matches only when exactly one candidate shares name and prefecture", () => {
    const result = matchCorporateNumber({ name: "架空商事", prefecture: "東京都" }, candidates);
    expect(result).toMatchObject({ status: "matched", corporateNumber: "1111111111111" });
    expect(corporateNumberMatchSchema.safeParse(result).success).toBe(true);
  });

  it("absorbs full-width / half-width differences", () => {
    const fullWidth = [{ corporateNumber: "5555555555555", name: "株式会社ＸＹＺ　テック", address: "福岡県福岡市架空区5-5" }];
    expect(matchCorporateNumber({ name: "XYZテック", prefecture: "福岡県" }, fullWidth)).toMatchObject({
      status: "matched",
      corporateNumber: "5555555555555",
    });
  });

  it("leaves several candidates unresolved, with the reason", () => {
    const result = matchCorporateNumber({ name: "サンプル工業", prefecture: "愛知県" }, candidates);
    expect(result.status).toBe("multiple-candidates");
    expect(result.corporateNumber).toBeUndefined();
    expect(result.reason).toContain("2 件");
    expect(corporateNumberMatchSchema.safeParse(result).success).toBe(true);
  });

  it("leaves zero candidates unmatched, and never decides on a name alone", () => {
    expect(matchCorporateNumber({ name: "存在しない架空社", prefecture: "東京都" }, candidates).status).toBe("unmatched");
    expect(matchCorporateNumber({ name: "架空商事", prefecture: "北海道" }, candidates).status).toBe("unmatched");
    const noPrefecture = matchCorporateNumber({ name: "架空商事", prefecture: null }, candidates);
    expect(noPrefecture.status).toBe("unmatched");
    expect(noPrefecture.reason).toContain("都道府県");
  });

  it("counts one corporation listed twice as one candidate", () => {
    const twice = [candidates[0], { ...candidates[0], address: "東京都千代田区架空町9-9" }];
    expect(matchCorporateNumber({ name: "架空商事", prefecture: "東京都" }, twice).status).toBe("matched");
  });
});

describe("source attributions", () => {
  it("carries the credit each source's terms require", () => {
    expect(SOURCE_ATTRIBUTIONS.gbizinfo.license).toContain("政府標準利用規約（第2.0版）");
    expect(SOURCE_ATTRIBUTIONS.gbizinfo.credit).toContain("gBizINFO");
    expect(SOURCE_ATTRIBUTIONS.gbizinfo.modificationNote).toContain("加工");
    expect(SOURCE_ATTRIBUTIONS["nta-corporate-number"].license).toContain("公共データ利用規約（第1.0版）");
    expect(SOURCE_ATTRIBUTIONS["nta-corporate-number"].licenseClass).toBe("pdl-1.0");
    expect(SOURCE_ATTRIBUTIONS.estat.credit).toBe(ESTAT_CREDIT);
  });
});

describe("gBizINFO client", () => {
  const env = { GBIZINFO_TOKEN: "synthetic-test-token" };

  it("builds the confirmed endpoint URLs (all six answered 200 on 2026-12-17)", () => {
    expect(buildGbizinfoUrl("basic", "1234567890123")).toBe("https://api.info.gbiz.go.jp/hojin/v2/hojin/1234567890123");
    expect(buildGbizinfoUrl("subsidy", "1234567890123")).toBe("https://api.info.gbiz.go.jp/hojin/v2/hojin/1234567890123/subsidy");
    expect(() => buildGbizinfoUrl("basic", "12345")).toThrow(GbizinfoConfigError);
  });

  it("refuses to start without a token", () => {
    expect(() => createGbizinfoClient({ env: {}, fetch: vi.fn() })).toThrow(/GBIZINFO_TOKEN/);
  });

  it("sends the token from the environment and returns the body", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ synthetic: true }), { status: 200 }));
    const body = await createGbizinfoClient({ env, fetch }).getBasicInfo("1234567890123");
    expect(body).toEqual({ synthetic: true });
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)["X-hojinInfo-api-token"]).toBe("synthetic-test-token");
  });

  it("stops on 429 and 403", async () => {
    for (const status of [429, 403]) {
      const fetch = vi.fn(async () => new Response("", { status }));
      const error = await createGbizinfoClient({ env, fetch }).getBasicInfo("1234567890123").catch((e: unknown) => e);
      expect(error).toBeInstanceOf(GbizinfoStopError);
      expect((error as GbizinfoStopError).status).toBe(status);
    }
  });
});

describe("e-Stat scaffold", () => {
  it("refuses to build a URL without an application ID", () => {
    expect(() => buildStatsListUrl({}, {})).toThrow(EstatConfigError);
    expect(() => buildStatsDataUrl({ statsDataId: "0000000000" }, {})).toThrow(/ESTAT_APP_ID/);
  });

  it("builds v3.0 URLs with the ID from the environment", () => {
    const env = { ESTAT_APP_ID: "synthetic-app-id" };
    expect(buildStatsDataUrl({ statsDataId: "0000000000" }, env)).toBe(
      "https://api.e-stat.go.jp/rest/3.0/app/json/getStatsData?appId=synthetic-app-id&statsDataId=0000000000",
    );
    expect(buildStatsListUrl({ searchWord: "架空" }, env)).toContain("/getStatsList?appId=synthetic-app-id&searchWord=");
  });
});

describe("NTA CSV parser and coverage", () => {
  it("reads 商号・所在地・法人番号 through a replaceable column map", () => {
    const csv = '1,1234567890123,01,0,2026-01-01,2026-01-01,"架空商事株式会社",,301,"東京都","千代田区","架空町1-1"\n2,BAD,01\n';
    const { records, rejected } = parseNtaCorporateCsv(csv);
    expect(records).toEqual([{ corporateNumber: "1234567890123", name: "架空商事株式会社", address: "東京都千代田区架空町1-1" }]);
    expect(rejected).toHaveLength(1);
    expect(parseNtaCorporateCsv('"x","9999999999999"', { corporateNumber: 1, name: 0, address: [] }).records).toEqual([
      { corporateNumber: "9999999999999", name: "x", address: "" },
    ]);
  });

  it("counts companies without a 13-digit number as missing", () => {
    const report = corporateNumberCoverage(
      [{ id: "a-co", corporateNumber: "1234567890123" }, { id: "b-co" }, { id: "c-co", corporateNumber: "123" }],
      "2026-12-17",
    );
    expect(report).toMatchObject({ total: 3, withCorporateNumber: 1, withoutCorporateNumber: 2 });
    expect(report.missing.map((m) => m.id)).toEqual(["b-co", "c-co"]);
  });
});

describe("stored external data file", () => {
  it("parses against the schema, so no stored record can lack source, date or licence", () => {
    const file = JSON.parse(readFileSync("src/data/external-data.json", "utf8")) as unknown;
    const parsed = externalDataFileSchema.parse(file);
    for (const records of Object.values(parsed.companies)) {
      for (const r of records) expect(isDisplayableExternalRecord(r)).toBe(true);
    }
  });
});
