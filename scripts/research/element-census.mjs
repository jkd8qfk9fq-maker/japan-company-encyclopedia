/**
 * Which XBRL elements the cached 有価証券報告書 actually carry, and in how many of them (read-only, JCE-353).
 * Asked before a figure is added to the site: how many companies' filings tag it, under which names, with what values.
 * A field is not built on a guess about what filings contain. Reads the cache only; writes nothing but its output file.
 *
 *   node scripts/research/element-census.mjs --out out/census.json
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readCsvRows } from "./edinet.mjs";
import { cachedZipPath } from "./statement-details.mjs";

const out = process.argv[process.argv.indexOf("--out") + 1];
const dir = join(process.cwd(), "src/data/companies");
const census = new Map();
// A slice of a CSV keeps the whole CSV in memory (JCE-327); a copy does not.
const own = (/** @type {string} */ s) => Buffer.from(s).toString();
let read = 0;
let missing = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const entry = JSON.parse(readFileSync(join(dir, file), "utf8"));
  const latest = entry.financials.reduce((a, b) => (b.periodEnd > a.periodEnd ? b : a));
  const source = entry.sources.find((s) => latest.sourceIds.includes(s.id));
  const docId = source?.docId ?? /S[0-9A-Z]{7}/.exec(source?.url ?? "")?.[0];
  const zip = docId && cachedZipPath(docId);
  if (!zip) { missing++; continue; }
  let rows;
  try { rows = readCsvRows(zip); } catch { missing++; continue; }
  // The zip stays; its unpacked copy would fill the runner's disk across thousands of filings.
  rmSync(`${zip}-extracted`, { recursive: true, force: true });
  read++;
  const seen = new Set();
  for (const row of rows) {
    const id = String(row["要素ID"] ?? "");
    const value = String(row["値"] ?? "").trim();
    if (!id || value === "" || value === "－") continue;
    // A filer's own extension element is one company's; only its suffix says anything across companies.
    const key = /^(jp|ifrs)/.test(id) && !/_E\d{5}/.test(id) ? id : `(拡張) ${id.replace(/^.*:/, "")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (key.startsWith("(拡張)") && !/Ratio|Number|Customer|Order|Contract|Sales|KPI/i.test(key)) continue;
    const item = census.get(key) ?? { label: own(row["項目名"] ?? ""), filings: 0, samples: [] };
    item.filings++;
    if (item.samples.length < 3) item.samples.push(own(`${entry.id}@${row["コンテキストID"]}=${value.slice(0, 80)}`));
    census.set(own(key), item);
  }
}
const elements = [...census].filter(([, v]) => v.filings >= 5).sort((a, b) => b[1].filings - a[1].filings);
writeFileSync(out, `${JSON.stringify({ read, missing, elements: Object.fromEntries(elements) }, null, 1)}\n`);
console.log(`有報 ${read} 件を読んだ（キャッシュになし ${missing} 件）。5件以上にある要素 ${elements.length} 種`);
