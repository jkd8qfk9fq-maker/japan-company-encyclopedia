// 職場の実態 (JCE-425): しょくばらぼの登録を src/data/workplace-facts.json にする。
//
//   node scripts/pipeline/import-workplace-facts.mjs <extract.jsonl> [<more.jsonl>] --as-of 2026-12-26 [--edinet-list <EdinetcodeDlInfo.csv>] [--write]
//
// The JSONL is the operator's extract of the publisher's CSV, one company a line, matched by 法人番号. The number is
// checked again here against the entry; an entry without one (a company no longer listed) is checked against the FSA's
// EDINET code list instead: same EDINET code, same number, same name. Values stay the strings the publisher prints; a value this script cannot
// stand behind is left out and counted, never repaired.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const NUMBER = { "%": /^\d{1,3}(\.\d+)?%$/, 時間: /^\d{1,3}(\.\d+)?時間$/, 年: /^\d{1,2}(\.\d+)?年$/, 日: /^\d{1,2}(\.\d+)?日$/, 歳: /^\d{2}(\.\d+)?歳$/ };
/** The extract's key → ours, and the unit its value must carry. */
const FIGURES = {
  overtimeHoursMonthly: ["overtime", "時間"],
  paidLeaveRate: ["paidLeave", "%"],
  paidLeaveDays: ["paidLeaveDays", "日"],
  childcareLeaveRateMale: ["childcareMale", "%"],
  childcareLeaveRateFemale: ["childcareFemale", "%"],
  femaleManagerRatio: ["femaleManagers", "%"],
  femaleExecutiveRatio: ["femaleOfficers", "%"],
  wageGap: ["wageGap", "%"],
  avgTenureMale: ["tenureMale", "年"],
  avgTenureFemale: ["tenureFemale", "年"],
  avgTenure: ["tenure", "年"],
  avgAge: ["age", "歳"],
};
const CERTIFICATES = { platinumKurumin: "platinum-kurumin", kurumin: "kurumin", youthYell: "youth-yell" };

/**
 * One line of the extract as the site keeps it, with the items left out and why.
 * Not read at all: femaleRatio (513 of the 1,287 companies whose own head counts are in the file differ by more than
 * three points, so the column holds one employment type for some and all staff for others), midCareerRatio and
 * newGradLeavers (three years, in an order the extract does not name) and the 36協定 items (a legal ceiling, not
 * the hours worked).
 * @param {any} line
 * @returns {{ facts: Record<string, any>, left: string[][] }}
 */
export function readWorkplace(line) {
  /** @type {Record<string, any>} */
  const facts = { updated: line.sourceUpdatedAt.slice(0, 10) };
  /** @type {string[][]} */
  const left = [];
  for (const [key, [name, unit]] of Object.entries(FIGURES)) {
    const value = line.workplace[key];
    if (value === undefined) continue;
    if (!NUMBER[unit].test(value)) left.push([name, value, "形が違う"]);
    // A whole company that works no overtime at all is far likelier to be one group of staff, or a blank typed as 0.
    else if (name === "overtime" && Number.parseFloat(value) === 0) left.push([name, value, "0時間"]);
    else facts[name] = value.slice(0, -unit.length);
  }
  if (line.workplace.telework) facts.telework = line.workplace.telework.startsWith("1");
  if (line.workplace.sideJob) facts.sideJob = line.workplace.sideJob.startsWith("1");
  const staff = /^(\d+)人$/.exec(line.workplace.companyScale ?? "");
  if (staff && Number(staff[1]) > 0) facts.staff = Number(staff[1]);
  const certificates = Object.entries(CERTIFICATES).filter(([key]) => line.workplace[key]?.startsWith("1")).map(([, name]) => name);
  const stage = line.workplace.eruboshi?.startsWith("1") ? line.workplace.eruboshiStage : undefined;
  if (stage && /^[123]$/.test(stage)) certificates.push(`eruboshi-${stage}`);
  if (certificates.length > 0) facts.certificates = certificates;
  return { facts, left };
}

const plain = (name) => name.normalize("NFKC").replace(/\s/g, "").toLowerCase();

/** Whether the FSA's list (EDINET code → name and 法人番号) says the line is this entry's company. */
export function sameCompany(line, entry, list) {
  if (entry.corporateNumber) return entry.corporateNumber === line.corporateNumber;
  if (entry.edinetCode && entry.edinetCode !== line.edinetCode) return false;
  const filer = list?.get(line.edinetCode);
  return filer !== undefined && filer.corporateNumber === line.corporateNumber && plain(filer.name) === plain(entry.officialName);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const files = args.filter((a) => a.endsWith(".jsonl"));
  const asOf = option("--as-of");
  const listFile = option("--edinet-list");
  // Columns: 0 EDINETコード, 6 提出者名, 12 提出者法人番号. Two heading lines; every cell is quoted.
  const list = listFile && new Map(new TextDecoder("shift_jis").decode(readFileSync(listFile)).split(/\r?\n/).slice(2).filter(Boolean).map((l) => {
    const cells = l.replace(/^"|"$/g, "").split('","');
    return [cells[0], { name: cells[6], corporateNumber: cells[12] }];
  }));
  if (files.length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(asOf ?? "")) throw new Error("usage: import-workplace-facts.mjs <jsonl> --as-of YYYY-MM-DD [--write]");
  const companies = {};
  const seen = new Set();
  const left = [];
  for (const text of files.flatMap((f) => readFileSync(f, "utf8").split("\n").filter(Boolean))) {
    const line = JSON.parse(text);
    const entry = JSON.parse(readFileSync(`src/data/companies/${line.companyId}.json`, "utf8"));
    if (!sameCompany(line, entry, list)) throw new Error(`${line.companyId}: 法人番号が違う`);
    if (seen.has(line.companyId)) throw new Error(`${line.companyId}: 2行ある`);
    seen.add(line.companyId);
    const read = readWorkplace(line);
    left.push(...read.left.map((l) => [line.companyId, ...l]));
    // Only a date and a head count say nothing about the workplace.
    if (Object.keys(read.facts).some((k) => k !== "updated" && k !== "staff")) companies[line.companyId] = read.facts;
  }
  const ids = Object.keys(companies).sort();
  const total = {};
  for (const id of ids) for (const k of Object.keys(companies[id])) total[k] = (total[k] ?? 0) + 1;
  console.log(ids.length, "companies", total);
  console.log("left out", left.map((l) => l.join(" ")));
  if (process.argv.includes("--write")) {
    writeFileSync("src/data/workplace-facts.json", `{\n"asOf": "${asOf}",\n"companies": {\n${ids.map((id) => `"${id}": ${JSON.stringify(companies[id])}`).join(",\n")}\n}\n}\n`);
  }
}
