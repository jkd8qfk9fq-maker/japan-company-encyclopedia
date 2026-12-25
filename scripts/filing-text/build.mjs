#!/usr/bin/env node
/**
 * The searchable text of the newest 有価証券報告書 (JCE-372), from the filing dump (JCE-365):
 *
 *   node scripts/filing-text/build.mjs --dump <dir> --out <dir> [--previous <dir>]
 *
 *   <out>/filing-text/meta.json        companies in order, with their filing and where each section's paragraphs start
 *   <out>/filing-text/text/<id>.json   one company's paragraphs, as printed
 *   <out>/filing-text/index/<n>.bin    character pairs → paragraphs (src/lib/filing-text-format.ts)
 *   <out>/filing-text/changes/<id>.json  with --previous, the dump of the year before: what was written differently (JCE-376)
 *   <out>/filing-text/notes/<id>.json  the disclosures of notes.mjs as printed (JCE-392)
 *
 * Its own Worker serves it (wrangler.jsonc beside this file): the site's slices are near their file limit, and this
 * changes once a year per company, not with every deploy. Tables are not indexed: a cell without its row and column
 * says nothing.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadCoverageInput } from "../pipeline/coverage-audit.mjs";
import { readDump, titlePeriodEnd } from "../pipeline/filing-tables.mjs";
import { compareParagraphs } from "./changes.mjs";
import { saysNone } from "./notes.mjs";
import { BUCKETS, bucketOf, encodeBucket, encodeList, fold, pairs } from "../../src/lib/filing-text-format.ts";

export const SECTIONS = {
  business: "DescriptionOfBusinessTextBlock",
  issues: "BusinessPolicyBusinessEnvironmentIssuesToAddressEtcTextBlock",
  risks: "BusinessRisksTextBlock",
  analysis: "ManagementAnalysisOfFinancialPositionOperatingResultsAndCashFlowsTextBlock",
  research: "ResearchAndDevelopmentActivitiesTextBlock",
  contracts: "CriticalContractsTextBlock",
};

/** The prose of a section: its paragraphs, without the section's own title, repeated lines and bare numbers. @param {any[]} blocks */
export function paragraphs(blocks) {
  const seen = new Set();
  return blocks.flat().flatMap((/** @type {any} */ b) => {
    if (b.type === "table") return [];
    const text = String(b.text ?? "").replace(/&amp;/g, "&").replace(/[\s　]+/g, " ").trim();
    if (text.length < 12 || seen.has(text) || /^[０-９\d]+\s*【.*】$/.test(text)) return [];
    seen.add(text);
    return [text];
  });
}

/** @param {any[]} dump @param {(id: string) => any} entryOf */
export function buildFilingText(dump, entryOf) {
  /** @type {{ id: string; name: string; industry: string | null; docId: string; pdf: string; periodEnd: string; starts: number[] }[]} */
  const companies = [];
  /** @type {Map<string, any>} */
  const texts = new Map();
  /** @type {Map<string, any>} */
  const notes = new Map();
  /** @type {Map<string, number[]>} */
  const lists = new Map();
  let n = 0;
  for (const line of [...dump].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const entry = entryOf(line.id);
    // Only a filing the entry cites, so the page can name its source.
    const cited = entry?.sources.find((/** @type {any} */ s) => (s.docId ?? s.url ?? "").includes(line.docId));
    if (!cited) continue;
    // A correction's PDF may print only what it corrected; its original prints the report (JCE-368).
    const original = entry.sources.find((/** @type {any} */ s) => s.id === `${cited.id}-original`)?.docId;
    const starts = [];
    /** @type {Record<string, string[]>} */
    const sections = {};
    for (const [key, element] of Object.entries(SECTIONS)) {
      starts.push(n);
      sections[key] = paragraphs(line.sections[element] ?? []);
      for (const text of sections[key]) {
        for (const pair of pairs(fold(text))) {
          const list = lists.get(pair);
          if (list) list.push(n);
          else lists.set(pair, [n]);
        }
        n++;
      }
    }
    companies.push({ id: line.id, name: entry.name, industry: entry.industries.find((/** @type {any} */ i) => i.primary)?.industryId ?? null, docId: line.docId, pdf: original ?? line.docId, periodEnd: titlePeriodEnd(cited.title) ?? line.periodEnd, starts });
    texts.set(line.id, sections);
    if (Object.keys(line.notes ?? {}).length > 0) {
      notes.set(line.id, {
        pdf: original ?? line.docId,
        periodEnd: titlePeriodEnd(cited.title) ?? line.periodEnd,
        notes: Object.fromEntries(Object.entries(line.notes).map(([key, note]) => [key, saysNone(note.blocks) ? { scope: note.scope, none: true } : note])),
      });
    }
  }
  return { meta: { sections: Object.keys(SECTIONS), paragraphs: n, companies }, texts, lists, notes };
}

