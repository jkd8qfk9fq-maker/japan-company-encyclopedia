/**
 * gBizINFO データダウンロード経路 (JCE-324, docs/external-data-phase1.md 残作業2).
 *
 * The REST API answers one company and one field per call (~3.7 s each, Phase 1): 3,704 companies × 6 fields is
 * about 23 hours. The download page instead hands out one file per 情報種別 covering every corporation in Japan,
 * so the route is: download a file → stream it row by row → keep only the rows whose 法人番号 belongs to a listed
 * company → one ExternalDataRecord per non-blank item.
 *
 * What is known and what is not (2026-12-19, read from the public page https://info.gbiz.go.jp/hojin/DownloadTop):
 * - The form posts to /hojin/Download with `downfile` (the kind codes below), `meta`, `downenc`, `downtype` and the
 *   access token in `apiToken`. That is the page's markup, not a response anyone has seen: no download has been made
 *   from here, so `GBIZINFO_DOWNLOAD_FORM.responseVerifiedAt` is null and the first real download must be checked.
 * - The CSV column names are NOT known. The headers below are assumptions (like NTA_DEFAULT_COLUMNS), so the
 *   converter refuses a file that lacks a required header instead of guessing which column is which.
 *
 * The token comes from GBIZINFO_API_TOKEN and goes only into the request body: never into a URL, a log line, an
 * error message or an output file.
 */

