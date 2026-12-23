/**
 * e-Stat 業界統計の土台 (JCE-324, docs/external-data-phase1.md 残作業3): which statistics table may give an industry
 * page its context, and a pure conversion from a getStatsData response to per-value records. Nothing is fetched or
 * shown here.
 *
 * Only tables someone has actually seen are listed with an id. A table known only by its survey name has
 * `statsDataId: null` and stays 要確認 — an id is never filled in from memory or by pattern.
 */

import { ESTAT_CREDIT } from "./estat-client.mjs";

/**
 * @typedef {{
 *   id: string,
 *   statName: string,
 *   tableTitle: string | null,
 *   statsDataId: string | null,
 *   cycle: string | null,
 *   publisher: string,
 *   credit: string,
 *   checkedAt: string | null,   // date this repo saw the table answer; null when only reported by the supervisor
 *   note: string,
 * }} EstatTableCandidate
 */

/** @type {EstatTableCandidate[]} */
export const ESTAT_TABLE_CANDIDATES = [
  {
    id: "commercial-sales-by-business-type",
    statName: "商業動態統計調査",
    tableTitle: "確報 業種別商業販売額及び前年比増減率",
    statsDataId: "0003395211",
    cycle: "月次",
    publisher: "経済産業省",
    credit: ESTAT_CREDIT,
    checkedAt: null,
    note: "監視役ヘルパーの実測で表を確認（JCE-324 指示、実測日は未記録）。業種の分類コード（卸売・小売の行）は未確認で、取り込み前に CLASS_INF を読んで決める",
  },
  {
    id: "wage-structure-part-time-hourly-by-age",
    statName: "賃金構造基本統計調査",
    tableTitle: "臨時労働者の年齢階級別１時間当たりきまって支給する現金給与額",
    statsDataId: "0003030997",
    cycle: null,
    publisher: "厚生労働省",
    credit: ESTAT_CREDIT,
    checkedAt: "2026-12-17",
    note: "Phase1 で getStatsData 疎通（STATUS 0）。年齢階級別で産業別の表ではないため、業界ページの文脈には産業別の表を別に探す",
  },
  {
    id: "wage-structure-by-industry",
    statName: "賃金構造基本統計調査",
    tableTitle: null,
    statsDataId: null,
    cycle: null,
    publisher: "厚生労働省",
    credit: ESTAT_CREDIT,
    checkedAt: null,
    note: "要確認: 産業別の表の statsDataId は未確認",
  },
  {
    id: "census-of-manufactures",
    statName: "工業統計調査",
    tableTitle: null,
    statsDataId: null,
    cycle: null,
    publisher: "経済産業省",
    credit: ESTAT_CREDIT,
    checkedAt: null,
    note: "要確認: 監視役ヘルパーの実測で661表あることだけ確認（JCE-324 指示）。どの表（産業別の出荷額等）を使うかと statsDataId は未確認",
  },
];

/**
 * Industry (src/data/industries) → candidate tables. An industry absent here has no candidate yet; none is forced.
 * @type {Record<string, string[]>}
 */
export const INDUSTRY_STAT_CANDIDATES = {
  retail: ["commercial-sales-by-business-type"],
  trading: ["commercial-sales-by-business-type"],
  "human-resources": ["wage-structure-by-industry"],
  automotive: ["census-of-manufactures"],
  semiconductors: ["census-of-manufactures"],
  electronics: ["census-of-manufactures"],
  chemicals: ["census-of-manufactures"],
  pharmaceuticals: ["census-of-manufactures"],
  machinery: ["census-of-manufactures"],
  food: ["census-of-manufactures"],
};

export class EstatDataError extends Error {
  name = "EstatDataError";
}

/** @param {unknown} v @returns {unknown[]} */
const asArray = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
/** e-Stat writes text either as a string or as { "$": text }. */
const text = (v) => (v && typeof v === "object" && "$" in v ? String(v.$) : v == null ? null : String(v));

/**
 * @typedef {{
 *   industryId: string,
 *   statsDataId: string,
 *   statName: string | null,
 *   tableTitle: string | null,
 *   value: number,
 *   unit: string | null,
 *   period: string,
 *   periodCode: string,
 *   dimensions: Record<string, string>,
 *   sourceUrl: string,
 *   retrievedAt: string,
 *   credit: string,
 *   publisher: string | null,
 *   verificationStatus: "officially-verified",
 * }} IndustryStatRecord
 */

/**
 * getStatsData (JSON) → one record per printed value. A value that is not a number — the table's own marks for
 * 秘匿・該当なし・不詳 ("x", "-", "…" and the like, explained in its NOTE) — makes no record: it is not zero.
 * Every record carries the credit the API terms require; without it the conversion refuses.
 * @param {any} response
 * @param {{ industryId: string, retrievedAt: string, credit?: string }} options
 * @returns {IndustryStatRecord[]}
 */
export function convertStatsData(response, { industryId, retrievedAt, credit = ESTAT_CREDIT }) {
  if (credit !== ESTAT_CREDIT) throw new EstatDataError("e-Stat のクレジット表示が規定の文言ではありません");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(retrievedAt)) throw new EstatDataError(`取得日「${retrievedAt}」は YYYY-MM-DD ではありません`);
  const root = response?.GET_STATS_DATA;
  const status = root?.RESULT?.STATUS;
  if (status !== 0 && status !== "0") throw new EstatDataError(`getStatsData が STATUS ${status} を返しました（${root?.RESULT?.ERROR_MSG ?? "理由不明"}）`);
  const data = root.STATISTICAL_DATA ?? {};
  const table = data.TABLE_INF ?? {};
  const statsDataId = table["@id"] ?? root.PARAMETER?.STATS_DATA_ID;
  if (!statsDataId) throw new EstatDataError("statsDataId が応答にありません");

  /** class object id → { name, codes: code → { name, unit } } */
  const classes = new Map();
  for (const obj of asArray(data.CLASS_INF?.CLASS_OBJ)) {
    const codes = new Map();
    for (const c of asArray(obj.CLASS)) codes.set(c["@code"], { name: c["@name"], unit: c["@unit"] ?? null });
    classes.set(obj["@id"], { name: obj["@name"], codes });
  }

  /** @type {IndustryStatRecord[]} */
  const records = [];
  for (const v of asArray(data.DATA_INF?.VALUE)) {
    const raw = text(v)?.trim() ?? "";
    if (!/^-?\d+(?:\.\d+)?$/.test(raw)) continue;
    const timeCode = v["@time"];
    if (!timeCode) throw new EstatDataError(`対象期間（@time）のない値があります（statsDataId ${statsDataId}）`);
    /** @type {Record<string, string>} */
    const dimensions = {};
    let unit = v["@unit"] ?? null;
    for (const [key, code] of Object.entries(v)) {
      if (!key.startsWith("@") || key === "@unit" || key === "@time") continue;
      const cls = classes.get(key.slice(1));
      const entry = cls?.codes.get(code);
      dimensions[cls?.name ?? key.slice(1)] = entry?.name ?? code;
      unit ??= entry?.unit ?? null;
    }
    records.push({
      industryId,
      statsDataId,
      statName: text(table.STAT_NAME),
      tableTitle: text(table.TITLE),
      value: Number(raw),
      unit,
      period: classes.get("time")?.codes.get(timeCode)?.name ?? timeCode,
      periodCode: timeCode,
      dimensions,
      sourceUrl: `https://www.e-stat.go.jp/dbview?sid=${statsDataId}`,
      retrievedAt,
      credit,
      publisher: text(table.GOV_ORG),
      verificationStatus: "officially-verified",
    });
  }
  return records;
}