if (process.argv[1]?.endsWith("filing-text/build.mjs")) {
  const arg = (/** @type {string} */ name) => process.argv[process.argv.indexOf(name) + 1];
  // The companies with a public page, as the coverage counts them.
  const released = new Map(loadCoverageInput().companies.map((/** @type {any} */ c) => [c.id, c]));
  const { meta, texts, lists, notes } = buildFilingText(readDump(arg("--dump")), (id) => released.get(id));
  const out = join(arg("--out"), "filing-text");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "text"), { recursive: true });
  mkdirSync(join(out, "index"));
  writeFileSync(join(out, "meta.json"), JSON.stringify(meta));
  for (const [id, sections] of texts) writeFileSync(join(out, "text", `${id}.json`), JSON.stringify(sections));
  if (notes.size > 0) {
    mkdirSync(join(out, "notes"));
    for (const [id, note] of notes) writeFileSync(join(out, "notes", `${id}.json`), JSON.stringify(note));
    console.log(`注記・明細 ${notes.size}社`);
  }
  if (process.argv.includes("--previous")) {
    mkdirSync(join(out, "changes"));
    const byId = new Map(meta.companies.map((c) => [c.id, c]));
    let compared = 0;
    for (const line of readDump(arg("--previous"))) {
      const company = byId.get(line.id);
      if (!company || !line.docId || Object.keys(line.sections).length === 0) continue;
      // A section one of the two filings does not have is left out: everything in it would look new, or gone.
      const sections = Object.fromEntries(Object.entries(SECTIONS).flatMap(([key, element]) => {
        const before = paragraphs(line.sections[element] ?? []);
        const after = texts.get(line.id)[key];
        return before.length > 0 && after.length > 0 ? [[key, compareParagraphs(before, after)]] : [];
      }));
      writeFileSync(join(out, "changes", `${line.id}.json`), JSON.stringify({ before: { pdf: line.docId, periodEnd: line.periodEnd }, after: { pdf: company.pdf, periodEnd: company.periodEnd }, sections }));
      compared++;
    }
    console.log(`前年と比べた会社 ${compared}社`);
  }
  /** @type {[string, Uint8Array][][]} */
  const buckets = Array.from({ length: BUCKETS }, () => []);
  for (const [pair, list] of lists) buckets[bucketOf(pair)].push([pair, encodeList(list)]);
  const sizes = buckets.map((entries, i) => {
    const bytes = encodeBucket(entries);
    writeFileSync(join(out, "index", `${i}.bin`), bytes);
    return bytes.length;
  }).sort((a, b) => a - b);
  console.log(`${meta.companies.length}社・${meta.paragraphs}段落・${lists.size}組、索引 ${(sizes.reduce((a, b) => a + b, 0) / 1e6).toFixed(1)}MB（1つあたり中央値 ${(sizes[BUCKETS / 2] / 1e3).toFixed(0)}KB、最大 ${(sizes.at(-1) ?? 0) / 1e3}KB）`);
}
