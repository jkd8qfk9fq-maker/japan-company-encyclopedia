#!/usr/bin/env node
/**
 * The 臨時報告書 that report the votes of a shareholders' meeting (JCE-419): 企業内容等の開示に関する内閣府令 第19条第2項第9号の2.
 * EDINET's day index states the clause a 臨時報告書 is filed under, so only those are asked for. Read-only, like
 * filing-dump.mjs: it registers nothing, and the rule for reading the tables is tried on its output.
 *
 *   node scripts/pipeline/votes-dump.mjs --out out [--days 400] [--limit N] [--reuse <file>]
 *
 * `--reuse`: an earlier dump. A report never changes once filed, so only those it could not read are asked for (JCE-453).
 *
 * Out: `votes.jsonl.gz`, one line per filing — { id, docId, submittedAt, docTypeCode, parentDocId, reason, blocks } — and `reasons.json`,
 * how many 臨時報告書 name each clause.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { documentsOn, downloadDocument, eachDate, jstToday } from "../research/edinet.mjs";
import { htmlToBlocks } from "./filing-texts/extract-filing-texts.mjs";

/** 「第19条第2項第9号の2」, in whichever digits and spacing the filer typed. */
export const reportsVotes = (/** @type {unknown} */ reason) => /(第9号の2|九号の二)(?![0-9])/.test(String(reason ?? "").normalize("NFKC").replace(/\s+/g, ""));

async function main() {
  const args = process.argv.slice(2);
  const option = (/** @type {string} */ name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const out = option("--out");
  if (!out) throw new Error("--out が必要です");
  mkdirSync(out, { recursive: true });
  const dir = join(process.cwd(), "src/data/companies");
  /** @type {Map<string, string>} */
  const byFiler = new Map();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const { id, edinetCode } = JSON.parse(readFileSync(join(dir, f), "utf8"));
    if (edinetCode) byFiler.set(edinetCode, id);
  }
  const from = new Date(Date.parse(jstToday()) - Number(option("--days") ?? 400) * 86_400_000).toISOString().slice(0, 10);
  /** @type {any[]} */
  const wanted = [];
  /** @type {Record<string, number>} */
  const reasons = {};
  for (const date of eachDate(from, jstToday())) {
    for (const row of (await documentsOn(date)).results ?? []) {
      // 180 臨時報告書, 190 its correction.
      if (!["180", "190"].includes(row.docTypeCode) || !byFiler.has(row.edinetCode)) continue;
      const reason = row.currentReportReason ?? "（記載なし）";
      reasons[reason] = (reasons[reason] ?? 0) + 1;
      if (reportsVotes(reason)) wanted.push({ id: byFiler.get(row.edinetCode), docId: row.docID, submittedAt: String(row.submitDateTime ?? date).slice(0, 10), docTypeCode: row.docTypeCode, parentDocId: row.parentDocID ?? null, reason });
    }
  }
  writeFileSync(join(out, "reasons.json"), JSON.stringify(Object.fromEntries(Object.entries(reasons).sort((a, b) => b[1] - a[1])), null, 1));
  console.log(`議決結果の臨時報告書 ${wanted.length} 件`);
  const reuse = option("--reuse");
  const read = new Map((reuse && existsSync(reuse) ? gunzipSync(readFileSync(reuse)).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []).filter((l) => l.blocks.length > 0).map((l) => [l.docId, l.blocks]));
  const lines = wanted.filter((doc) => read.has(doc.docId)).map((doc) => ({ ...doc, blocks: read.get(doc.docId) }));
  const queue = wanted.filter((doc) => !read.has(doc.docId)).slice(0, Number(option("--limit") ?? Infinity));
  console.log(`前の読み出しから ${lines.length} 件、新しく取る ${queue.length} 件`);
  let failed = 0;
  // Four at once share the client's one throttle.
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let doc = queue.shift(); doc; doc = queue.shift()) {
      try {
        const zip = await downloadDocument(doc.docId, 1);
        const names = zip ? execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).split("\n").filter((n) => /^XBRL\/PublicDoc\/.*\.htm$/.test(n)).sort() : [];
        const blocks = names.flatMap((n) => htmlToBlocks(execFileSync("unzip", ["-p", zip, n], { maxBuffer: 64 << 20 }).toString("utf8").replace(/<\/?ix:[^>]*>/gi, ""), { spans: true }).blocks);
        lines.push({ ...doc, blocks });
        if (zip) rmSync(zip, { force: true });
      } catch (error) {
        failed++;
        lines.push({ ...doc, blocks: [], problem: /** @type {Error} */ (error).message });
      }
      if (lines.length % 200 === 0) console.log(`${lines.length} / ${wanted.length}`);
    }
  }));
  writeFileSync(join(out, "votes.jsonl.gz"), gzipSync(lines.sort((a, b) => a.docId.localeCompare(b.docId)).map((l) => JSON.stringify(l)).join("\n")));
  writeFileSync(join(out, "summary.md"), `## 議決権行使結果の臨時報告書の読み出し（JCE-419、登録はしない）\n\n- 対象: ${wanted.length}件\n- 取得できなかった: ${failed}件\n`);
}

if (process.argv[1]?.endsWith("votes-dump.mjs")) main().catch((error) => { console.error(error); process.exit(1); });
