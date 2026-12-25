#!/usr/bin/env node
/**
 * 大量保有報告書 on the companies this site has (JCE-423): who reported holding more than 5% of a company's shares, and
 * each later change. EDINET's day index names the issuer, so only reports on registered companies are asked for.
 * Read-only, like votes-dump.mjs: it registers nothing, and the rule for reading the facts is tried on its output.
 *
 *   node scripts/pipeline/large-holdings-dump.mjs --out out [--days 400] [--limit N]
 *
 * Out: `large-holdings.jsonl.gz`, one line per filing — { id, docId, submittedAt, docTypeCode, parentDocId, description, facts }.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { documentsOn, downloadDocument, eachDate, jstToday } from "../research/edinet.mjs";

/** Holders can be private persons: where they live, when they were born and whom to call is never written down. */
export const isPrivate = (/** @type {string} */ element) => /Address|Location|Telephone|Birth|Occupation|Contact|PersonInCharge|Representative|Agent/i.test(element);

/** @param {string} text one file of EDINET's CSV @returns {[element: string, context: string, value: string][]} */
export function holdingFacts(text) {
  const [head, ...rows] = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map((l) => l.split("\t").map((c) => c.replace(/^"|"$/g, "")));
  const [element, context, value] = ["要素ID", "コンテキストID", "値"].map((name) => (head ?? []).indexOf(name));
  if ([element, context, value].includes(-1)) return [];
  return rows.flatMap((r) => {
    const v = (r[value] ?? "").trim();
    return v === "" || v.length > 400 || /TextBlock$/.test(r[element]) || isPrivate(r[element]) ? [] : [/** @type {[string, string, string]} */ ([r[element], r[context], v])];
  });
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
      if (id) wanted.push({ id, docId: row.docID, submittedAt: String(row.submitDateTime ?? date).slice(0, 10), docTypeCode: row.docTypeCode, parentDocId: row.parentDocID ?? null, description: row.docDescription ?? null });
    }
  }
  console.log(`大量保有の報告 ${wanted.length} 件`);
  const queue = wanted.slice(0, Number(option("--limit") ?? Infinity));
  const lines = [];
  let failed = 0;
  // Four at once share the client's one throttle.
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let doc = queue.shift(); doc; doc = queue.shift()) {
      try {
        const zip = await downloadDocument(doc.docId, 5);
        const names = zip ? execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).split("\n").filter((n) => /jplvh[^/]*\.csv$/.test(n)) : [];
        lines.push({ ...doc, facts: names.flatMap((n) => holdingFacts(execFileSync("unzip", ["-p", zip, n], { maxBuffer: 64 << 20 }).toString("utf16le"))) });
        if (zip) rmSync(zip, { force: true });
      } catch (error) {
        failed++;
        lines.push({ ...doc, facts: [], problem: /** @type {Error} */ (error).message });
      }
      if (lines.length % 500 === 0) console.log(`${lines.length} / ${wanted.length}`);
    }
  }));
  writeFileSync(join(out, "large-holdings.jsonl.gz"), gzipSync(lines.sort((a, b) => a.docId.localeCompare(b.docId)).map((l) => JSON.stringify(l)).join("\n")));
  writeFileSync(join(out, "summary.md"), `## 大量保有報告書の読み出し（JCE-423、登録はしない）\n\n- 対象: ${wanted.length}件\n- 取得できなかった: ${failed}件\n- 事実が1つもない: ${lines.filter((l) => l.facts.length === 0).length}件\n`);
}

if (process.argv[1]?.endsWith("large-holdings-dump.mjs")) main().catch((error) => { console.error(error); process.exit(1); });
