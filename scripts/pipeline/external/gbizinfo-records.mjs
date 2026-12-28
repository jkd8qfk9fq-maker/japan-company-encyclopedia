/**
 * 国の記録 (JCE-447): 表彰・届出認定・国の調達 from gBizINFO's bulk files → src/data/gbiz-records.json.
 *
 *   node scripts/pipeline/external/gbizinfo-records.mjs --download            # needs GBIZINFO_API_TOKEN
 *   node scripts/pipeline/external/gbizinfo-records.mjs --dir <dir of CSVs> --retrieved-at YYYY-MM-DD
 *
 * Rows are matched by 法人番号 alone. Repeats of one award are one line with its years; procurement is a count, its
 * years and buyers, and a few contracts as printed. The prices are never added up: unit-price contracts (「単価契約」) and
 * joint contracts stand in the same column as whole ones. No row for a company is no entry, never 「なし」.
 */

import { execFileSync } from "node:child_process";
import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { downloadKind, GBIZINFO_DOWNLOAD_KINDS, GbizinfoDownloadFormatError, loadTargetCorporateNumbers, parseCsvStream, toIsoDate } from "./gbizinfo-download.mjs";

const ROOT = resolve(import.meta.dirname, "../../..");
const OUT = join(ROOT, "src/data/gbiz-records.json");
export const RECORD_KINDS = /** @type {const} */ (["commendation", "certification", "procurement"]);

/** The columns as the files of 2026-12-28 carry them. A file without one of them is refused. */
const COLUMNS = {
  commendation: ["法人番号", "商号または名称", "証明日", "名称", "部門", "発行元", "備考"],
  certification: ["法人番号", "商号または名称", "証明日", "名称", "発行元"],
  procurement: ["法人番号", "商号または名称", "受注日", "件名", "落札価格", "組織名"],
};
/** Fewer companies than this is a broken file, not news (1,206 / 1,111 / 865 on 2026-12-28). */
const FEWEST = { commendation: 900, certification: 800, procurement: 650 };
const SHOWN = { recent: 8, largest: 5, buyers: 5 };

/**
 * The rows of one file that belong to `targets`, by company id.
 * @param {AsyncIterable<string[]>} rows header first
 * @param {keyof typeof COLUMNS} kind
 * @param {Map<string, string>} targets
 */
export async function rowsByCompany(rows, kind, targets) {
  /** @type {Map<string, Record<string, string>[]>} */
  const found = new Map();
  /** @type {string[] | null} */
  let header = null;
  for await (const row of rows) {
    if (!header) {
      header = row.map((h) => h.trim());
      const missing = COLUMNS[kind].filter((c) => !header?.includes(c));
      if (missing.length) throw new GbizinfoDownloadFormatError(`${kind}: 列がありません: ${missing.join(", ")}（実際: ${header.join(", ")}）`);
      continue;
    }
    const cells = Object.fromEntries(header.map((h, i) => [h, (row[i] ?? "").trim()]));
    const id = targets.get(cells["法人番号"]);
    if (id) found.set(id, [...(found.get(id) ?? []), cells]);
  }
  return found;
}

const yearOf = (/** @type {string} */ text) => /^(?:19|20)\d{2}$/.exec(text.normalize("NFKC"))?.[0];

/** One line per award or registration, its years newest first. A row with no name says nothing and is left out. */
export function groupRecords(/** @type {Record<string, string>[]} */ rows) {
  const groups = new Map();
  for (const r of rows) {
    if (!r["名称"]) continue;
    const section = r["部門"] ?? "";
    // 部門 holds the year of the award for くるみん and the like, and the office that keeps the list for 競争参加資格.
    const year = toIsoDate(r["証明日"])?.slice(0, 4) ?? yearOf(section);
    const detail = r["備考"] === undefined ? "" : [yearOf(section) ? "" : section, r["備考"]].filter(Boolean).join("・");
    const key = [r["名称"], r["発行元"], detail].join("\u0000");
    const group = groups.get(key) ?? { title: r["名称"], issuer: r["発行元"], ...(detail ? { detail } : {}), years: [] };
    if (year && !group.years.includes(Number(year))) group.years.push(Number(year));
    groups.set(key, group);
  }
  for (const g of groups.values()) g.years.sort((/** @type {number} */ a, /** @type {number} */ b) => b - a);
  return [...groups.values()].sort((a, b) => (b.years[0] ?? 0) - (a.years[0] ?? 0) || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
}

const countBy = (/** @type {string[]} */ values) => {
  const n = new Map();
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n];
};

