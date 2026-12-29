#!/usr/bin/env node
/**
 * Beside every 訂正有価証券報告書 an entry cites, cite the filing it corrects (JCE-368).
 *
 * The corrected filing is the document of record, and its XBRL holds every figure. The PDF a reader opens often does
 * not: a partial correction prints only the pages it changes, so 「出典を見る」 led to a document without the figure.
 * The original prints it. Where a correction changed the figures, the original prints the superseded ones, so it is
 * cited only when its own pages were read and agree with the entry (pipeline/original-prints.json, written by
 * scripts/quality/original-prints.py). Nothing registered changes — a source is added after the correction, and its
 * id after the correction's id wherever that is cited. After, not before: the pipeline reads an entry's first source as the filing
 * it rests on.
 *
 *   node scripts/pipeline/cite-originals.mjs [--write] [--changed]
 *
 * --changed reads only the entries that differ from the last commit: the daily run may merge itself only when every entry
 * it touches is one its reports name (auto-merge-gate.mjs).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** @param {any} source */
const docIdOf = (source) => source.docId ?? /S1[0-9A-Z]{6}/.exec(source.url ?? "")?.[0] ?? null;

/**
 * @param {any} entry
 * @param {{ parentOf: (docId: string) => string | null, filing: (docId: string) => { title: string, submittedAt: string } | null, today: string }} known
 * @returns {{ entry: any, added: string[], unknown: string[] }}
 */
export function citeOriginals(entry, { parentOf, filing, today }) {
  const next = structuredClone(entry);
  const added = [];
  const unknown = [];
  const beside = new Map();
  for (const source of entry.sources ?? []) {
    if (!source.title.startsWith("訂正有価証券報告書")) continue;
    const parent = parentOf(docIdOf(source) ?? "");
    const cited = parent && next.sources.find((/** @type {any} */ s) => docIdOf(s) === parent);
    if (cited) {
      beside.set(source.id, cited.id);
      continue;
    }
    const original = parent && filing(parent);
    if (!original || !/^(訂正)?有価証券報告書/.test(original.title)) {
      unknown.push(source.id);
      continue;
    }
    const id = `${source.id}-original`;
    const { asOf } = source;
    next.sources.splice(next.sources.findIndex((/** @type {any} */ s) => s.id === source.id) + 1, 0, {
      id,
      title: original.title,
      publisher: source.publisher,
      url: `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${parent}.pdf`,
      publishedAt: original.submittedAt,
      docId: parent,
      ...(asOf ? { asOf } : {}),
      accessedAt: today,
    });
    beside.set(source.id, id);
    added.push(id);
  }
  /** @param {any} value */
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value.sourceIds)) {
      value.sourceIds = value.sourceIds.flatMap((/** @type {string} */ s) => (beside.has(s) && !value.sourceIds.includes(beside.get(s)) ? [s, beside.get(s)] : [s]));
    }
    for (const child of Object.values(value)) visit(child);
  };
  visit(next);
  return { entry: next, added, unknown };
}

/** @param {string} root */
export function loadKnown(root) {
  const read = (/** @type {string} */ path) => JSON.parse(readFileSync(join(root, path), "utf8"));
  const parents = new Map();
  for (const [docId, check] of Object.entries(read("pipeline/original-prints.json"))) if (/** @type {any} */ (check).prints === "original") parents.set(docId, /** @type {any} */ (check).original);
  const filings = new Map();
  for (const list of Object.values(read("pipeline/amendments-index.json").byParent)) for (const a of /** @type {any[]} */ (list)) filings.set(a.docID, { title: a.docDescription, submittedAt: a.submitDateTime.slice(0, 10) });
  if (existsSync(join(root, "src/data/disclosures.json"))) for (const list of Object.values(read("src/data/disclosures.json").companies)) for (const f of /** @type {any[]} */ (list)) filings.set(f.docId, f);
  return { parentOf: (/** @type {string} */ id) => parents.get(id) ?? null, filing: (/** @type {string} */ id) => filings.get(id) ?? null, today: new Date().toISOString().slice(0, 10) };
}

if (process.argv[1]?.endsWith("cite-originals.mjs")) {
  const known = loadKnown(process.cwd());
  const dir = join(process.cwd(), "src/data/companies");
  let changed = 0;
  let unknown = 0;
  const changedNow = process.argv.includes("--changed")
    ? new Set(execFileSync("git", ["diff", "--name-only", "HEAD", "--", "src/data/companies"], { encoding: "utf8" }).split("\n").map((f) => f.split("/").at(-1)))
    : null;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json") && (!changedNow || changedNow.has(f)))) {
    const text = readFileSync(join(dir, file), "utf8");
    const entry = JSON.parse(text);
    const result = citeOriginals(entry, known);
    unknown += result.unknown.length;
    const out = `${JSON.stringify(result.entry, null, 2)}\n`;
    if (out === text) continue;
    changed += 1;
    if (process.argv.includes("--write")) writeFileSync(join(dir, file), out);
  }
  console.log(`訂正された元の有報を並べて引用: ${changed}社（元の有報の印字を確かめていない、または訂正書類そのものが数値を載せている訂正 ${unknown}件は変更なし）${process.argv.includes("--write") ? "" : "［確認のみ］"}`);
}
