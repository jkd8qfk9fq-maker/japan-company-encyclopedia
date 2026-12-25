#!/usr/bin/env node
/**
 * What the site's newest 有価証券報告書 print outside the tagged figures (JCE-365): one pass over the filing each entry
 * already cites, writing the sections and rows later steps read. Read-only — it changes nothing in src/ and registers
 * nothing. The reason it is one pass: a rule for reading 主要な顧客, 受注残 or 株価の推移 is found by trying it on every
 * filing, and trying it must not mean asking EDINET for every filing again.
 *
 *   node scripts/pipeline/filing-dump.mjs --out out [--limit N] [--previous]
 *
 * --previous (JCE-375) reads the 有価証券報告書 of the year before instead, so a step can say what changed. It is looked up
 * in EDINET's day indexes by EDINETコード and period; nothing is registered from it as a new filing.
 *
 * Out: `dump-<n>.jsonl.gz`, one line per company — { id, docId, periodEnd, sections: { <element>: blocks }, facts: [...],
 * shareholders }. `shareholders` is the same proposal extract-shareholders.mjs makes (JCE-326; no addresses).
 * `sections` keep the filing's own paragraphs and table cells (type=1); `facts` are tagged rows (type=5) as filed.
 * The type=1 zips are not kept: together they are several GB, and everything asked of them is in the dump.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { cacheDir, documentsOn, downloadDocument, eachDate, jstToday, readCsvRows } from "../research/edinet.mjs";
import { extractShareholders } from "./shareholders/extract-shareholders.mjs";
import { titlePeriodEnd } from "./filing-tables.mjs";
import { htmlToBlocks } from "./filing-texts/extract-filing-texts.mjs";

/** The sections read, by the local name of their text block. */
export const SECTIONS = [
  "BusinessResultsOfReportingCompanyTextBlock",
  "DescriptionOfBusinessTextBlock",
  "BusinessPolicyBusinessEnvironmentIssuesToAddressEtcTextBlock",
  "BusinessRisksTextBlock",
  "ManagementAnalysisOfFinancialPositionOperatingResultsAndCashFlowsTextBlock",
  "CriticalContractsForOperationTextBlock",
  "ResearchAndDevelopmentActivitiesTextBlock",
  "OverviewOfCapitalExpendituresEtcTextBlock",
  "DividendPolicyTextBlock",
  "InformationForEachOfMainCustomersTextBlock",
  "InformationAboutMajorCustomersIFRSTextBlock",
  // 借入金等明細表 (JCE-388): of the group, or of the 提出会社 where it files no 連結財務諸表. IFRS filers print a note instead.
  "AnnexedConsolidatedDetailedScheduleOfBorrowingsTextBlock",
  "AnnexedDetailedScheduleOfBorrowingsFinancialStatementsTextBlock",
];

/** Tagged rows taken as they are: the policy shareholdings and the filing's own per-share and return figures. */
const FACT = /SpecifiedInvestment|TotalShareholderReturn|TotalReturnOnSharePriceIndex|(PayoutRatio|EarningsLossPerShare|NetAssetsPerShare|EquityToAssetRatio|RateOfReturnOnEquity|DividendPaidPerShare)\w*SummaryOfBusinessResults$/;

const attribute = (tag, name) => new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1] ?? null;

/** Every ix:nonNumeric / ix:continuation of a document with its inner HTML, nested ones included. */
export function textBlocks(html) {
  const open = [];
  const blocks = [];
  for (const m of html.matchAll(/<(\/?)ix:(nonNumeric|continuation)\b([^>]*)>/gi)) {
    if (m[1]) {
      const started = open.pop();
      if (started) blocks.push({ ...started, html: html.slice(started.from, m.index) });
    } else if (!m[3].endsWith("/")) {
      open.push({ name: attribute(m[0], "name"), id: attribute(m[0], "id"), next: attribute(m[0], "continuedAt"), from: m.index + m[0].length });
    }
  }
  return blocks;
}

/** One section's full HTML: the block, then the continuations it names in turn (the Inline XBRL rule, not a guess). */
export function sectionHtml(blocks, element) {
  const first = blocks.filter((b) => b.name?.split(":").pop() === element);
  if (first.length === 0) return null;
  const byId = new Map(blocks.filter((b) => !b.name && b.id).map((b) => [b.id, b]));
  // 主要な顧客 is printed for this year and the last, as two blocks: both are kept, in the filing's order.
  return first.map((block) => {
    let html = block.html;
    const seen = new Set();
    for (let next = block.next; next && byId.has(next) && !seen.has(next); next = byId.get(next).next) {
      seen.add(next);
      html += byId.get(next).html;
    }
    return html;
  });
}

function readZip(zip) {
  const names = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8", maxBuffer: 64 << 20 }).split("\n");
  return names
    .filter((n) => /^XBRL\/PublicDoc\/.*honbun.*ixbrl\.htm$/.test(n))
    .sort()
    .map((n) => execFileSync("unzip", ["-p", zip, n], { maxBuffer: 256 << 20 }).toString("utf8"));
}