/** Contracts: how many, in which years, for whom, and a few as printed. A price that is blank stays null. */
export function sumUpProcurement(/** @type {Record<string, string>[]} */ rows) {
  const all = rows.filter((r) => r["件名"] && toIsoDate(r["受注日"])).map((r) => ({
    date: /** @type {string} */ (toIsoDate(r["受注日"])),
    title: r["件名"],
    price: /^\d+$/.test(r["落札価格"]) ? Number(r["落札価格"]) : null,
    buyer: r["組織名"],
  }));
  if (all.length === 0) return null;
  const order = (/** @type {typeof all[number]} */ a, /** @type {typeof all[number]} */ b) => (a.date === b.date ? (a.title < b.title ? -1 : a.title > b.title ? 1 : (b.price ?? 0) - (a.price ?? 0)) : a.date < b.date ? 1 : -1);
  const recent = [...all].sort(order).slice(0, SHOWN.recent);
  return {
    total: all.length,
    byYear: countBy(all.map((r) => r.date.slice(0, 4))).map(([year, count]) => ({ year: Number(year), count })).sort((a, b) => a.year - b.year),
    buyers: countBy(all.map((r) => r.buyer).filter(Boolean)).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)).slice(0, SHOWN.buyers),
    recent,
    // Said again only when there are more contracts than the newest ones already show.
    largest: all.length > SHOWN.recent ? all.filter((r) => r.price !== null).sort((a, b) => (b.price ?? 0) - (a.price ?? 0) || order(a, b)).slice(0, SHOWN.largest) : [],
  };
}

/** Width, spaces, marks and the legal form apart: 「ＴＩＳＩ株式会社」 differs from 「TIS株式会社」, 「ＴＤＫ株式会社」 does not from 「TDK株式会社」. */
export const sameName = (/** @type {string} */ a, /** @type {string} */ b) => {
  const plain = (/** @type {string} */ s) => s.normalize("NFKC").replace(/[\s・.,\-‐－ー]|株式会社/g, "").toUpperCase();
  return plain(a) === plain(b);
};

async function main() {
  const { values } = parseArgs({ options: { download: { type: "boolean", default: false }, dir: { type: "string", default: "pipeline/gbizinfo-download" }, "retrieved-at": { type: "string" } } });
  const dir = resolve(values.dir);
  const asOf = values.download ? new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) : values["retrieved-at"];
  if (!asOf || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw new Error("--retrieved-at YYYY-MM-DD（ファイルを受け取った日）が必要です");
  const targets = loadTargetCorporateNumbers();
  /** @type {Record<string, Record<string, unknown>>} */
  const companies = {};
  for (const kind of RECORD_KINDS) {
    if (values.download) {
      execFileSync("unzip", ["-o", "-q", await downloadKind(kind, { dir }), "-d", dir]);
      await new Promise((r) => setTimeout(r, 3000));
    }
    const found = await rowsByCompany(parseCsvStream(createReadStream(join(dir, `${GBIZINFO_DOWNLOAD_KINDS[kind].downfile}_UTF-8.csv`))), kind, targets);
    if (found.size < FEWEST[kind]) throw new GbizinfoDownloadFormatError(`${kind}: 一致した会社が${found.size}社しかありません（下限${FEWEST[kind]}社）`);
    for (const [id, rows] of found) {
      const value = kind === "procurement" ? sumUpProcurement(rows) : groupRecords(rows);
      if (!value || (Array.isArray(value) && value.length === 0)) continue;
      const own = (companies[id] ??= {});
      const company = JSON.parse(readFileSync(join(ROOT, `src/data/companies/${id}.json`), "utf8"));
      // The register carries today's name; the entry carries the name its filing was made under.
      if (!sameName(rows[0]["商号または名称"], company.officialName ?? company.name)) own.recordedName = rows[0]["商号または名称"];
      own[kind] = value;
    }
    console.log(`${GBIZINFO_DOWNLOAD_KINDS[kind].label}: ${found.size}社・${[...found.values()].reduce((n, r) => n + r.length, 0)}行`);
  }
  const sorted = Object.fromEntries(Object.entries(companies).sort(([a], [b]) => (a < b ? -1 : 1)));
  // One company a line: a monthly update then reads as the companies that changed.
  writeFileSync(OUT, `{"asOf":"${asOf}","companies":{\n${Object.entries(sorted).map(([id, v]) => `${JSON.stringify(id)}:${JSON.stringify(v)}`).join(",\n")}\n}}\n`);
  console.log(`${Object.keys(sorted).length}社を書き出しました`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(`${e.name}: ${e.message}`); process.exit(1); });