import { createReadStream, createWriteStream, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "node:util";
import { GbizinfoConfigError, GbizinfoStopError } from "./gbizinfo-client.mjs";

export const GBIZINFO_DOWNLOAD_PAGE_URL = "https://info.gbiz.go.jp/hojin/DownloadTop";

/** Read from the page's form markup on 2026-12-19. The response has not been observed. */
export const GBIZINFO_DOWNLOAD_FORM = {
  url: "https://info.gbiz.go.jp/hojin/Download",
  method: "POST",
  formReadAt: "2026-12-19",
  responseVerifiedAt: null,
};

/**
 * @typedef {{ dataItem: string, headers: string[], numeric?: boolean }} ItemColumn
 * @typedef {{
 *   label: string,
 *   downfile: string,
 *   ext: "csv" | "zip",
 *   dataCategory: string | null,
 *   verificationStatus: "officially-verified" | "company-published",
 *   sizeUtf8Csv: string | null,
 *   sizeUtf8Zip: string | null,
 *   columns: null | { verifiedAt: string | null, dateHeaders: string[], departmentHeaders: string[], items: ItemColumn[] },
 * }} DownloadKind
 */

const CORPORATE_NUMBER_HEADERS = ["法人番号"];

/**
 * 情報種別 → the form's `downfile` code and the published file size (UTF-8, no metadata; the page's `fileSizes`,
 * 2026-12-19). `columns: null` = no conversion defined yet (the file is not used by Phase 1).
 * 職場情報 is what companies submit about themselves → company-published; the rest are government records.
 * @type {Record<string, DownloadKind>}
 */
export const GBIZINFO_DOWNLOAD_KINDS = {
  basic: {
    label: "基本情報", downfile: "Kihonjoho", ext: "csv", dataCategory: "basic", verificationStatus: "officially-verified",
    sizeUtf8Csv: "1668.2 MByte", sizeUtf8Zip: "286.6 MByte",
    columns: {
      verifiedAt: null, dateHeaders: [], departmentHeaders: [],
      items: [
        { dataItem: "registered-name", headers: ["法人名", "商号又は名称"] },
        { dataItem: "location", headers: ["本社所在地", "所在地"] },
      ],
    },
  },
  office: {
    label: "事業所情報", downfile: "Jigyousyojoho", ext: "csv", dataCategory: null, verificationStatus: "officially-verified",
    sizeUtf8Csv: "976.8 MByte", sizeUtf8Zip: "208.7 MByte", columns: null,
  },
  certification: {
    label: "届出・認定情報", downfile: "TodokedeNinteijoho", ext: "csv", dataCategory: "certification", verificationStatus: "officially-verified",
    sizeUtf8Csv: "25.9 MByte", sizeUtf8Zip: "3.7 MByte",
    columns: {
      verifiedAt: null, dateHeaders: ["認定日", "届出・認定日"], departmentHeaders: ["府省", "府省庁"],
      items: [{ dataItem: "title", headers: ["届出・認定", "届出認定名", "認定名"] }],
    },
  },
  commendation: {
    label: "表彰情報", downfile: "Hyoshojoho", ext: "csv", dataCategory: "commendation", verificationStatus: "officially-verified",
    sizeUtf8Csv: "3.6 MByte", sizeUtf8Zip: "587.8 KByte",
    columns: {
      verifiedAt: null, dateHeaders: ["認定日", "表彰日"], departmentHeaders: ["府省", "府省庁"],
      items: [{ dataItem: "title", headers: ["表彰名", "表彰"] }],
    },
  },
  subsidy: {
    label: "補助金情報", downfile: "Hojokinjoho", ext: "csv", dataCategory: "subsidy", verificationStatus: "officially-verified",
    sizeUtf8Csv: "110.2 MByte", sizeUtf8Zip: "12.0 MByte",
    columns: {
      verifiedAt: null, dateHeaders: ["認定日", "交付決定日"], departmentHeaders: ["府省", "府省庁"],
      items: [
        { dataItem: "title", headers: ["補助金等", "補助金名"] },
        { dataItem: "amount", headers: ["金額", "交付決定額"], numeric: true },
      ],
    },
  },
  procurement: {
    label: "調達情報", downfile: "Chotatsujoho", ext: "csv", dataCategory: "procurement", verificationStatus: "officially-verified",
    sizeUtf8Csv: "70.7 MByte", sizeUtf8Zip: "9.5 MByte",
    columns: {
      verifiedAt: null, dateHeaders: ["受注日", "契約日"], departmentHeaders: ["府省", "府省庁"],
      items: [
        { dataItem: "title", headers: ["事業名", "調達件名"] },
        { dataItem: "amount", headers: ["金額", "契約金額"], numeric: true },
      ],
    },
  },
  patent: {
    label: "特許情報", downfile: "Tokkyojoho", ext: "csv", dataCategory: null, verificationStatus: "officially-verified",
    sizeUtf8Csv: "1223.1 MByte", sizeUtf8Zip: "86.7 MByte", columns: null,
  },
  finance: {
    label: "財務情報", downfile: "Zaimujoho", ext: "csv", dataCategory: null, verificationStatus: "officially-verified",
    sizeUtf8Csv: "10.9 MByte", sizeUtf8Zip: "1.5 MByte", columns: null,
  },
  workplace: {
    label: "職場情報", downfile: "Shokubajoho", ext: "csv", dataCategory: "workplace", verificationStatus: "company-published",
    sizeUtf8Csv: "24.1 MByte", sizeUtf8Zip: "5.0 MByte",
    columns: {
      verifiedAt: null, dateHeaders: [], departmentHeaders: [],
      items: [
        { dataItem: "female-workers-proportion", headers: ["労働者に占める女性労働者の割合"], numeric: true },
        { dataItem: "average-continuous-service-years-male", headers: ["男性平均継続勤務年数"], numeric: true },
        { dataItem: "average-continuous-service-years-female", headers: ["女性平均継続勤務年数"], numeric: true },
        { dataItem: "female-share-of-manager", headers: ["管理職に占める女性労働者の割合"], numeric: true },
        { dataItem: "female-share-of-officers", headers: ["役員に占める女性の割合"], numeric: true },
      ],
    },
  },
  "corporate-json": {
    label: "法人情報（一括）", downfile: "Hojinjoho", ext: "zip", dataCategory: null, verificationStatus: "officially-verified",
    sizeUtf8Csv: null, sizeUtf8Zip: "215.4 MByte", columns: null,
  },
  "financial-statement": {
    label: "決算情報", downfile: "Kessanjoho", ext: "zip", dataCategory: null, verificationStatus: "officially-verified",
    sizeUtf8Csv: null, sizeUtf8Zip: "36.1 MByte", columns: null,
  },
};

export class GbizinfoDownloadFormatError extends Error {
  name = "GbizinfoDownloadFormatError";
}

/** @param {string} kind */
function kindSpec(kind) {
  const spec = GBIZINFO_DOWNLOAD_KINDS[kind];
  if (!spec) throw new GbizinfoConfigError(`未知の情報種別「${kind}」（${Object.keys(GBIZINFO_DOWNLOAD_KINDS).join(", ")}）`);
  return spec;
}

/** @param {Record<string, string | undefined>} [env] */
export function requireDownloadToken(env = process.env) {
  // The secret as pasted carried a line break, and the form then answers with its own page instead of a file (2026-12-28).
  const token = env.GBIZINFO_API_TOKEN?.trim();
  if (!token) throw new GbizinfoConfigError("環境変数 GBIZINFO_API_TOKEN が設定されていません（ダウンロードにはアクセストークンが必要です）");
  return token;
}

/**
 * The form submission for one kind. ZIP is asked for wherever the page offers it (a tenth of the CSV's size).
 * @param {string} kind
 * @param {string} token
 */
export function buildDownloadRequest(kind, token) {
  const spec = kindSpec(kind);
  const body = new URLSearchParams({
    gamen: "4",
    downfile: spec.downfile,
    meta: "",
    downenc: "UTF-8",
    downtype: "zip",
    isZip: "on",
    apiToken: token,
  });
  return {
    url: GBIZINFO_DOWNLOAD_FORM.url,
    init: {
      method: GBIZINFO_DOWNLOAD_FORM.method,
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/zip, text/csv, */*" },
      body,
    },
  };
}

/**
 * Downloads one kind to `dir` and returns the saved file's path. The body is streamed to disk, never buffered.
 * 403/429 stop the run (GbizinfoStopError); an HTML answer means the form did not hand out a file (refused token,
 * a session the form needs, a changed page) and is an error, not something to parse.
 * @param {string} kind
 * @param {{ dir: string, env?: Record<string, string | undefined>, fetch?: typeof globalThis.fetch }} options
 */
export async function downloadKind(kind, { dir, env = process.env, fetch = globalThis.fetch }) {
  const spec = kindSpec(kind);
  const token = requireDownloadToken(env);
  const { url, init } = buildDownloadRequest(kind, token);
  const res = await fetch(url, init);
  if (res.status === 403 || res.status === 429) throw new GbizinfoStopError(res.status, url);
  if (!res.ok) throw new Error(`gBizINFO ダウンロードが ${res.status} を返しました（${url}）`);
  const type = res.headers.get("content-type") ?? "";
  if (/text\/html/i.test(type)) {
    throw new GbizinfoDownloadFormatError(`ファイルではなく HTML が返りました（${url}、${spec.label}）。トークン・セッション・フォームの変更を確認してください`);
  }
  if (!res.body) throw new GbizinfoDownloadFormatError(`応答に本文がありません（${url}）`);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${spec.downfile}_UTF-8.zip`);
  await pipeline(Readable.fromWeb(/** @type {any} */ (res.body)), createWriteStream(path));
  return path;
}

/**
 * Streaming CSV parser: yields one row (array of fields) at a time. RFC 4180 quoting — a quoted field may contain
 * commas, line breaks and doubled quotes. UTF-8 only (fatal on invalid bytes, so an S-JIS file fails loudly instead
 * of becoming mojibake). A leading BOM is dropped; blank lines are skipped.
 * @param {AsyncIterable<string | Uint8Array> | Iterable<string | Uint8Array>} chunks
 * @returns {AsyncGenerator<string[]>}
 */
export async function* parseCsvStream(chunks) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let row = /** @type {string[]} */ ([]);
  let field = "";
  let inQuotes = false;
  let quoteSeen = false; // inside quotes, the previous char was a quote: closing, or the first of ""
  let lastWasCr = false;
  let rowStarted = false;
  let first = true;

  /** @param {string} text */
  function* consume(text) {
    if (first && text.length > 0) {
      first = false;
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const afterCr = lastWasCr;
      lastWasCr = false;
      if (inQuotes) {
        if (quoteSeen) {
          quoteSeen = false;
          if (ch === '"') {
            field += '"';
            continue;
          }
          inQuotes = false; // the quote closed the field; ch is handled below
        } else {
          if (ch === '"') quoteSeen = true;
          else field += ch;
          continue;
        }
      }
      if (ch === ",") {
        row.push(field);
        field = "";
        rowStarted = true;
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r") lastWasCr = true;
        if (ch === "\n" && afterCr) continue;
        if (rowStarted || field !== "") {
          row.push(field);
          yield row;
        }
        row = [];
        field = "";
        rowStarted = false;
      } else if (ch === '"' && field === "") {
        inQuotes = true;
        rowStarted = true;
      } else {
        field += ch;
        rowStarted = true;
      }
    }
  }

  for await (const chunk of chunks) {
    yield* consume(typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true }));
  }
  yield* consume(decoder.decode());
  if (inQuotes && !quoteSeen) throw new GbizinfoDownloadFormatError("CSV の引用符が閉じられないまま終わっています");
  if (rowStarted || field !== "") {
    row.push(field);
    yield row;
  }
}

/**
 * 法人番号 → company id for every entry that holds one (src/data/companies/*.json). 3,704 of 3,970 at JCE-311.
 * @param {string} [companiesDir]
 */
export function loadTargetCorporateNumbers(companiesDir = resolve(import.meta.dirname, "../../../src/data/companies")) {
  /** @type {Map<string, string>} */
  const targets = new Map();
  for (const file of readdirSync(companiesDir)) {
    if (!file.endsWith(".json")) continue;
    const company = JSON.parse(readFileSync(join(companiesDir, file), "utf8"));
    if (company.corporateNumber) targets.set(company.corporateNumber, company.id);
  }
  return targets;
}

/** @param {string[]} header @param {string[]} candidates */
const findColumn = (header, candidates) => {
  for (const name of candidates) {
    const i = header.indexOf(name);
    if (i >= 0) return i;
  }
  return -1;
};

/** "2020-04-01", "2020/4/1", "2020年4月1日" → "2020-04-01"; anything else → undefined (no date is invented). */
export function toIsoDate(value) {
  const m = /^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?$/.exec(value.trim());
  if (!m) return undefined;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

/** Printed number with optional thousands separators; anything else is not a number and makes no record. */
function toNumber(value) {
  const s = value.trim().replace(/,/g, "");
  return /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null;
}

/**
 * Rows → ExternalDataRecord, keeping only rows whose 法人番号 is in `targets`. Only the matched rows' records are held,
 * so memory follows the listed companies, not the file. A blank cell makes no record: gBizINFO not holding an item is
 * not the same as the company having none.
 * @param {AsyncIterable<string[]>} rows header first
 * @param {{ kind: string, targets: Map<string, string>, retrievedAt: string, fileLabel?: string }} options
 */
export async function convertDownloadRows(rows, { kind, targets, retrievedAt, fileLabel }) {
  const spec = kindSpec(kind);
  if (!spec.columns || !spec.dataCategory) throw new GbizinfoConfigError(`情報種別「${spec.label}」は変換の列定義がありません`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(retrievedAt)) throw new GbizinfoConfigError(`取得日「${retrievedAt}」は YYYY-MM-DD ではありません`);
  const { items, dateHeaders, departmentHeaders } = spec.columns;

  /** @type {Record<string, import("../../../src/types/external-data").ExternalDataRecord[]>} */
  const companies = {};
  let header = /** @type {string[] | null} */ (null);
  let cnIdx = -1, dateIdx = -1, deptIdx = -1;
  /** @type {{ item: ItemColumn, idx: number }[]} */
  let itemIdx = [];
  const stats = { rows: 0, matchedRows: 0, records: 0, skippedBlank: 0, skippedNonNumeric: 0 };

  for await (const row of rows) {
    if (!header) {
      header = row.map((h) => h.trim());
      cnIdx = findColumn(header, CORPORATE_NUMBER_HEADERS);
      itemIdx = items.map((item) => ({ item, idx: findColumn(header, item.headers) }));
      const missing = [
        ...(cnIdx < 0 ? CORPORATE_NUMBER_HEADERS : []),
        ...itemIdx.filter((c) => c.idx < 0).map((c) => c.item.headers.join("／")),
      ];
      if (missing.length > 0) {
        throw new GbizinfoDownloadFormatError(
          `${spec.label}の CSV に想定した列がありません: ${missing.join(", ")}（実際の列: ${header.slice(0, 40).join(", ")}）`,
        );
      }
      dateIdx = findColumn(header, dateHeaders);
      deptIdx = findColumn(header, departmentHeaders);
      continue;
    }
    stats.rows++;
    const corporateNumber = (row[cnIdx] ?? "").trim();
    const companyId = targets.get(corporateNumber);
    if (!companyId) continue;
    stats.matchedRows++;

    const publishedAt = dateIdx >= 0 ? toIsoDate(row[dateIdx] ?? "") : undefined;
    const department = deptIdx >= 0 ? (row[deptIdx] ?? "").trim() : "";
    const basis = [`gBizINFOデータダウンロード（${spec.label}${fileLabel ? `、${fileLabel}` : ""}）`];
    if (spec.verificationStatus === "company-published") basis.push("企業提出情報");
    if (department) basis.push(`府省: ${department}`);

    for (const { item, idx } of itemIdx) {
      const raw = (row[idx] ?? "").trim();
      if (raw === "") {
        stats.skippedBlank++;
        continue;
      }
      const value = item.numeric ? toNumber(raw) : raw;
      if (value === null) {
        stats.skippedNonNumeric++;
        continue;
      }
      /** @type {import("../../../src/types/external-data").ExternalDataRecord} */
      const record = {
        companyId,
        corporateNumber,
        sourceId: "gbizinfo",
        sourceUrl: GBIZINFO_DOWNLOAD_PAGE_URL,
        dataCategory: spec.dataCategory,
        dataItem: item.dataItem,
        value,
        valueKind: "printed",
        retrievedAt,
        verificationStatus: spec.verificationStatus,
        licenseClass: "government-standard-2.0",
        basisNote: basis.join("。"),
      };
      if (publishedAt) record.publishedAt = publishedAt;
      (companies[companyId] ??= []).push(record);
      stats.records++;
    }
  }
  if (!header) throw new GbizinfoDownloadFormatError(`${spec.label}の CSV が空です`);
  return { companies, stats };
}

/** @param {string} path */
const csvRowsFromFile = (path) => parseCsvStream(createReadStream(path, { highWaterMark: 1 << 20 }));

/** The CSV inside a downloaded ZIP, unpacked with the system `unzip` like scripts/research/edinet.mjs. */
function extractCsv(zipPath, dir) {
  execFileSync("unzip", ["-o", "-q", zipPath, "-d", dir]);
  const csv = readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".csv"));
  if (csv.length !== 1) throw new GbizinfoDownloadFormatError(`ZIP 内の CSV が1件ではありません（${csv.join(", ") || "なし"}）`);
  return join(dir, csv[0]);
}

async function main() {
  const { values } = parseArgs({
    options: {
      kind: { type: "string" },
      input: { type: "string" },
      out: { type: "string" },
      "retrieved-at": { type: "string" },
      download: { type: "boolean", default: false },
      "download-dir": { type: "string", default: "pipeline/gbizinfo-download" },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const kind = values.kind;
  if (!kind) throw new GbizinfoConfigError("--kind が必要です");
  const spec = kindSpec(kind);
  let input = values.input;
  let retrievedAt = values["retrieved-at"];

  if (values.download) {
    // Today in Japan: the retrieval date is the day the file was taken, not a guess.
    retrievedAt = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const dir = resolve(values["download-dir"], kind);
    const zip = await downloadKind(kind, { dir });
    console.log(`保存: ${zip}`);
    input = extractCsv(zip, dir);
  }
  if (!input) throw new GbizinfoConfigError("--input <csv> か --download が必要です");
  // A local file's retrieval date cannot be known from the file, so it must be stated.
  if (!retrievedAt) throw new GbizinfoConfigError("--input のときは --retrieved-at YYYY-MM-DD（ファイルを取得した日）が必要です");

  // Timed apart: reading the 3,970 company files (~220 MB) is a fixed cost, the CSV pass grows with the file.
  const t0 = performance.now();
  const targets = loadTargetCorporateNumbers();
  const t1 = performance.now();
  const { companies, stats } = await convertDownloadRows(csvRowsFromFile(input), {
    kind, targets, retrievedAt, fileLabel: `${spec.downfile}_UTF-8`,
  });
  const t2 = performance.now();
  console.log(JSON.stringify({
    kind, targets: targets.size, companies: Object.keys(companies).length, ...stats,
    targetsSeconds: +((t1 - t0) / 1000).toFixed(1), csvSeconds: +((t2 - t1) / 1000).toFixed(1),
    peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024),
  }));

  if (values["dry-run"]) return;
  if (!values.out) throw new GbizinfoConfigError("--out <json> が必要です（--dry-run なら不要）");
  const file = {
    source:
      `gBizINFO（経済産業省）データダウンロード「${spec.label}」。政府標準利用規約（第2.0版）。出典：「gBizINFO」（経済産業省）。データを加工して作成。` +
      `列定義は${spec.columns?.verifiedAt ? `${spec.columns.verifiedAt}確認` : "想定（実ファイル未確認）"}。空欄はレコードを作らない（記録なし≠実績なし）。`,
    generatedAt: retrievedAt,
    companies,
  };
  writeFileSync(values.out, JSON.stringify(file, null, 1) + "\n");
  console.log(`書き出し: ${values.out}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(`${error.name}: ${error.message}`);
    process.exit(error instanceof GbizinfoStopError ? 2 : 1);
  });
}
