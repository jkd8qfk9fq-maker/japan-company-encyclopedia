#!/usr/bin/env node
/**
 * 大量保有報告書 on the companies this site has (JCE-423): who reported holding more than 5% of a company's shares, and
 * each later change. EDINET's day index names the issuer, so only reports on registered companies are asked for.
 * Read-only, like votes-dump.mjs: it registers nothing, and the rule for reading the facts is tried on its output.
 *
 *   node scripts/pipeline/large-holdings-dump.mjs --out out [--days 400] [--limit N] [--reuse <dir>]
 *
 * `--reuse`: earlier dumps, anywhere under the directory. A report never changes once filed, so only those they lack are asked for.
 *
 * Out: `large-holdings.jsonl.gz`, one line per filing — { id, docId, submittedAt, docTypeCode, parentDocId, description, facts }.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { documentsOn, downloadDocument, eachDate, jstToday } from "../research/edinet.mjs";

/** Holders can be private persons: where they live, when they were born and whom to call is never written down. */
export const isPrivate = (/** @type {string} */ element) => /Address|Location|Telephone|Birth|Occupation|Contact|PersonInCharge|Representative|Agent/i.test(element);

/** Whether a value is worth writing down at all. */
const kept = (/** @type {string} */ element, /** @type {string} */ value) => value !== "" && value.length <= 400 && !/TextBlock$/.test(element) && !isPrivate(element);

/** @param {string} text one file of EDINET's CSV @returns {[element: string, context: string, value: string][]} */
export function holdingFacts(text) {
  const [head, ...rows] = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map((l) => l.split("\t").map((c) => c.replace(/^"|"$/g, "")));
  const [element, context, value] = ["要素ID", "コンテキストID", "値"].map((name) => (head ?? []).indexOf(name));
  if ([element, context, value].includes(-1)) return [];
  return rows.flatMap((r) => {
    const v = (r[value] ?? "").trim();
    return !kept(r[element], v) ? [] : [/** @type {[string, string, string]} */ ([r[element], r[context], v])];
  });
}

/** The same facts from the XBRL itself: for a report EDINET gives no CSV of. @param {string} xml @returns {[element: string, context: string, value: string][]} */
export function instanceFacts(xml) {
  const text = (/** @type {string} */ s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim();
  return [...xml.matchAll(/<(jplvh[\w-]*:\w+|jpdei_cor:\w+)\s([^>]*?)(?:\/>|>([^<]*(?:<!\[CDATA\[[\s\S]*?\]\]>)?[^<]*)<\/\1>)/g)].flatMap(([, element, attributes, value]) => {
    const context = /contextRef="([^"]*)"/.exec(attributes)?.[1];
    const v = /xsi:nil="true"/.test(attributes) ? "－" : text(value ?? "");
    return context && kept(element, v) ? [/** @type {[string, string, string]} */ ([element, context, v])] : [];
  });
}

/** Of several dumps, the first good reading of each report. @param {any[][]} dumps @returns {Map<string, { facts: [string, string, string][], from: "csv" | "xbrl" }>} */
export function readingsOf(dumps) {
  const good = new Map();
  for (const line of dumps.flat()) if (line.facts?.length > 0 && !good.has(line.docId)) good.set(line.docId, { facts: line.facts, from: line.from ?? "csv" });
  return good;
}

