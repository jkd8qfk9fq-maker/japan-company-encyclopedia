#!/usr/bin/env node
/**
 * How many companies of each industry write about an economic topic in 事業等のリスク (JCE-397), from the filing dump:
 *
 *   node scripts/filing-text/topics.mjs --dump <dir> --previous <dir>     writes src/data/filing-topics.json
 *
 * --previous is the dump of the year before (the one build.mjs compares with): who writes the word now and did not, and
 * the reverse (JCE-401).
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
  { id: "interest-rates", term: "金利", indicators: ["japan-new-loan-rate", "us-treasury-10y", "japan-government-bond-10y", "us-federal-funds-rate"] },
  { id: "labour-costs", term: "人件費", indicators: ["japan-cash-earnings"] },
  { id: "labour-shortage", term: "人手不足", indicators: ["japan-job-offers-ratio"] },
  { id: "logistics-costs", term: "物流費", indicators: ["japan-services-producer-prices"] },
  { id: "tariffs", term: "関税", indicators: ["japan-export-prices"] },
  { id: "semiconductors", term: "半導体", indicators: ["japan-exports-semiconductors"] },
  { id: "consumer-spending", term: "個人消費", indicators: ["japan-retail-sales"] },
  { id: "public-works", term: "公共投資", indicators: ["japan-public-investment"] },
  { id: "housing-starts", term: "住宅着工", indicators: ["japan-housing-starts"] },
  { id: "inbound", term: "インバウンド", indicators: [] },
  { id: "china", term: "中国", indicators: [] },
];

/** The topics a filing's 事業等のリスク mentions; null when the section was not read. @param {any} line @returns {Set<string> | null} */
export function topicsOf(line) {
  const text = paragraphs(line.sections[SECTIONS.risks] ?? []).map(fold);
  if (text.length === 0) return null;
  return new Set(TOPICS.filter((t) => text.some((/** @type {string} */ p) => p.includes(fold(t.term)))).map((t) => t.id));
}

/**
 * @param {Iterable<any>} lines @param {Map<string, string>} industryOf
 * @param {Map<string, { periodEnd: string, topics: Set<string> }>} [before] the same company's filing of the year before
 */
export function countTopics(lines, industryOf, before = new Map()) {
  /** @type {Record<string, number>} */
  const base = {};
  const topics = TOPICS.map((t) => ({ ...t, companies: /** @type {Record<string, number>} */ ({}), added: /** @type {string[]} */ ([]), dropped: /** @type {string[]} */ ([]) }));
  let compared = 0;
  let companies = 0;
  let from = "";
  let to = "";
  for (const line of lines) {
    const industry = industryOf.get(line.id);
    const now = topicsOf(line);
    if (!industry || !now) continue;
    companies++;
    if (!from || line.periodEnd < from) from = line.periodEnd;
    if (line.periodEnd > to) to = line.periodEnd;
    base[industry] = (base[industry] ?? 0) + 1;
    // Only against the report one normal year earlier: a gap would call an old change new.
    const last = before.get(line.id);
    const days = last ? (Date.parse(line.periodEnd) - Date.parse(last.periodEnd)) / 86_400_000 : 0;
    const comparable = last !== undefined && days >= 340 && days <= 400;
    if (comparable) compared++;
    for (const t of topics) {
      if (now.has(t.id)) t.companies[industry] = (t.companies[industry] ?? 0) + 1;
      if (comparable && now.has(t.id) !== last.topics.has(t.id)) (now.has(t.id) ? t.added : t.dropped).push(line.id);
    }
  }
  for (const t of topics) { t.added.sort(); t.dropped.sort(); }
  return { companies, compared, periods: { from, to }, base, topics };
}

/** One file at a time: the whole dump does not fit beside everything else in memory. @param {string} dir */
function* linesOf(dir) {
  for (const f of readdirSync(dir).filter((f) => /^dump-\d+\.jsonl\.gz$/.test(f)).sort())
    for (const l of gunzipSync(readFileSync(join(dir, f))).toString("utf8").split("\n")) if (l) yield JSON.parse(l);
}

if (import.meta.filename === process.argv[1]) {
  const arg = (/** @type {string} */ name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const [dir, previous] = [arg("--dump"), arg("--previous")];
  if (!dir || !previous) throw new Error("--dump <dir> and --previous <dir> are required");
  const before = new Map();
  for (const line of linesOf(previous)) {
    const topics = topicsOf(line);
    if (topics) before.set(line.id, { periodEnd: line.periodEnd, topics });
  }
  const industryOf = new Map(loadCoverageInput().companies.map((/** @type {any} */ c) => [c.id, (c.industries.find((/** @type {any} */ i) => i.primary) ?? c.industries[0])?.industryId]));
  const result = countTopics(linesOf(dir), industryOf, before);
  writeFileSync("src/data/filing-topics.json", `${JSON.stringify(result, null, 1)}\n`);
  console.log(result.companies, result.compared, result.periods, result.topics.map((t) => `${t.term} +${t.added.length} -${t.dropped.length}`).join(" "));
}
