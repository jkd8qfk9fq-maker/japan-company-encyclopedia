#!/usr/bin/env node
/**
 * How many companies of each industry write about an economic topic in 事業等のリスク (JCE-397), from the filing dump:
 *
 *   node scripts/filing-text/topics.mjs --dump <dir>     writes src/data/filing-topics.json
 *
 * The word counted is the word the page then searches for, in the same section of the same filing, so the count and the
 * list a reader opens agree. A count of who mentions a word: it says neither how large the effect is nor which way.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { fold } from "../../src/lib/filing-text-format.ts";
import { loadCoverageInput } from "../pipeline/coverage-audit.mjs";
import { paragraphs, SECTIONS } from "./build.mjs";

/** `term` is searched as it stands. `indicators`: public statistics on this site about the same thing. */
export const TOPICS = [
  { id: "exchange-rate", term: "為替", indicators: ["usd-jpy", "japan-real-effective-exchange-rate"] },
  { id: "raw-materials", term: "原材料", indicators: ["japan-import-prices", "japan-cgpi"] },
  { id: "crude-oil", term: "原油", indicators: ["us-wti-crude-oil", "japan-import-energy-prices"] },
  { id: "metals", term: "鋼材", indicators: ["japan-import-metal-prices"] },
  { id: "interest-rates", term: "金利", indicators: ["japan-new-loan-rate", "us-treasury-10y"] },
  { id: "labour-costs", term: "人件費", indicators: [] },
  { id: "labour-shortage", term: "人手不足", indicators: [] },
  { id: "logistics-costs", term: "物流費", indicators: ["japan-services-producer-prices"] },
  { id: "tariffs", term: "関税", indicators: ["japan-export-prices"] },
  { id: "semiconductors", term: "半導体", indicators: [] },
  { id: "consumer-spending", term: "個人消費", indicators: [] },
  { id: "public-works", term: "公共投資", indicators: [] },
  { id: "housing-starts", term: "住宅着工", indicators: [] },
  { id: "inbound", term: "インバウンド", indicators: [] },
  { id: "china", term: "中国", indicators: [] },
];

/** @param {Iterable<any>} lines @param {Map<string, string>} industryOf */
export function countTopics(lines, industryOf) {
  /** @type {Record<string, number>} */
  const base = {};
  const topics = TOPICS.map((t) => ({ ...t, companies: /** @type {Record<string, number>} */ ({}) }));
  let companies = 0;
  let from = "";
  let to = "";
  for (const line of lines) {
    const industry = industryOf.get(line.id);
    const text = paragraphs(line.sections[SECTIONS.risks] ?? []).map(fold);
    if (!industry || text.length === 0) continue;
    companies++;
    if (!from || line.periodEnd < from) from = line.periodEnd;
    if (line.periodEnd > to) to = line.periodEnd;
    base[industry] = (base[industry] ?? 0) + 1;
    for (const t of topics) if (text.some((/** @type {string} */ p) => p.includes(fold(t.term)))) t.companies[industry] = (t.companies[industry] ?? 0) + 1;
  }
  return { companies, periods: { from, to }, base, topics };
}

/** One file at a time: the whole dump does not fit beside everything else in memory. @param {string} dir */
function* linesOf(dir) {
  for (const f of readdirSync(dir).filter((f) => /^dump-\d+\.jsonl\.gz$/.test(f)).sort())
    for (const l of gunzipSync(readFileSync(join(dir, f))).toString("utf8").split("\n")) if (l) yield JSON.parse(l);
}

if (import.meta.filename === process.argv[1]) {
  const dir = process.argv[process.argv.indexOf("--dump") + 1];
  if (!process.argv.includes("--dump") || !dir) throw new Error("--dump <dir> is required");
  const industryOf = new Map(loadCoverageInput().companies.map((/** @type {any} */ c) => [c.id, (c.industries.find((/** @type {any} */ i) => i.primary) ?? c.industries[0])?.industryId]));
  const result = countTopics(linesOf(dir), industryOf);
  writeFileSync("src/data/filing-topics.json", `${JSON.stringify(result, null, 1)}\n`);
  console.log(result.companies, result.periods);
}
