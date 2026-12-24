/**
 * Current registered names and LEIs (JCE-359), kept beside the entries in src/data/company-identifiers.json.
 *
 *   node scripts/pipeline/company-identifiers.mjs --file <Edinetcode.zip | EdinetcodeDlInfo.csv> --lei <gleif.json> [--write]
 *   node scripts/pipeline/company-identifiers.mjs --fetch-lei <gleif.json>
 *
 * An entry keeps the name its registered 有価証券報告書 was filed under. Where the EDINET code list now prints another name
 * for the same EDINETコード, that name is recorded here with the list's date: the reader and the search find the company
 * by it. LEIs come from GLEIF (CC0) and are joined on the registry number alone — GLEIF holds the 会社法人等番号, which is
 * the 法人番号 without its first check digit. Nothing is matched by name; a number held by two records is left out.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseCodeList, readCodeListFile } from "./sync-listing.mjs";

const OUT = "src/data/company-identifiers.json";
const GLEIF = "https://api.gleif.org/api/v1/lei-records?filter%5Bentity.legalAddress.country%5D=JP&filter%5Bentity.category%5D=GENERAL&page%5Bsize%5D=200&page%5Bcursor%5D=*";
const COMPANY_REGISTRY = "RA000412"; // 法務局の会社登記

/** Spellings of one name: width, spaces, dots, hyphens and old kanji are not a change of name. */
const OLD_KANJI = { 髙: "高", 﨑: "崎", 邊: "辺", 邉: "辺", 條: "条", 濵: "浜", 德: "徳" };
export const sameName = (/** @type {string} */ a, /** @type {string} */ b) => fold(a) === fold(b);
const fold = (/** @type {string} */ s) =>
  s.normalize("NFKC").replace(/[髙﨑邊邉條濵德]/g, (c) => OLD_KANJI[/** @type {keyof typeof OLD_KANJI} */ (c)]).replace(/更生会社|株式会社|\(.*?\)|[\s・･.,&\-－‐ー]/g, "").toLowerCase();

const tidy = (/** @type {string} */ s) => s.replace(/\s+/g, " ").trim();

/** @typedef {{ lei: string, registry: string | null, number: string | null, category: string, status: string }} LeiRecord */

/** @returns {Map<string, string>} 会社法人等番号 (12 digits) → LEI, numbers held once only */
export function leiByNumber(/** @type {LeiRecord[]} */ records) {
  /** @type {Map<string, string | null>} */
  const map = new Map();
  for (const r of records) {
    const number = (r.number ?? "").replace(/\D/g, "");
    if (r.registry !== COMPANY_REGISTRY || r.category !== "GENERAL" || r.status !== "ACTIVE" || number.length !== 12) continue;
    map.set(number, map.has(number) ? null : r.lei);
  }
  return new Map([...map].flatMap(([number, lei]) => (lei ? [[number, lei]] : [])));
}

/**
 * @param {{ id: string, officialName: string, officialNameNote?: string, edinetCode?: string, corporateNumber?: string }[]} entries
 * @param {Map<string, { name: string, nameEn: string }>} listed by EDINETコード
 * @param {Map<string, string>} leis
 */
export function identifiers(entries, listed, leis) {
  /** @type {Record<string, { currentName?: string, currentNameEn?: string, lei?: string }>} */
  const out = {};
  for (const e of [...entries].sort((a, b) => a.id.localeCompare(b.id))) {
    const row = e.edinetCode ? listed.get(e.edinetCode) : undefined;
    // A cover note that already prints the listed spelling (登記社名 株式会社三共) is not a later name.
    const renamed = row && !sameName(row.name, e.officialName) && !fold(e.officialNameNote?.replace(/[（）()]/g, " ") ?? "").includes(fold(row.name));
    const lei = e.corporateNumber ? leis.get(e.corporateNumber.slice(1)) : undefined;
    if (!renamed && !lei) continue;
    out[e.id] = { ...(renamed ? { currentName: tidy(row.name), ...(row.nameEn ? { currentNameEn: tidy(row.nameEn) } : {}) } : {}), ...(lei ? { lei } : {}) };
  }
  return out;
}

async function fetchLei(/** @type {string} */ path) {
  /** @type {LeiRecord[]} */
  const records = [];
  let published = "";
  /** @type {string | undefined} */
  let url = GLEIF;
  while (url) {
    /** @type {any} */
    const page = await (await fetch(url, { headers: { accept: "application/vnd.api+json" } })).json();
    if (!page.data) throw new Error(`GLEIF: ${JSON.stringify(page).slice(0, 200)}`);
    published = page.meta.goldenCopy.publishDate.slice(0, 10);
    for (const { attributes: a } of page.data) records.push({ lei: a.lei, registry: a.entity.registeredAt.id, number: a.entity.registeredAs, category: a.entity.category, status: a.entity.status });
    url = page.data.length > 0 ? page.links?.next : undefined;
  }
  writeFileSync(path, JSON.stringify({ published, records }));
  console.log(`GLEIF ${published}: ${records.length} 件`);
}

async function main() {
  const arg = (/** @type {string} */ name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const fetchTo = arg("--fetch-lei");
  if (fetchTo) return fetchLei(fetchTo);
  const [file, leiFile] = [arg("--file"), arg("--lei")];
  if (!file || !leiFile) throw new Error("--file と --lei が必要です");
  const list = parseCodeList(readCodeListFile(file));
  const lei = JSON.parse(readFileSync(leiFile, "utf8"));
  const entries = readdirSync("src/data/companies").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`src/data/companies/${f}`, "utf8")));
  const companies = identifiers(entries, new Map(list.rows.map((r) => [r.edinetCode, { name: r.name, nameEn: r.nameEn ?? "" }])), leiByNumber(lei.records));
  const values = Object.values(companies);
  console.log(`現在の登録名が違う ${values.filter((v) => v.currentName).length} 社 ／ LEI ${values.filter((v) => v.lei).length} 社`);
  if (process.argv.includes("--write")) writeFileSync(OUT, `${JSON.stringify({ names: { source: "EDINETコードリスト（金融庁）", asOf: list.asOf }, lei: { source: "GLEIF", asOf: lei.published }, companies }, null, 1)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
