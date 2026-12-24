/**
 * Record which registered companies JPX's list of delisted stocks names, and the date it prints (JCE-381).
 *
 *   node scripts/pipeline/sync-delistings.mjs --as-of YYYY-MM-DD [--write] <page.html> [<page.html> …]
 *
 * The pages are https://www.jpx.co.jp/listing/stocks/delisted/index.html and archives-01.html, saved by hand (the same
 * list JCE-211 confirmed its dates on). Matched by securities code AND name: a row whose name differs from the entry's is
 * printed and left out, never guessed. Writes src/data/tse-delistings.json only — no entry, no status, no figure changes.
 * Dates already recorded are kept when the list no longer shows them (it covers about two years).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };
const cellText = (/** @type {string} */ html) => html.replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ENTITY[/** @type {keyof typeof ENTITY} */ (e)]).trim();

/** @param {string} html @returns {{ on: string, name: string, code: string }[]} */
export function readDelistedPage(html) {
  const rows = [];
  for (const [, row] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => cellText(m[1]));
    const date = cells[0]?.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
    if (!date || !/^[0-9][0-9A-Z]{3}$/.test(cells[2] ?? "")) continue;
    rows.push({ on: `${date[1]}-${date[2]}-${date[3]}`, name: cells[1], code: cells[2] });
  }
  return rows;
}

/** 「（株）ソフト９９コーポレーション」 and 「株式会社ソフト99コーポレーション」 are one name. @param {string} name */
export const foldName = (name) => name.normalize("NFKC").replace(/\(株\)|株式会社|\(.*?\)|[\s・.,&'’-]/g, "").toLowerCase();

/**
 * @param {{ on: string, name: string, code: string }[]} rows
 * @param {{ id: string, code: string, names: string[] }[]} entries
 */
export function matchDelistings(rows, entries) {
  const byCode = new Map(entries.map((e) => [e.code, e]));
  const matched = [];
  const differs = [];
  for (const row of rows) {
    const entry = byCode.get(row.code);
    if (!entry) continue;
    if (entry.names.some((n) => foldName(n) === foldName(row.name))) matched.push({ id: entry.id, on: row.on });
    else differs.push({ ...row, id: entry.id, names: entry.names });
  }
  return { matched, differs };
}

function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf("--as-of");
  const asOf = at === -1 ? "" : args[at + 1];
  const pages = args.filter((a, i) => !a.startsWith("--") && i !== at + 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || pages.length === 0) {
    console.error("使い方: node scripts/pipeline/sync-delistings.mjs --as-of YYYY-MM-DD [--write] <page.html> …");
    process.exit(1);
  }
  const rows = pages.flatMap((p) => {
    const found = readDelistedPage(readFileSync(p, "utf8"));
    if (found.length === 0) throw new Error(`${p}: 上場廃止銘柄の行が1つも読めない`);
    return found;
  });
  const dir = join(process.cwd(), "src/data/companies");
  const entries = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => {
    const e = JSON.parse(readFileSync(join(dir, f), "utf8"));
    return { id: e.id, code: String(e.code), names: [e.name, e.officialName].filter(Boolean) };
  });
  const { matched, differs } = matchDelistings(rows, entries);
  for (const d of differs) console.log(`名前が違うため見送り: ${d.code} 一覧「${d.name}」 掲載「${d.names.join("／")}」（${d.id}）`);

  const out = join(process.cwd(), "src/data/tse-delistings.json");
  const before = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")).companies : [];
  const all = new Map(before.map((/** @type {{ id: string }} */ c) => [c.id, c]));
  for (const m of matched) all.set(m.id, m);
  const companies = [...all.values()].sort((a, b) => a.id.localeCompare(b.id));
  console.log(`一覧 ${rows.length} 行、掲載会社と一致 ${matched.length} 社、記録 ${companies.length} 社`);
  if (args.includes("--write")) {
    writeFileSync(out, `${JSON.stringify({ source: "https://www.jpx.co.jp/listing/stocks/delisted/index.html", asOf, companies }, null, 1)}\n`);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
