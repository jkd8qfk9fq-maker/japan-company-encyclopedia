/**
 * The 会社名 of a filing's cover, split into the name and what the cover prints after it (JCE-350). EDINET keeps both in
 * one cell — 「Umios株式会社（旧会社名　マルハニチロ株式会社）」, 「INCLUSIVE Holdings株式会社2025年10月1日付で…」 — and the entry
 * used to show the whole cell as the company's name. The 英訳名 cell carries its own (「旧英訳名 …」). Nothing is reworded: name + note is the cell as filed.
 *
 *   node scripts/pipeline/official-name.mjs [--write]   # split the names already registered (a Revision each)
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assertMachineWrite } from "./ownership.mjs";

/** What a cover note begins with. A bracket that begins otherwise may be part of the name, and is left in it. */
const NOTE = /\s*(?:[（(](?:旧|商号|定款上|登記|注[）)]|\d{4}年)|\d{4}年\d{1,2}月\d{1,2}日(?:付|より|から))/;

/** @param {string} cell @returns {{ name: string, note?: string }} */
export function splitCoverName(cell) {
  const at = cell.search(NOTE);
  if (at <= 0) return { name: cell };
  return { name: cell.slice(0, at).trim(), note: cell.slice(at).trim() };
}

/** The entry's two cover names as fields, each note only where the cover prints one. */
export function coverNameFields(/** @type {string} */ officialName, /** @type {string | null | undefined} */ nameEn) {
  const ja = splitCoverName(officialName);
  const en = nameEn ? splitCoverName(nameEn) : null;
  return {
    officialName: ja.name, ...(ja.note ? { officialNameNote: ja.note } : {}),
    ...(en ? { nameEn: en.name, ...(en.note ? { nameEnNote: en.note } : {}) } : {}),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const write = process.argv.includes("--write");
  const dir = join(process.cwd(), "src/data/companies");
  const day = new Date().toISOString().slice(0, 10);
  let count = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const text = readFileSync(join(dir, file), "utf8");
    const entry = JSON.parse(text);
    const split = coverNameFields(entry.officialName, entry.nameEn);
    if (split.officialName === entry.officialName && split.nameEn === entry.nameEn) continue;
    count++;
    console.log(`${entry.id}: ${split.officialName} ／ ${split.officialNameNote ?? "—"} ｜ ${split.nameEn} ／ ${split.nameEnNote ?? "—"}`);
    if (!write) continue;
    // Rebuilt key by key so the note stands beside the name in the file.
    const next = Object.fromEntries(Object.entries(entry).flatMap(([k, v]) => (k === "officialName" ? Object.entries(split) : k === "nameEn" ? [] : k === "updatedAt" ? [[k, day]] : [[k, v]])));
    assertMachineWrite(entry, next, "official-name");
    writeFileSync(join(dir, file), `${JSON.stringify(next, null, 2)}\n`);
    const id = `${day}-company-${entry.id}-official-name-note`;
    writeFileSync(join(process.cwd(), "src/data/revisions", `${id}.json`), `${JSON.stringify({
      id, targetType: "company", targetId: entry.id, changedAt: day,
      reason: "有価証券報告書の表紙で会社名に添えられた注記（旧会社名など）が、正式名称の一部として表示されていた。会社名と注記を別の項目に分けた。文言は変えていない（JCE-350）。",
      summary: `会社名（${split.officialName}）から、表紙の注記を分けた`,
      before: { officialName: entry.officialName, ...(entry.nameEn ? { nameEn: entry.nameEn } : {}) }, after: split,
    }, null, 2)}\n`);
  }
  console.log(`${count} 社${write ? "を直した" : "（--write で書き込み）"}`);
}