export function sectionsOf(htmls) {
  const blocks = htmls.flatMap(textBlocks);
  /** @type {Record<string, unknown[]>} */
  const sections = {};
  for (const element of SECTIONS) {
    const found = sectionHtml(blocks, element);
    if (found) sections[element] = found.map((h) => htmlToBlocks(h).blocks);
  }
  // The five-year 最高・最低株価 is a table of the 提出会社 summary, inside whichever block holds that table.
  const table = /<table\b(?:(?!<\/table>)[\s\S])*?最高株価[\s\S]*?<\/table>/i;
  const price = htmls.map((h) => table.exec(h.slice(Math.max(0, h.lastIndexOf("<table", h.indexOf("最高株価")))))?.[0]).find((t) => t);
  if (price) sections.sharePriceTable = [htmlToBlocks(price.replace(/<\/?ix:[^>]*>/gi, "")).blocks];
  return sections;
}

/**
 * The 有価証券報告書 whose period ended about a year before `periodEnd` — the original, not a correction (docTypeCode 120).
 * A changed fiscal year leaves no filing in the window, and then there is nothing to compare with.
 */
export function previousFiling(filings, periodEnd) {
  const days = (iso) => Date.parse(iso) / 86_400_000;
  return filings.filter((f) => { const gap = days(periodEnd) - days(f.periodEnd); return gap >= 355 && gap <= 376; }).sort((a, b) => a.docID.localeCompare(b.docID))[0] ?? null;
}

/** Every 有価証券報告書 of a listed filer in the last three years, by EDINETコード. */
async function annualReports() {
  const [y, rest] = [Number(jstToday().slice(0, 4)), jstToday().slice(4)];
  /** @type {Map<string, any[]>} */
  const byFiler = new Map();
  for (const date of eachDate(`${y - 3}${rest === "-02-29" ? "-02-28" : rest}`, jstToday())) {
    for (const row of (await documentsOn(date)).results ?? []) {
      if (row.docTypeCode === "120" && row.secCode && row.periodEnd) byFiler.set(row.edinetCode, [...(byFiler.get(row.edinetCode) ?? []), { docID: row.docID, periodEnd: row.periodEnd }]);
    }
  }
  return byFiler;
}

async function one(entry, filings) {
  const latest = entry.financials.reduce((a, b) => (b.periodEnd > a.periodEnd ? b : a));
  const source = entry.sources.find((s) => latest.sourceIds.includes(s.id));
  const previous = filings && previousFiling(filings.get(entry.edinetCode) ?? [], latest.periodEnd);
  const docId = filings ? previous?.docID : (source?.docId ?? /S[0-9A-Z]{7}/.exec(source?.url ?? "")?.[0]);
  /** @type {any} */
  const line = { id: entry.id, docId: docId ?? null, periodEnd: previous?.periodEnd ?? titlePeriodEnd(source?.title) ?? latest.periodEnd, sections: {}, facts: [], shareholders: null, problems: [] };
  if (!docId) return { ...line, problems: [filings ? "前年の有報が見つからない" : "書類IDがない"] };
  try {
    const zip = await downloadDocument(docId, 1);
    if (zip) line.sections = sectionsOf(readZip(zip));
  } catch (error) {
    line.problems.push(`type=1: ${error.message}`);
  }
  try {
    const zip = await downloadDocument(docId, 5);
    if (zip) {
      for (const row of readCsvRows(zip)) {
        const element = String(row["要素ID"] ?? "").split(":").pop();
        if (FACT.test(element) && !element.endsWith("TextBlock")) line.facts.push([element, row["コンテキストID"], row["値"]]);
      }
      rmSync(`${zip}-extracted`, { recursive: true, force: true });
    }
  } catch (error) {
    line.problems.push(`type=5: ${error.message}`);
  }
  const documents = join(cacheDir(), "documents");
  const holders = extractShareholders({ companyId: entry.id, docId, cache: documents });
  line.shareholders = holders.file;
  if (!holders.file) line.problems.push(`shareholders: ${holders.error}`);
  rmSync(join(documents, `${docId}-1.zip`), { force: true });
  return line;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const out = option("--out");
  if (!out) throw new Error("--out が必要です");
  mkdirSync(out, { recursive: true });
  const dir = join(process.cwd(), "src/data/companies");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).slice(0, Number(option("--limit") ?? Infinity));
  const filings = args.includes("--previous") ? await annualReports() : null;
  const SIZE = 400;
  const counts = { companies: files.length, problems: 0 };
  for (let n = 0; n * SIZE < files.length; n++) {
    const part = files.slice(n * SIZE, (n + 1) * SIZE);
    const lines = [];
    // Four at once share the client's one throttle, so EDINET is asked no faster than by a single run.
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let file = part.shift(); file; file = part.shift()) lines.push(await one(JSON.parse(readFileSync(join(dir, file), "utf8")), filings));
    }));
    for (const l of lines) {
      if (l.problems.length > 0) counts.problems++;
      if (l.shareholders?.majorShareholders) counts.majorShareholders = (counts.majorShareholders ?? 0) + 1;
      for (const k of Object.keys(l.sections)) counts[k] = (counts[k] ?? 0) + 1;
    }
    writeFileSync(join(out, `dump-${n}.jsonl.gz`), gzipSync(lines.sort((a, b) => a.id.localeCompare(b.id)).map((l) => JSON.stringify(l)).join("\n")));
    console.log(`${Math.min((n + 1) * SIZE, files.length)} / ${files.length}`);
  }
  writeFileSync(join(out, "summary.md"), `## ${filings ? "前年の" : ""}有報の本文と表の読み出し（JCE-365、登録はしない）\n\n${Object.entries(counts).map(([k, v]) => `- ${k}: ${v}`).join("\n")}\n`);
}

if (process.argv[1]?.endsWith("filing-dump.mjs")) main().catch((error) => { console.error(error); process.exit(1); });
