/**
 * gBizINFO REST API v2 client scaffold (docs/external-data-phase1.md). Terms: 政府標準利用規約（第2.0版）, within the
 * purpose declared at token registration; every displayed item carries the credit and processing notice
 * (SOURCE_ATTRIBUTIONS.gbizinfo in src/types/external-data.ts).
 *
 * Only endpoints someone has actually called are callable. All six below answered 200 on 2026-12-17 (basic for
 * 株式会社ABEJA, the five per-field ones for 株式会社極洋; docs/external-data-phase1.md). An endpoint that has not
 * been called stays listed with no path, so a guessed URL can never be requested. Nothing here fetches in bulk;
 * the caller decides what to ask for, sequentially, and stops on 403/429.
 */

export const GBIZINFO_BASE_URL = "https://api.info.gbiz.go.jp/hojin/v2";

/** @typedef {{ path: string | null, verifiedAt: string | null, note?: string }} GbizinfoEndpoint */

/** @type {Record<string, GbizinfoEndpoint>} */
export const GBIZINFO_ENDPOINTS = {
  basic: { path: "/hojin/{corporate_number}", verifiedAt: "2026-12-17" },
  subsidy: { path: "/hojin/{corporate_number}/subsidy", verifiedAt: "2026-12-17" },
  procurement: { path: "/hojin/{corporate_number}/procurement", verifiedAt: "2026-12-17" },
  commendation: { path: "/hojin/{corporate_number}/commendation", verifiedAt: "2026-12-17" },
  certification: { path: "/hojin/{corporate_number}/certification", verifiedAt: "2026-12-17" },
  workplace: { path: "/hojin/{corporate_number}/workplace", verifiedAt: "2026-12-17" },
};

export class GbizinfoConfigError extends Error {
  name = "GbizinfoConfigError";
}

/** 403 (token refused) or 429 (rate limited): stop the whole run, do not retry or move on to the next company. */
export class GbizinfoStopError extends Error {
  name = "GbizinfoStopError";
  /** @param {number} status @param {string} url */
  constructor(status, url) {
    super(`gBizINFO が ${status} を返したため停止します（${url}）`);
    this.status = status;
    this.url = url;
  }
}

/**
 * @param {keyof typeof GBIZINFO_ENDPOINTS} endpoint
 * @param {string} corporateNumber
 */
export function buildGbizinfoUrl(endpoint, corporateNumber) {
  const spec = GBIZINFO_ENDPOINTS[endpoint];
  if (!spec) throw new GbizinfoConfigError(`未知のエンドポイント「${endpoint}」`);
  if (!spec.path || !spec.verifiedAt) throw new GbizinfoConfigError(`エンドポイント「${endpoint}」は未確認のため呼び出せません`);
  if (!/^[0-9]{13}$/.test(corporateNumber)) throw new GbizinfoConfigError(`法人番号「${corporateNumber}」は13桁の数字ではありません`);
  return GBIZINFO_BASE_URL + spec.path.replace("{corporate_number}", corporateNumber);
}

/**
 * @param {{ env?: Record<string, string | undefined>, fetch?: typeof globalThis.fetch }} [options]
 *   `fetch` is injectable so tests never reach the API.
 */
export function createGbizinfoClient({ env = process.env, fetch = globalThis.fetch } = {}) {
  const token = env.GBIZINFO_TOKEN;
  if (!token) throw new GbizinfoConfigError("環境変数 GBIZINFO_TOKEN が設定されていません");

  /** @param {keyof typeof GBIZINFO_ENDPOINTS} endpoint @param {string} corporateNumber */
  async function get(endpoint, corporateNumber) {
    const url = buildGbizinfoUrl(endpoint, corporateNumber);
    const res = await fetch(url, { headers: { Accept: "application/json", "X-hojinInfo-api-token": token } });
    if (res.status === 403 || res.status === 429) throw new GbizinfoStopError(res.status, url);
    if (!res.ok) throw new Error(`gBizINFO が ${res.status} を返しました（${url}）`);
    return res.json();
  }

  return {
    /** 基本情報 (corporate_number, name, location, …) for one corporation. */
    getBasicInfo: (/** @type {string} */ corporateNumber) => get("basic", corporateNumber),
    /** 補助金情報: hojin-infos[0].subsidy (empty array = no record held, not "received none"). */
    getSubsidy: (/** @type {string} */ corporateNumber) => get("subsidy", corporateNumber),
    /** 調達情報: hojin-infos[0].procurement. */
    getProcurement: (/** @type {string} */ corporateNumber) => get("procurement", corporateNumber),
    /** 表彰情報: hojin-infos[0].commendation. */
    getCommendation: (/** @type {string} */ corporateNumber) => get("commendation", corporateNumber),
    /** 届出・認定情報: hojin-infos[0].certification. */
    getCertification: (/** @type {string} */ corporateNumber) => get("certification", corporateNumber),
    /** 職場情報: hojin-infos[0].workplace_info (company-submitted figures; classify as company-published). */
    getWorkplace: (/** @type {string} */ corporateNumber) => get("workplace", corporateNumber),
  };
}
