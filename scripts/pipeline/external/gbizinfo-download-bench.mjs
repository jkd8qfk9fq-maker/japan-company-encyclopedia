/**
 * Offline measurement of the download route (JCE-324): a SYNTHETIC CSV in the assumed 補助金情報 layout — made-up
 * 13-digit numbers, made-up titles and amounts, quoted fields with commas, doubled quotes and line breaks, blank cells
 * — streamed through parseCsvStream → convertDownloadRows against a synthetic target set the size of the real one
 * (3,704). No real company number or value is used, and nothing is fetched.
 *
 *   node scripts/pipeline/external/gbizinfo-download-bench.mjs [--rows 100000] [--dir /tmp/gbizinfo-bench]
 */

import { createReadStream, createWriteStream, mkdirSync, statSync } from "node:fs";
import { once } from "node:events";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { convertDownloadRows, parseCsvStream } from "./gbizinfo-download.mjs";

const { values } = parseArgs({
  options: { rows: { type: "string", default: "100000" }, dir: { type: "string", default: "/tmp/gbizinfo-bench" } },
});
const rows = Number(values.rows);
const TARGETS = 3704;
// Every 25th row belongs to a target, which is in the order of the listed share of all corporations' rows a real
// file would match; the exact real share is unknown until a file is downloaded.
const MATCH_EVERY = 25;

/** Dummy numbers: 9 then 12 digits. Not check-digit valid, so not a real 法人番号. */
const dummy = (n) => `9${String(n).padStart(12, "0")}`;
const targets = new Map(Array.from({ length: TARGETS }, (_, i) => [dummy(i), `synthetic-company-${i}`]));

mkdirSync(values.dir, { recursive: true });
const path = join(values.dir, `synthetic-subsidy-${rows}.csv`);
const out = createWriteStream(path);
const write = async (s) => {
  if (!out.write(s)) await once(out, "drain");
};
await write("\uFEFF法人番号,法人名,本社所在地,認定日,補助金等,金額,対象,府省\r\n");
for (let i = 0; i < rows; i++) {
  const cn = i % MATCH_EVERY === 0 ? dummy(i % TARGETS) : dummy(TARGETS + i);
  const title = i % 7 === 0 ? `"架空事業${i}、""試行""\n第${i % 3}期"` : `架空事業${i}`;
  const amount = i % 11 === 0 ? "" : String((i * 37) % 10_000_000);
  const date = i % 13 === 0 ? "" : `2025-0${(i % 9) + 1}-1${i % 9}`;
  await write(`${cn},架空法人${i},架空県架空市${i},${date},${title},${amount},"架空対象, ${i}",架空省\r\n`);
}
out.end();
await once(out, "finish");
const bytes = statSync(path).size;

const rssBefore = process.memoryUsage().rss;
const t0 = performance.now();
const { companies, stats } = await convertDownloadRows(parseCsvStream(createReadStream(path, { highWaterMark: 1 << 20 })), {
  kind: "subsidy",
  targets,
  retrievedAt: "2026-12-19",
});
const seconds = (performance.now() - t0) / 1000;
console.log(
  JSON.stringify(
    {
      rows,
      fileMb: +(bytes / 1e6).toFixed(1),
      seconds: +seconds.toFixed(2),
      mbPerSecond: +(bytes / 1e6 / seconds).toFixed(1),
      rowsPerSecond: Math.round(rows / seconds),
      matchedCompanies: Object.keys(companies).length,
      ...stats,
      rssBeforeMb: Math.round(rssBefore / 1e6),
      rssAfterMb: Math.round(process.memoryUsage().rss / 1e6),
      peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024),
      heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1e6),
    },
    null,
    1,
  ),
);
