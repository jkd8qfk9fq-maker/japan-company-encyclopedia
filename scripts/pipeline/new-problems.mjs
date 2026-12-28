/**
 * What went wrong in this run that had not gone wrong before (JCE-448). A company whose filing no rule can read stays
 * held every day; when that alone turned every run red, a red run said nothing. So a run fails only on a new problem.
 * Everything held is still listed in the job summary and the run record.
 *
 *   node scripts/pipeline/new-problems.mjs --reports out [--runs pipeline/runs] [--not <run id>]
 *
 * Read-only. Exit 1 when a company is held or failed that the last recorded run did not hold or fail in the same step,
 * when a step stopped on a fatal error, or when the annual step left no report.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Step → its name in `pipeline/runs` and its file in the run's own directory. */
export const STEPS = /** @type {const} */ ({ financials: "refresh", interim: "interim", quarterly: "quarterly", "amendment-auto": "amendment-auto" });
const LABELS = { financials: "年次（有報）", interim: "半期", quarterly: "第1・第3四半期", "amendment-auto": "訂正の自動適用" };

/** @typedef {{ outcomes?: { id: string, result: string, detail?: string, reason?: string }[], fatal?: unknown } | null} Report */

/** @param {Record<string, Report>} now @param {Record<string, Report>} before @returns {{ stopped: string[], fresh: string[] }} */
export function newProblems(now, before) {
  // EDINET DB is asked about other companies every day, and one it disagrees with is simply not taken: only a failure counts there.
  const bad = (/** @type {string} */ step, /** @type {Report | undefined} */ r) => (r?.outcomes ?? []).filter((o) => o.result === "failed" || (o.result === "held" && step !== "quarterly"));
  const stopped = [];
  if (!now.financials) stopped.push("年次（有報）の報告が無い");
  const fresh = [];
  for (const [step, label] of Object.entries(LABELS)) {
    if (now[step]?.fatal) stopped.push(`${label}: 途中で止まった（${String(now[step]?.fatal).slice(0, 200)}）`);
    const known = new Set(bad(step, before[step]).map((o) => o.id));
    for (const o of bad(step, now[step])) if (!known.has(o.id)) fresh.push(`${label}: ${o.id} — ${o.detail || o.reason || o.result}`);
  }
  return { stopped, fresh };
}

/** @param {string} path @returns {any} */
const read = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null);

if (process.argv[1]?.endsWith("new-problems.mjs")) {
  const option = (/** @type {string} */ name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const [reports, runs, not] = [option("--reports") ?? "out", option("--runs") ?? "pipeline/runs", option("--not")];
  const steps = Object.entries(STEPS);
  const last = (/** @type {string} */ step) => readdirSync(runs).filter((f) => new RegExp(`^${step}-\\d{4}-\\d{2}-\\d{2}-\\d+\\.json$`).test(f) && !(not && f.endsWith(`-${not}.json`))).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  const { stopped, fresh } = newProblems(
    Object.fromEntries(steps.map(([step, file]) => [step, read(join(reports, `${file}-report.json`))])),
    Object.fromEntries(steps.map(([step]) => { const f = last(step); return [step, f ? read(join(runs, f)) : null]; })),
  );
  for (const line of [...stopped, ...fresh]) console.log(`- ${line}`);
  if (stopped.length + fresh.length === 0) console.log("前回の記録になかった問題はありません。");
  process.exit(stopped.length + fresh.length > 0 ? 1 : 0);
}
