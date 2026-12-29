/**
 * Apply a company's 訂正有価証券報告書 to its registered entry — one company, on request.
 *
 *   node scripts/pipeline/apply-amendment.mjs <company-id>                    dry run: show what would change, run the gates, write nothing
 *   node scripts/pipeline/apply-amendment.mjs <company-id> --apply            write the entry, a Revision and the state
 *   node scripts/pipeline/apply-amendment.mjs <company-id> --apply --flag-text   also mark a published entry needs-attention if the corrected text differs
 *   node scripts/pipeline/apply-amendment.mjs <company-id> --apply --filing-years-only   leave out the years the correction's table no longer prints
 *
 * A correction that exists is not a reason to rewrite anything. The entry changes only when
 * the filing of record prints DIFFERENT five-year figures from the original the entry was
 * built from — then the whole facts layer that cited the amended filing is re-read from the
 * filing of record as one coherent set (JCE-262, amendment-facts.mjs): financials, the
 * statement blocks, workforce, share facts, segment/regional revenue and R&D. A block that
 * cannot be re-read under its original gates is dropped whole, never kept beside figures it
 * disagrees with — that incomplete update is what held alt and 第一三共 through the Step 4
 * proof. A change of basis itself (years, labels, standard, 連結/個別) flags a published
 * entry needs-attention, because its prose may quote the old basis. The source the figures
 * cite follows the filing of record, and a Revision records the old and new values. If the figures are
 * the same it records that the check was made (in the pipeline state) and touches nothing
 * else, and no Revision is written.
 *
 * It refuses when the registered values do not agree with the ORIGINAL filing either: that
 * entry predates a better extractor, which is a different problem from an amendment and
 * must not be repaired under its name.
 *
 * `--filing-years-only` is an operator's decision about one company and never set by the unattended run: アルファクス・
 * フード・システム's correction starts consolidating, and its older years, all of the filing company alone, were left out
 * (JCE-455). The years taken out are recorded in the Revision with their values.
 *
 * Text is never rewritten. `--flag-text` only sets `needs-attention` (with the sections
 * that changed) on a published entry, because its prose may quote what the correction
 * replaced — yamaha-motor's regional revenue, restated in 2026-08 with every total unchanged.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { amendedSectionsNote, sectionNames, withNotes } from "./amendment-note.mjs";
import { amendmentIdentity, citesFiling, contentChanges, diffTextBlocks, entryMismatches, financialsDifferences, printsBalances, sameBlocks, staleNumbers } from "../research/amendments.mjs";
import { cacheDir, downloadDocument, jstToday, readCsvRows } from "../research/edinet.mjs";
import { PROSE_ELEMENTS, fiveYearFiguresDated, indicatorsTextOf, packFor } from "../research/evidence-pack.mjs";
import { loadState, saveState } from "./company-state.mjs";
import { assertMachineWrite } from "./ownership.mjs";
import { amendmentPlan, basisChanges, coherentAmendmentFacts } from "./amendment-facts.mjs";
import { deiStandardFromRows, financialRows } from "../research/financial-rows.mjs";
import { cachedLabelDocuments, priorRecordFor, segmentRevenueBlock, segmentRevenuePreviousBlock, withSegmentDetails } from "./segment-revenue.mjs";
import { comparableYears, revisionChange } from "./refresh-financials.mjs";
import { cashRows } from "./summary-cash-flows.mjs";
import { researchDevelopmentFact } from "./research-development.mjs";
import { readFilingYears } from "../research/statement-details.mjs";

const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith("--"));
const apply = args.includes("--apply");
const flagText = args.includes("--flag-text");
const keepPublic = args.includes("--keep-public");
const filingYearsOnly = args.includes("--filing-years-only");
if (!id) {
  console.error("usage: node scripts/pipeline/apply-amendment.mjs <company-id> [--apply] [--flag-text]");
  process.exit(1);
}

const root = process.cwd();
// The pipeline's one clock for dates: the date in Japan (finalize.mjs, refresh-financials.mjs).
const today = jstToday();
const entryPath = join(root, "src/data/companies", `${id}.json`);
const stagedRelative = `pipeline/staging/${id}.json`;
const stagedPath = join(root, stagedRelative);
const VITEST = "node_modules/vitest/vitest.mjs";
const run = (/** @type {string[]} */ a, env = {}) => execFileSync(process.execPath, a, { cwd: root, encoding: "utf8", env: { ...process.env, ...env } });
const fail = (/** @type {string} */ message, code = 1) => {
  console.error(message);
  process.exit(code);
};
const yen = (/** @type {any} */ v) => (typeof v === "number" ? `${(v / 1000).toLocaleString("ja-JP")}千円` : String(v));