/** EDINET says 「too many requests」 in the body of a 200, which the client's own retry does not see. @param {string} docId @param {1 | 5} type */
async function downloadPatiently(docId, type) {
  for (let attempt = 1; ; attempt++) {
    const file = await downloadDocument(docId, type);
    if (!file || attempt === 6 || !/"statusCode"\s*:\s*"?429/i.test(readFileSync(file).subarray(0, 160).toString("utf8"))) return file;
    rmSync(file, { force: true });
    await new Promise((r) => setTimeout(r, 60_000));
  }
}

/** @param {string} docId @returns {Promise<{ facts: [string, string, string][], from: "csv" | "xbrl" }>} */
async function factsOf(docId) {
  /** @type {string[]} */
  const answers = [];
  for (const [type, from, name] of /** @type {const} */ ([[5, "csv", /jplvh[^/]*\.csv$/], [1, "xbrl", /PublicDoc\/[^/]*jplvh[^/]*\.xbrl$/]])) {
    const file = await downloadPatiently(docId, type);
    if (!file) { answers.push(`${from}: なし`); continue; }
    try {
      const head = readFileSync(file).subarray(0, 160);
      // EDINET answers a missing form with a JSON message instead of a zip.
      if (head.subarray(0, 2).toString("latin1") !== "PK") { answers.push(`${from}: ${head.toString("utf8").replace(/\s+/g, " ")}`); continue; }
      const names = execFileSync("unzip", ["-Z1", file], { encoding: "utf8" }).split("\n").filter((n) => name.test(n));
      const facts = names.flatMap((n) => { const raw = execFileSync("unzip", ["-p", file, n], { maxBuffer: 64 << 20 }); return from === "csv" ? holdingFacts(raw.toString("utf16le")) : instanceFacts(raw.toString("utf8")); });
      if (facts.length > 0) return { facts, from };
      answers.push(`${from}: 事実がない`);
    } finally {
      rmSync(file, { force: true });
    }
  }
  throw new Error(answers.join(" / "));
}

async function main() {
  const args = process.argv.slice(2);
  const option = (/** @type {string} */ name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const out = option("--out");
  if (!out) throw new Error("--out が必要です");
  mkdirSync(out, { recursive: true });
  const dir = join(process.cwd(), "src/data/companies");
  /** @type {Map<string, string>} */
  const byIssuer = new Map();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const { id, edinetCode } = JSON.parse(readFileSync(join(dir, f), "utf8"));
    if (edinetCode) byIssuer.set(edinetCode, id);
  }
  const from = new Date(Date.parse(jstToday()) - Number(option("--days") ?? 400) * 86_400_000).toISOString().slice(0, 10);
  /** @type {any[]} */
  const wanted = [];
  for (const date of eachDate(from, jstToday())) {
    for (const row of (await documentsOn(date)).results ?? []) {
      // 350 大量保有報告書 and 変更報告書, 360 their corrections.
      if (!["350", "360"].includes(row.docTypeCode)) continue;
      const id = byIssuer.get(row.issuerEdinetCode ?? row.subjectEdinetCode ?? "");
      if (id) wanted.push({ id, docId: row.docID, submittedAt: String(row.submitDateTime ?? date).slice(0, 10), docTypeCode: row.docTypeCode, parentDocId: row.parentDocID ?? null, description: row.docDescription ?? null, filer: row.filerName ?? null, filerCode: row.edinetCode ?? null, csv: row.csvFlag ?? null, xbrl: row.xbrlFlag ?? null });
    }
  }
  console.log(`大量保有の報告 ${wanted.length} 件`);
  const reuse = option("--reuse");
  const readings = readingsOf((reuse ? readdirSync(reuse, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("large-holdings.jsonl.gz")) : []).map((f) => gunzipSync(readFileSync(join(reuse ?? "", f))).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))));
  const lines = wanted.filter((doc) => readings.has(doc.docId)).map((doc) => ({ ...doc, ...readings.get(doc.docId) }));
  const queue = wanted.filter((doc) => !readings.has(doc.docId)).slice(0, Number(option("--limit") ?? Infinity));
  console.log(`前の読み出しから ${lines.length} 件、新しく取る ${queue.length} 件`);
  let failed = 0;
  // Four at once share the client's one throttle.
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let doc = queue.shift(); doc; doc = queue.shift()) {
      try {
        lines.push({ ...doc, ...(await factsOf(doc.docId)) });
      } catch (error) {
        failed++;
        lines.push({ ...doc, facts: [], problem: /** @type {Error} */ (error).message });
      }
      if (lines.length % 500 === 0) console.log(`${lines.length} / ${wanted.length}`);
    }
  }));
  writeFileSync(join(out, "large-holdings.jsonl.gz"), gzipSync(lines.sort((a, b) => a.docId.localeCompare(b.docId)).map((l) => JSON.stringify(l)).join("\n")));
  writeFileSync(join(out, "summary.md"), `## 大量保有報告書の読み出し（JCE-423、登録はしない）\n\n- 対象: ${wanted.length}件\n- 取得できなかった: ${failed}件\n- XBRL本体から読んだ: ${lines.filter((l) => l.from === "xbrl").length}件\n`);
}

if (process.argv[1]?.endsWith("large-holdings-dump.mjs")) main().catch((error) => { console.error(error); process.exit(1); });
