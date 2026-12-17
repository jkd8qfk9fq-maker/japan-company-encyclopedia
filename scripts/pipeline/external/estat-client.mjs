/**
 * e-Stat API v3.0 scaffold (docs/external-data-phase1.md). URL builders and the credit only — no request is made here:
 * using the API needs a user registration and an application ID first, and neither exists yet. The fetching code is
 * written once the ID is issued and the statistics to use are chosen.
 *
 * The terms require the credit below wherever the API's data is shown; it is the same text as
 * SOURCE_ATTRIBUTIONS.estat.credit in src/types/external-data.ts (tests/external-data.test.ts keeps them equal).
 */

export const ESTAT_BASE_URL = "https://api.e-stat.go.jp/rest/3.0/app/json";

export const ESTAT_CREDIT =
  "このサービスは、政府統計総合窓口(e-Stat)のAPI機能を使用していますが、サービスの内容は国によって保証されたものではありません。";

export class EstatConfigError extends Error {
  name = "EstatConfigError";
}

/** @param {Record<string, string | undefined>} [env] */
export function requireEstatAppId(env = process.env) {
  const appId = env.ESTAT_APP_ID;
  if (!appId) throw new EstatConfigError("環境変数 ESTAT_APP_ID が設定されていません（e-Stat の利用登録とアプリケーションID発行が先です）");
  return appId;
}

/**
 * @param {string} api
 * @param {Record<string, string | number>} params
 * @param {Record<string, string | undefined>} env
 */
function buildUrl(api, params, env) {
  const query = new URLSearchParams({ appId: requireEstatAppId(env) });
  for (const [key, value] of Object.entries(params)) query.set(key, String(value));
  return `${ESTAT_BASE_URL}/${api}?${query}`;
}

/**
 * 統計表情報取得.
 * @param {Record<string, string | number>} [params] e.g. { searchWord, statsCode }
 * @param {Record<string, string | undefined>} [env]
 */
export const buildStatsListUrl = (params = {}, env = process.env) => buildUrl("getStatsList", params, env);

/**
 * 統計データ取得.
 * @param {{ statsDataId: string } & Record<string, string | number>} params
 * @param {Record<string, string | undefined>} [env]
 */
export function buildStatsDataUrl(params, env = process.env) {
  if (!params?.statsDataId) throw new EstatConfigError("statsDataId が必要です");
  return buildUrl("getStatsData", params, env);
}