if (!existsSync(entryPath)) fail(`${id}: 登録済みエントリーがありません。未登録の会社は、登録（finalize）の時点で有効文書から作られます`);
const entry = JSON.parse(readFileSync(entryPath, "utf8"));
const stateBefore = loadState(id);
const identity = stateBefore.identity;
if (!identity?.docID || !identity?.code) fail(`${id}: pipeline/state に identity がありません`);
const original = identity.originalDocID ?? identity.docID;
const tier = entry.status?.state ?? "published";

// The filing of record, read fresh: the pack is built from the latest complete 訂正.
const shift = (/** @type {number} */ days) => {
  const d = new Date(`${identity.submitted}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  const iso = d.toISOString().slice(0, 10);
  return iso > today ? today : iso;
};
// An entry already written from a correction names that one's date: its original was filed before it, any time since the
// year end. Looked for only around that date, the correction was taken for the original and a later one was missed (JCE-454).
await packFor(id, identity.code, original === identity.docID ? shift(-21) : identity.periodEnd, shift(21));
run(["scripts/research/draft-entry.mjs", id]);
const summary = JSON.parse(readFileSync(join(cacheDir(), "evidence", id, "summary.json"), "utf8"));
const draft = JSON.parse(readFileSync(join(cacheDir(), "evidence", id, "draft-entry.json"), "utf8"));
const amend = summary.amendments;
// Years older than the filing of record's table were read from their own filings and stay as they are (JCE-343, JCE-452).
const filingYears = draft.financials;
const oldestYear = filingYears.map((/** @type {any} */ r) => r.periodEnd).sort()[0];
const olderYears = entry.financials.filter((/** @type {any} */ r) => r.periodEnd < oldestYear);
draft.financials = [...(filingYearsOnly ? [] : olderYears), ...filingYears];

console.log(`${id}（${tier}） 原本 ${original} → 訂正 ${amend.amendmentDocIDs.join(", ") || "なし"} → 有効文書 ${amend.effectiveDocID}（${amend.status}、索引 ${amend.checkedThrough} まで）`);
if (amend.originalDocID !== original) fail(`原本を取り違えています（${original} のはずが ${amend.originalDocID}）。何もしません`, 7);
if (amend.status === "none") fail("訂正はありません。何もしません。", 0);
if (amend.status === "incomplete") fail(`最新の訂正 ${amend.blockedBy} に ${amend.missing.join("・")} が無く、採用できません。needs-attention として人が確認してください`, 2);

const effective = amend.records.find((/** @type {any} */ r) => r.docID === amend.effectiveDocID);
const figuresChanged = Boolean(effective?.comparedToBase?.changed);

// Is the registered entry consistent with the ORIGINAL? If not, it is stale, not amended.
const periodEnd = identity.periodEnd;
const originalRows = readCsvRows(/** @type {string} */ (await downloadDocument(original, 5)));
const effectiveRows = readCsvRows(/** @type {string} */ (await downloadDocument(amend.effectiveDocID, 5)));
// With the printed indicators table, so series labels are the filer's own
// wording exactly as the pack reads the filing of record — otherwise the
// taxonomy's long label form would read as a basis change the correction
// never made (クエスト, JCE-264).
const originalFigures = await fiveYearFiguresDated(originalRows, periodEnd, original, [], indicatorsTextOf(originalRows));
const staleAgainstOriginal = entryMismatches(originalFigures, entry);

const differences = financialsDifferences(entry.financials, draft.financials);
const textDiff = diffTextBlocks(originalRows, effectiveRows, PROSE_ELEMENTS);
console.log(`主要財務（原本→有効文書）: ${figuresChanged ? `変更あり（${effective.comparedToBase.differenceCount}件）` : "同一"} ／ 登録値と有効文書の差: ${differences.length}件 ／ 本文系の変更: ${textDiff.any ? textDiff.changed.join(", ") : "なし"}`);

/** Record that the amendments were checked, without touching any content. */
function recordCheck(/** @type {string} */ result) {
  const state = loadState(id);
  state.identity = { ...state.identity, originalDocID: original, amendments: amendmentIdentity(summary), amendmentCheck: { at: today, result, effectiveDocID: amend.effectiveDocID } };
  saveState(state);
}

// JCE-264: the amendment is judged document against document. The original
// filing's rows are rebuilt with the same extractor that built the draft, so
// basis and figure changes are what the correction itself did — never the
// drift between the registered entry and today's extractor (クエスト's
// omitted partial oldest column, ヤマハ発動機's J-GAAP overlap year), which
// held both companies when it was mistaken for an amendment.
const originalFinancials = financialRows(originalFigures, {
  deiStandard: deiStandardFromRows(originalRows),
  sourceId: filingYears[0]?.sourceIds?.[0] ?? "yuho",
}).financials;
const basis = basisChanges(originalFinancials, filingYears, {
  nonConsolidatedBefore: originalFigures.nonConsolidated ?? null,
  nonConsolidatedAfter: summary.figures?.nonConsolidated ?? null,
});
const plan = amendmentPlan({ figuresChanged, basis, differences });

if (staleAgainstOriginal.length > 0 && (figuresChanged || basis.length > 0)) {
  fail(`登録値が原本の有報とも一致しません（${staleAgainstOriginal.length}件。例 ${staleAgainstOriginal[0].fiscalYear} ${staleAgainstOriginal[0].field}）。古い抽出器で作られた可能性があり、訂正とは別の問題です。先に再生成してください`, 3);
}

// A figure outside the five-year series changed: the detail is read again, and the registered years stay (JCE-454).
const content = contentChanges(originalRows, effectiveRows);
const detailOnly = !plan.update && content.any && !citesFiling(entry, amend.effectiveDocID);
const inFiling = new Set(filingYears.map((/** @type {any} */ r) => r.periodEnd));
const CASH = ["operatingCashFlow", "investingCashFlow", "financingCashFlow", "cashAndEquivalentsEnd"];
const withoutCash = (/** @type {any} */ row) => Object.fromEntries(Object.entries(row).filter(([k]) => !CASH.includes(k)));
if (detailOnly) draft.financials = entry.financials.map((/** @type {any} */ r) => (inFiling.has(r.periodEnd) ? withoutCash(r) : r));
const update = plan.update || detailOnly;
// A note about a year stays with it, unless it quotes an amount the correction may have moved.
draft.financials = draft.financials.map((/** @type {any} */ r) => {
  const note = entry.financials.find((/** @type {any} */ o) => o.periodEnd === r.periodEnd)?.note;
  return note && !r.note && !note.includes("円") ? { ...r, note } : r;
});
let nextStatus = entry.status;
const flagNotes = [];
const FACTS_FIELDS = ["financials", "financialStatements", "workforce", "shareFacts", "segmentRevenue", "regionalRevenue", "regionalRevenueAbsence", "researchAndDevelopment", "interestBearingDebt"];
// An entry that already cites the effective correction was written from it (クエスト, テリロジー): nothing in it rests on
// the text before, and flagging it would take a published page down for no reason.
const writtenFromEffective = citesFiling(entry, amend.effectiveDocID);
// Unattended, a published page takes the corrected figures without the flag when its explanation quotes none of the
// numbers the correction removed (JCE-454): the figures were left wrong on the page for as long as nobody came.
const explanation = Object.fromEntries(Object.entries(entry).filter(([k]) => k !== "sources" && !FACTS_FIELDS.includes(k)));
const stale = staleNumbers(originalRows, effectiveRows, JSON.stringify(explanation));
const explanationHolds = keepPublic && tier === "published" && update && stale.length === 0;
if (flagText && textDiff.any && !writtenFromEffective && !explanationHolds) {
  flagNotes.push(amendedSectionsNote(amend.effectiveDocID, textDiff.changed));
}
if (update && basis.length > 0) {
  flagNotes.push(`訂正有価証券報告書（docID ${amend.effectiveDocID}）で財務系列の前提が変わった（${basis.join("／")}）。解説が訂正前の前提の数値に依拠している可能性があるため、原本との差分を確認すること`);
}
if (flagNotes.length > 0 && (tier === "published" || tier === "needs-attention")) {
  nextStatus = { state: "needs-attention", notes: withNotes(tier === "needs-attention" ? entry.status.notes : [], flagNotes) };
}
const statusChanged = JSON.stringify(nextStatus) !== JSON.stringify(entry.status);
// Unattended, a page readers can see is never taken down (JCE-452). One already shown with its notes gets the note on the
// changed sections, which is written for its readers (JCE-348); the one on a changed basis is for an editor, and waits.
const withItsNotes = ["released-with-notes", "released-with-printed-blanks"].some((f) => JSON.parse(readFileSync(join(root, `src/data/${f}.json`), "utf8")).companies.includes(id));
if (keepPublic && statusChanged && (tier === "published" || (withItsNotes && update && basis.length > 0))) {
  fail(`公開中のページの要確認が変わるため、人の確認を待ちます（${[...(textDiff.any ? [`本文: ${textDiff.changed.join("・")}`] : []), ...(update ? [`財務: 5年表 ${detailOnly ? 0 : differences.length}件・全体 ${content.facts}件`] : []), ...(stale.length > 0 ? [`解説に残る訂正前の数値: ${stale.join("・")}`] : [])].join("、")}）`, 6);
}
if (plan.driftOnly) {
  console.log(`登録値と現在の抽出結果の差 ${differences.length}件は、訂正による変更ではありません（原本→有効文書は同一）。財務は書き換えず、本文の確認だけを行います。`);
}

if (!update && !statusChanged) {
  console.log(figuresChanged ? "登録値は既に有効文書と一致しています。エントリーは変更しません。" : "主要財務は同一です。エントリーも Revision も変更しません。");
  if (apply) {
    recordCheck(figuresChanged ? "already-current" : "identical");
    console.log("確認結果を pipeline/state に記録しました。");
  }
  process.exit(0);
}

// -------------------------------------------------------------------- the planned change
const sourceId = filingYears[0]?.sourceIds?.[0];
if (update && !entry.sources.some((/** @type {any} */ s) => s.id === sourceId)) fail(`財務が引用する出典 ${sourceId} が sources にありません`);

// JCE-262: the facts layer re-read from the filing of record as one set. Segment and
// regional revenue are rebuilt the way refresh-financials rebuilds them; R&D is re-read
// from the effective filing's rows; statement blocks go through statement-details'
// own gates against the NEW financials. Anything that cannot be rebuilt is dropped
// by coherentAmendmentFacts, with the reason printed and recorded in the Revision.
let factsPlan = null;
if (update) {
  const newest = [...draft.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  let segment = segmentRevenueBlock(draft.segmentFacts, entry.businesses ?? [], newest, sourceId);
  if (segment) {
    const prior = priorRecordFor(draft.financials, newest.periodEnd);
    const previous = prior && segmentRevenuePreviousBlock(draft.segmentPriorFacts, entry.businesses ?? [], prior);
    if (previous) segment.previous = previous;
    segment = withSegmentDetails(effectiveRows, cachedLabelDocuments(amend.effectiveDocID), entry.businesses ?? [], segment);
  }
  const rdFact = researchDevelopmentFact(effectiveRows, newest.revenue);
  const researchAndDevelopment =
    "amount" in rdFact
      ? { fiscalYear: newest.fiscalYear, periodEnd: newest.periodEnd, label: rdFact.label, amount: rdFact.amount, sourceIds: [sourceId], locator: rdFact.locator }
      : null;
  const recordsByEnd = new Map(filingYears.map((r) => [r.periodEnd, r]));
  const { built, reasons } = readFilingYears(
    effectiveRows,
    { docID: amend.effectiveDocID, periodEnd },
    recordsByEnd,
    new Set(filingYears.map((/** @type {any} */ r) => r.periodEnd)),
  );
  for (const block of built.values()) block.sourceIds = [sourceId];
  const DEBT = /ScheduleOf(Borrowings|\w*Bonds)/;
  const debt = [entry.interestBearingDebt?.borrowings, entry.interestBearingDebt?.bonds].filter(Boolean);
  factsPlan = coherentAmendmentFacts({
    entry,
    draft,
    sourceId,
    segmentRevenue: segment,
    regionalRevenue: draft.regionalRevenue ?? null,
    regionalRevenueAbsence: draft.regionalRevenueAbsence ?? null,
    researchAndDevelopment,
    statementBlocks: built,
    statementReasons: reasons,
    debtUnchanged: sameBlocks(originalRows, effectiveRows, DEBT) || printsBalances(effectiveRows, debt, DEBT),
    replacedDocId: identity.docID,
  });
  // A correction can itself be wrong: クリアル's prints the average salary in 千円 under 円.
  const pay = [entry.workforce?.averageAnnualSalary, factsPlan.fields.workforce?.averageAnnualSalary];
  if (pay[0] && pay[1] && (pay[1] / pay[0] > 2 || pay[1] / pay[0] < 0.5)) fail(`平均年間給与が ${pay[0]} → ${pay[1]} と桁違いに変わるため、人の確認を待ちます`, 8);
  if (detailOnly && factsPlan.dropped.some((d) => !d.startsWith("financialStatements: "))) fail(`訂正版から読み直せない項目があるため、人の確認を待ちます（${factsPlan.dropped.join("・")}）`, 8);
}
const next = {
  ...entry,
  ...(update
    ? {
        ...Object.fromEntries(FACTS_FIELDS.map((f) => [f, undefined])),
        ...factsPlan.fields,
        sources: entry.sources.map((/** @type {any} */ s) =>
          s.id === sourceId
            ? { ...s, title: draft._有報.replace(/\s*\(docID [^)]+\)/, ""), url: `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${draft._docID}.pdf`, ...(draft._提出日 ? { publishedAt: draft._提出日 } : {}), accessedAt: today, docId: draft._docID, asOf: periodEnd }
            : s,
        ),
      }
    : {}),
  status: nextStatus,
  updatedAt: today,
};
// A filing that only the years taken out rested on is no longer a source of this page.
if (update && filingYearsOnly) {
  const { sources, ...rest } = next;
  const text = JSON.stringify(rest);
  const left = new Set(olderYears.flatMap((/** @type {any} */ r) => r.sourceIds));
  next.sources = sources.filter((/** @type {any} */ s) => !left.has(s.id) || text.includes(`"${s.id}"`));
}
// The cash rows of the five-year table are facts of the same filing (JCE-406).
if (update) {
  const cash = cashRows(next, { docId: amend.effectiveDocID, periodEnd, facts: effectiveRows.map((/** @type {any} */ r) => [String(r["要素ID"] ?? "").replace(/^.*:/, ""), r["コンテキストID"], String(r["値"] ?? "").trim()]) });
  if ("rows" in cash) next.financials = next.financials.map((/** @type {any} */ r) => ({ ...r, ...cash.rows.find((c) => c.periodEnd === r.periodEnd)?.values }));
  else console.log(`キャッシュ・フローの行は読み直せない: ${cash.reason}`);
  // A year the reading leaves out (日本基礎技術: the table rounds down what the statement prints in full) keeps its
  // registered rows when the correction prints the same ones.
  const printed = (/** @type {any[]} */ rows) => JSON.stringify(rows.filter((r) => /(Activities|CashAndCashEquivalents)\w*SummaryOfBusinessResults$/.test(r["要素ID"] ?? "")).map((r) => [r["要素ID"], r["コンテキストID"], r["値"]]));
  if (printed(originalRows) === printed(effectiveRows)) {
    next.financials = next.financials.map((/** @type {any} */ r) => {
      const old = entry.financials.find((/** @type {any} */ o) => o.periodEnd === r.periodEnd) ?? {};
      return { ...r, ...Object.fromEntries(CASH.filter((k) => old[k] !== undefined && r[k] === undefined).map((k) => [k, old[k]])) };
    });
  }
}
// A correction changes figures and the entry's state, never the explanation (docs/continuous-pipeline-design.md §4.1).
assertMachineWrite(entry, next, "apply-amendment");

if (update) {
  console.log("\n財務の変更（登録値 → 有効文書）:");
  if (!detailOnly) for (const d of differences) console.log(`  ${d.fiscalYear} ${d.field}: ${yen(d.registered)} → ${yen(d.effective)}`);
  console.log(`出典 ${sourceId}: docID ${original} → ${draft._docID}（${draft._有報.replace(/\s*\(docID [^)]+\)/, "")}）`);
  if (basis.length > 0) console.log(`前提の変更: ${basis.join(" ／ ")}`);
  if (factsPlan.replaced.length > 0) console.log(`有効文書から読み直す項目: ${factsPlan.replaced.join("・")}`);
  if (factsPlan.dropped.length > 0) console.log(`読み直せず外す項目: ${factsPlan.dropped.join("・")}`);
}
if (statusChanged) console.log(`\nstatus: ${JSON.stringify(entry.status)} → ${JSON.stringify(nextStatus)}`);

// ------------------------------------------------------------------------------- gates
mkdirSync(join(root, "pipeline/staging"), { recursive: true });
writeFileSync(stagedPath, `${JSON.stringify(next, null, 2)}\n`);
try {
  // verify-financials checks the financials, and a status-only change leaves them
  // exactly as registered — so it is not a gate for that change. (It would also
  // fail it for a reason unrelated to the correction: an entry whose employee
  // counts come from the plain `NumberOfEmployees` element, e.g. yamaha-motor,
  // has no matching series in the pack at all.)
  if (update) {
    // The filing speaks for its own table's years only; the older ones are the registered rows, untouched.
    writeFileSync(stagedPath, `${JSON.stringify({ ...next, financials: comparableYears(next.financials, filingYears) }, null, 2)}\n`);
    const verify = run(["scripts/research/verify-financials.mjs", id, "--entry", stagedRelative]);
    console.log(`\nverify-financials: OK — ${verify.split("\n")[0]}`);
    writeFileSync(stagedPath, `${JSON.stringify(next, null, 2)}\n`);
  } else {
    console.log("\nverify-financials: 対象外（財務は変更しない）");
  }
  run([VITEST, "run", "tests/validate-file.test.ts"], { CONTENT_FILE: stagedRelative });
  console.log("schema / integrity（validate-file）: OK");
} catch (error) {
  rmSync(stagedPath, { force: true });
  fail(`検査に通らないため変更しません:\n${String(/** @type {any} */ (error).stdout ?? error).slice(-1500)}`, 4);
}
rmSync(stagedPath, { force: true });

if (!apply) {
  console.log("\nドライランです。何も書いていません。反映するには --apply を付けてください。");
  process.exit(0);
}

// ------------------------------------------------------------------------------ write
const revisionBase = `${today}-company-${id}-amendment-${update ? "applied" : "flagged"}`;
let revisionId = revisionBase;
for (let n = 2; existsSync(join(root, "src/data/revisions", `${revisionId}.json`)); n++) revisionId = `${revisionBase}-${n}`;
const revisionPath = join(root, "src/data/revisions", `${revisionId}.json`);
const entryBefore = readFileSync(entryPath, "utf8");
const changedFields = (detailOnly ? [] : differences).map((d) => `${d.fiscalYear}${d.field}`);
const revision = {
  id: revisionId,
  targetType: "company",
  targetId: id,
  changedAt: today,
  reason: update
    ? detailOnly
      ? "有価証券報告書に訂正有価証券報告書が提出され、5年間の主要財務以外の記載が変わったため、明細を有効な文書（最新の訂正）から取り直し、出典を訂正有報に合わせた"
      : "有価証券報告書に訂正有価証券報告書が提出され、主要財務の数値が変わったため、財務データを有効な文書（最新の訂正）から取り直し、出典を訂正有報に合わせた"
    : "訂正有価証券報告書で本文系の記載が変更されており、公開済みの解説が訂正前の記述に依拠している可能性があるため要確認にした",
  summary: update
    ? `${draft._有報.replace(/\s*\(docID [^)]+\)/, "")}（docID ${draft._docID}、提出 ${draft._提出日}）に基づき、${changedFields.length}項目を更新（原本 docID ${original}）${filingYearsOnly && olderYears.length > 0 ? `。訂正版の表にない年度を外した: ${olderYears.map((/** @type {any} */ r) => r.fiscalYear).join("・")}` : ""}${basis.length > 0 ? `。前提の変更: ${basis.join("／")}` : ""}${factsPlan.replaced.length > 0 ? `。有効文書から読み直した項目: ${factsPlan.replaced.join("・")}` : ""}${factsPlan.dropped.length > 0 ? `。読み直せず外した項目: ${factsPlan.dropped.join("・")}` : ""}`
    : `訂正（docID ${amend.effectiveDocID}）で${sectionNames(textDiff.changed)}の記載が変更。解説は自動では書き換えていない`,
  ...(update && !detailOnly ? { before: [...differences.map((d) => ({ fiscalYear: d.fiscalYear, field: d.field, value: d.registered })), ...(filingYearsOnly ? revisionChange(olderYears, []).before : [])], after: differences.map((d) => ({ fiscalYear: d.fiscalYear, field: d.field, value: d.effective })) } : {}),
};
try {
  writeFileSync(entryPath, `${JSON.stringify(next, null, 2)}\n`);
  writeFileSync(revisionPath, `${JSON.stringify(revision, null, 2)}\n`);
  const state = loadState(id);
  state.identity = {
    ...state.identity,
    originalDocID: original,
    ...(update ? { docID: draft._docID } : {}),
    amendments: amendmentIdentity(summary),
    amendmentCheck: { at: today, result: update ? "applied" : "flagged", effectiveDocID: amend.effectiveDocID },
  };
  saveState(state);
  run([VITEST, "run", "tests/data-integrity.test.ts"]);
} catch (error) {
  writeFileSync(entryPath, entryBefore);
  rmSync(revisionPath, { force: true });
  saveState(stateBefore);
  fail(`統合テストに通らなかったため元に戻しました:\n${String(/** @type {any} */ (error).stdout ?? error).slice(-1500)}`, 5);
}
console.log(`\n反映しました: src/data/companies/${id}.json / 改訂記録 ${revisionId}.json`);
console.log("コミットは人が行うこと（このスクリプトは git を触りません）");
