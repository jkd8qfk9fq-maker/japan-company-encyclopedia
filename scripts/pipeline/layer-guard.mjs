/**
 * Refuses a rebuilt data layer that lost companies (JCE-448). A layer is rebuilt whole from what was downloaded, so a
 * download that half failed would otherwise replace a full layer with half of one, with no person looking.
 *
 *   node scripts/pipeline/layer-guard.mjs        compares src/data in the working tree with HEAD; exit 1 on a loss
 *
 * Shards (`shareholders-0.json` …) are counted together: companies move between them.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

/** A layer may lose this share of its companies in one update: delistings and changed filings, not a broken read. */
export const MAX_LOSS = 0.03;

export const family = (/** @type {string} */ file) => file.replace(/-\d+\.json$/, "").replace(/\.json$/, "");

/** Companies per layer. @param {[file: string, text: string][]} files @returns {Map<string, number>} */
export function countCompanies(files) {
  const counts = new Map();
  for (const [file, text] of files) {
    const { companies } = JSON.parse(text);
    if (!companies || typeof companies !== "object") continue;
    counts.set(family(file), (counts.get(family(file)) ?? 0) + (Array.isArray(companies) ? companies.length : Object.keys(companies).length));
  }
  return counts;
}

/** @param {Map<string, number>} before @param {Map<string, number>} after @returns {string[]} */
export const losses = (before, after) => [...before].filter(([name, n]) => (after.get(name) ?? 0) < n * (1 - MAX_LOSS)).map(([name, n]) => `${name}: ${n}社 → ${after.get(name) ?? 0}社`);

if (process.argv[1]?.endsWith("layer-guard.mjs")) {
  const git = (/** @type {string[]} */ ...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024 });
  const changed = new Set(git("status", "--porcelain", "--", "src/data").split("\n").map((l) => l.slice(3)).filter((p) => /^src\/data\/[^/]+\.json$/.test(p)).map((p) => family(p.slice("src/data/".length))));
  const mine = (/** @type {string} */ f) => f.endsWith(".json") && changed.has(family(f));
  const before = countCompanies(git("ls-tree", "--name-only", "HEAD", "src/data/").split("\n").map((p) => p.slice("src/data/".length)).filter(mine).map((f) => [f, git("show", `HEAD:src/data/${f}`)]));
  const after = countCompanies(readdirSync("src/data").filter(mine).map((f) => [f, readFileSync(`src/data/${f}`, "utf8")]));
  const lost = losses(before, after);
  for (const [name, n] of after) console.log(`${name}: ${before.get(name) ?? 0}社 → ${n}社`);
  if (lost.length > 0) {
    console.error(`::error::会社が大きく減ったため反映しません: ${lost.join("、")}`);
    process.exit(1);
  }
}
