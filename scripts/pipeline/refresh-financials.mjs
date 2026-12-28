/**
 * Keep the financial figures of registered companies current: when a company files a NEWER 有価証券報告書,
 * add its new fiscal year to `financials` — and nothing else.
 *
 *   node scripts/pipeline/refresh-financials.mjs <company-id> [more-ids …] [--apply]
 *   node scripts/pipeline/refresh-financials.mjs --all [--tier promoted|all] [--limit N] [--apply] [--retry]
 *   node scripts/pipeline/refresh-financials.mjs --rehearse <company-id>
 *   … [--report <file.json>] [--summary <file.md>]
 *
 * Which companies have something new is decided from the ENTRY alone: the newest filing EDINET lists for the
 * company has a fiscal year end later than the newest year in `financials`. Nothing in pipeline/state is
 * needed, so a clean checkout (GitHub Actions) and the operator's machine reach the same answer.
 *
 * Without --apply it is a dry run: the evidence pack (cache only) is built, the change is planned and gated,
 * and nothing under src/data or pipeline/state is written (a transient pipeline/staging file is removed
 * again). One derived file does move: pipeline/amendments-index.json, the index of 訂正有報, advances whenever a pack is
 * built — it is a cache of EDINET, not content, and it is the same on every machine that asks on the same day. With --apply an entry, a Revision and the pipeline state are written — never git: the operator
 * reviews `npm run content:diff` and commits (CLAUDE.md invariant 9). Unattended runs use the dry run only.
 *
 * --rehearse <id> proves the whole path on real data without waiting for a real new filing: it pretends the
 * company's newest registered year is missing (in memory), then fetches, extracts, plans and gates that year
 * from EDINET exactly as a real update would. It cannot write: --apply and --all are refused with it. It
 * exits 0 only if the rehearsal reached "would-update".
 *
 * What changes, and what never does:
 *  - The new year's row is read from the new filing's XBRL (draft-entry.mjs) and the filing is added to
 *    `sources` under its own id. Rows for years already in the entry are KEPT as they are, with their notes,
 *    bases and source ids, and so are the years older than the new filing's five-year table: since
 *    JCE-283/322 an entry carries up to fourteen verified years and every 5期 display cuts its own
 *    window (src/lib/financial-history.ts). Until JCE-343 those years were retired here, which erased
 *    the long history and left the statements of the retired years pointing at nothing. A merge that
 *    would leave the consolidation-scope note (revenueBasis) on only some years holds instead, naming
 *    each range with its note, so a person writes the note for the year the scope changes (JCE-166).
 *  - `financialStatements`, where the entry has them, gain the new year read from the same filing through
 *    readFilingYears' gates (JCE-343); a year that does not pass is left out, never approximated.
 *  - Prose, status and every other field are untouched. A published page stays published: its explanation
 *    describes the filing it was written from, and `queue.mjs check` keeps reporting that a newer 有報
 *    exists for a person to re-research it.
 *  - Three things a person used to decide follow a fixed rule since JCE-448: a year the company restated
 *    (restatedYears), a period that is not twelve months (irregularNotes) and the first consolidated year.
 *  - Nothing is guessed. If one of these does not fit its rule, or the new filing mixes accounting standards or
 *    clashes with an existing source id, the company is HELD with the reason — not written, not an error.
 *  - A company whose evidence cannot be fetched or extracted, or whose result fails verify-financials or the
 *    schema and integrity rules, is FAILED with the reason: the run exits 1 so that nothing passes quietly.
 *  - A day of the EDINET index that cannot be vouched for fails the whole run (`FATAL`): "no newer filing"
 *    is not an answer to guess.
 *
 * Exit code: 0 = ran to the end (held companies and "nothing new" included); 1 = a failure above.
 * Default scope is the promoted tiers; figures-only entries have no public page, and promotion rebuilds
 * them from the newest filing anyway. `--tier all` includes them.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { financialsDifferences } from "../research/amendments.mjs";
import { cacheDir, ensureIndexCache, indexDir, isFundReport, jstToday, readCsvRows, scrubSecrets } from "../research/edinet.mjs";
import { cachedZipPath, readFilingYears } from "../research/statement-details.mjs";
import { loadState, saveState } from "./company-state.mjs";
import { researchDevelopmentFact } from "./research-development.mjs";
import { cachedLabelDocuments, priorRecordFor, segmentRevenueBlock, segmentRevenuePreviousBlock, withSegmentDetails } from "./segment-revenue.mjs";
import { assertMachineWrite } from "./ownership.mjs";
import { loadEntries } from "./jobs.mjs";
import { readPack, rebuildPack } from "./pack.mjs";

const FIGURES = ["revenue", "profit", "netIncome", "totalAssets", "netAssets", "employees"];

// ------------------------------------------------------------------------------ pure parts

/**
 * The newest 有価証券報告書 (120) per 4-digit securities code in the cached day indexes, in one pass.
 * A withdrawn filing is not a filing of record. `onlyAfter` skips days that cannot matter.
 * @param {string} [dir] the index directory (default: the EDINET index cache)
 * @param {string} [onlyAfter] YYYY-MM-DD
 * @returns {Map<string, { docID: string, submittedAt: string, submitted: string, periodEnd: string, filerName: string }>}
 */
export function newestFilings(dir = indexDir(), onlyAfter = "") {
  /** @type {Map<string, any>} */
  const best = new Map();
  if (!existsSync(dir)) return best;
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".json") || file.slice(0, 10) <= onlyAfter) continue;
    for (const row of JSON.parse(readFileSync(join(dir, file), "utf8")).results ?? []) {
      if (row.docTypeCode !== "120" || !row.secCode || isFundReport(row)) continue;
      if (row.withdrawalStatus && row.withdrawalStatus !== "0") continue;
      const code = row.secCode.slice(0, 4);
      const known = best.get(code);
      if (!known || row.submitDateTime > known.submittedAt) {
        best.set(code, { docID: row.docID, submittedAt: row.submitDateTime, submitted: row.submitDateTime.slice(0, 10), periodEnd: row.periodEnd ?? "", filerName: row.filerName ?? "" });
      }
    }
  }
  return best;
}

/** The newest fiscal year end in an entry's `financials` ("" if it has none). */
export function latestPeriod(/** @type {any} */ entry) {
  return (entry.financials ?? []).reduce((/** @type {string} */ max, /** @type {any} */ r) => (r.periodEnd > max ? r.periodEnd : max), "");
}

/**
 * Is the newest filing for this company a LATER fiscal year than the entry holds? The same answer for a
 * manual run and for CI, because it depends on the entry alone. `unknown` is a filing the index prints
 * without a fiscal year end — it cannot be compared, and is reported rather than skipped.
 * @param {{ periodEnd: string } | undefined} newest
 * @param {any} entry
 * @returns {"newer" | "current" | "unknown"}
 */
export function filingStatus(newest, entry) {
  if (!newest) return "current";
  if (!newest.periodEnd) return "unknown";
  return newest.periodEnd > latestPeriod(entry) ? "newer" : "current";
}

/** The first day a filing for a newer year could have been submitted: after the newest registered filing. */
export function scanFrom(/** @type {any} */ entry) {
  const latest = [...(entry.financials ?? [])].sort((/** @type {any} */ a, /** @type {any} */ b) => b.periodEnd.localeCompare(a.periodEnd))[0];
  const source = latest?.sourceIds?.map((/** @type {string} */ id) => entry.sources.find((/** @type {any} */ s) => s.id === id)).find((/** @type {any} */ s) => s?.publishedAt);
  return source?.publishedAt ?? latest?.periodEnd ?? "";
}

const strip = (/** @type {string} */ s) => s.replace(/\s*\(docID [^)]+\)/, "");

const FIELD_NAMES = { revenue: "売上", profit: "利益", netIncome: "純利益", totalAssets: "総資産", netAssets: "純資産", employees: "従業員数" };
const LABELS = { revenue: "revenueLabel", profit: "profitLabel", netIncome: "netIncomeLabel", totalAssets: "totalAssetsLabel", netAssets: "netAssetsLabel" };
const jaDate = (/** @type {string} */ iso) => `${Number(iso.slice(0, 4))}年${Number(iso.slice(5, 7))}月${Number(iso.slice(8, 10))}日`;
const nextDay = (/** @type {string} */ iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const withNote = (/** @type {any} */ record, /** @type {string} */ note) => ({ ...record, note: record.note ? `${record.note} ${note}` : note });

/**
 * A registered year the new filing prints differently (JCE-448). It is taken as the company's own restatement, and the new
 * filing's figures replace the registered ones, only when the two tables are otherwise the same table: another year agrees
 * in every figure, and the changed year has the same standard, scope and row names. The figure it replaces stays in the
 * year's note and in the Revision. Anything else — every year different, a renamed row — is left for a person.
 * @param {any[]} registered @param {any[]} drafted @param {ReturnType<typeof financialsDifferences>} differences
 * @returns {{ rows: Map<string, any>, reason: null } | { rows: null, reason: string }}
 */
export function restatedYears(registered, drafted, differences) {
  const changed = new Set(differences.map((d) => d.fiscalYear));
  const newest = [...drafted].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  const rows = new Map();
  const common = registered.filter((r) => drafted.some((d) => d.periodEnd === r.periodEnd));
  if (!common.some((r) => !changed.has(r.fiscalYear))) return { rows: null, reason: "重なる年度がすべて違い、同じ表の組み替えか判断できない" };
  for (const before of common.filter((r) => changed.has(r.fiscalYear))) {
    const after = drafted.find((d) => d.periodEnd === before.periodEnd);
    const mine = differences.filter((d) => d.fiscalYear === before.fiscalYear);
    if (mine.some((d) => typeof d.registered !== "number" || typeof d.effective !== "number")) return { rows: null, reason: `${before.fiscalYear} に、どちらかの有報で空欄の数値がある` };
    if (before.accountingStandard !== after.accountingStandard || (before.revenueBasis ?? null) !== (after.revenueBasis ?? null)) return { rows: null, reason: `${before.fiscalYear} の会計基準か集計範囲が違う` };
    const renamed = Object.entries(LABELS).filter(([, label]) => (before[label] ?? "") !== (after[label] ?? ""));
    if (renamed.length > 0) return { rows: null, reason: `${before.fiscalYear} の行の名前が違う（${renamed.map(([field]) => FIELD_NAMES[/** @type {keyof typeof FIELD_NAMES} */ (field)]).join("・")}）` };
    const was = mine.map((d) => `${before[LABELS[/** @type {keyof typeof LABELS} */ (d.field)]] ?? FIELD_NAMES[/** @type {keyof typeof FIELD_NAMES} */ (d.field)]}${d.field === "employees" ? `${Number(d.registered).toLocaleString("ja-JP")}人` : yen(/** @type {number} */ (d.registered))}`).join("、");
    const replaced = { ...before, ...Object.fromEntries(mine.map((d) => [d.field, d.effective])), sourceIds: after.sourceIds };
    rows.set(before.periodEnd, withNote(replaced, `${newest.fiscalYear}の有価証券報告書に印字された値です。それより前の有価証券報告書での値は、${was}です。`));
  }
  return { rows, reason: null };
}

const MILLION = 1_000_000;
/**
 * The registered years the new filing prints in 百万円 where the old one printed 千円 (JCE-450): every amount of its row is a
 * whole number of millions, and every one that differs is the registered amount with the rest cut off or rounded. That is
 * the same figure, not a restatement, and the registered, finer one stays.
 * @param {any[]} registered @param {any[]} drafted
 * @returns {Set<string>} period ends
 */
export function sameInMillions(registered, drafted) {
  const amounts = FIGURES.filter((f) => f !== "employees");
  const after = new Map(drafted.map((r) => [r.periodEnd, r]));
  return new Set(registered.filter((x) => {
    const y = after.get(x.periodEnd);
    if (!y || !amounts.some((f) => typeof x[f] === "number" && x[f] % MILLION !== 0)) return false;
    return amounts.every((f) => {
      if (typeof x[f] !== "number" || typeof y[f] !== "number") return (x[f] ?? null) === (y[f] ?? null);
      return y[f] % MILLION === 0 && (y[f] === Math.trunc(x[f] / MILLION) * MILLION || y[f] === Math.sign(x[f]) * Math.round(Math.abs(x[f]) / MILLION) * MILLION);
    });
  }).map((x) => x.periodEnd));
}

/**
 * A period that is not twelve months (JCE-448). One already registered with a note that says so is nothing new. A new one is
 * noted from its own dates — the day after the last registered year to its end — when that span is the length the filing
 * prints and the closing month moved; otherwise a person writes the note.
 * @param {any[]} irregular @param {any[]} registered @param {any[]} added
 * @returns {{ notes: Map<string, string>, held: any[] }}
 */
export function irregularNotes(irregular, registered, added) {
  const notes = new Map();
  const held = irregular.filter((x) => {
    const sameMonth = (/** @type {any} */ r) => r.periodEnd.slice(0, 7) === x.yearEnd.slice(0, 7);
    if (registered.some((r) => sameMonth(r) && /決算期|[0-9０-９一二三四五六七八九十]+\s*[かカヵヶケ箇][月]/.test(r.note ?? ""))) return false;
    const record = added.find(sameMonth);
    const before = record && [...registered].filter((r) => r.periodEnd < record.periodEnd).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
    if (!record || !before || registered.some(sameMonth)) return true;
    const month = (/** @type {string} */ iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));
    if (month(record.periodEnd) - month(before.periodEnd) !== x.months || record.periodEnd.slice(5, 7) === before.periodEnd.slice(5, 7)) return true;
    notes.set(record.periodEnd, `決算期の変更により、${jaDate(nextDay(before.periodEnd))}から${jaDate(record.periodEnd)}までの${x.months}か月間です。`);
    return false;
  });
  return { notes, held };
}

/**
 * What adding the new filing's year would change. Pure: no file, no process state.
 * @param {{ entry: any, draft: any, pack: any, today: string }} input
 * @returns {{ kind: "hold", reasons: string[] } | { kind: "current" } | { kind: "update", financials: any[], source: any | null, added: any[], replaced: { before: any, after: any }[], dropped: any[], workforce: any | null, shareFacts: any | null, segmentRevenue: any | null, regionalRevenue: any | null, researchAndDevelopment: any | null }}
 */
export function planFinancialsRefresh({ entry, draft, pack, today }) {
  const reasons = [];
  if (pack?.fiscalYearChange) reasons.push(`決算期の変更: 有報の決算年月 ${pack.fiscalYearChange.printed.join("・")} に対しパックは ${pack.fiscalYearChange.assumed.join("・")}`);
  const known = new Set(entry.financials.map((/** @type {any} */ r) => r.periodEnd));
  const irregular = irregularNotes(pack?.irregularPeriods ?? [], entry.financials, draft.financials.filter((/** @type {any} */ r) => !known.has(r.periodEnd)));
  if (irregular.held.length > 0) reasons.push(`変則決算: ${irregular.held.map((/** @type {any} */ x) => `${x.yearEnd} の期は ${x.months} か月`).join("、")}`);
  if (draft._会計基準がそろわない項目) reasons.push("会計基準が年度の途中で揃わない項目がある");
  if (pack?.amendments?.status === "incomplete") reasons.push(`最新の訂正 ${pack.amendments.blockedBy} に必要な項目が無い`);

  const sourceIds = [...new Set(draft.financials.flatMap((/** @type {any} */ f) => f.sourceIds ?? []))];
  if (sourceIds.length !== 1) reasons.push(`draft の sourceIds が1つではない（${sourceIds.join(", ")}）`);
  const url = `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${draft._docID}.pdf`;
  const existingSource = entry.sources.find((/** @type {any} */ s) => s.id === sourceIds[0]);
  if (existingSource && existingSource.url !== url) reasons.push(`出典 ${sourceIds[0]} が既に別の書類（${existingSource.url}）を指している`);

  const oldest = draft.financials.map((/** @type {any} */ f) => f.periodEnd).sort()[0];
  // The headcount is compared here too (AViC, キャリア): the correction audit leaves it out, and verify-financials then failed the company.
  const headcounts = draft.financials.flatMap((/** @type {any} */ y) => {
    const x = entry.financials.find((/** @type {any} */ r) => r.periodEnd === y.periodEnd);
    return typeof x?.employees === "number" && typeof y.employees === "number" && x.employees !== y.employees ? [{ fiscalYear: x.fiscalYear, field: "employees", registered: x.employees, effective: y.employees }] : [];
  });
  const rounded = sameInMillions(entry.financials, draft.financials);
  const roundedYears = new Set(entry.financials.filter((/** @type {any} */ r) => rounded.has(r.periodEnd)).map((/** @type {any} */ r) => r.fiscalYear));
  const differences = [...financialsDifferences(entry.financials, draft.financials).filter((d) => !roundedYears.has(d.fiscalYear)), ...headcounts];
  const restated = differences.filter((d) => d.field !== "(行)");
  const restatement = restated.length > 0 ? restatedYears(entry.financials, draft.financials, restated) : null;
  if (restatement?.reason) reasons.push(`登録済みの年度が新しい有報で別の値になっている（遡及修正の可能性）: ${restated.slice(0, 3).map((d) => `${d.fiscalYear} ${d.field} ${Number(d.registered).toLocaleString("ja-JP")}→${d.effective === null ? "空欄" : Number(d.effective).toLocaleString("ja-JP")}`).join("、")}${restated.length > 3 ? ` ほか${restated.length - 3}件` : ""} — ${restatement.reason}`);

  const registered = new Map(entry.financials.map((/** @type {any} */ r) => [r.periodEnd, r]));
  const drafted = new Set(draft.financials.map((/** @type {any} */ r) => r.periodEnd));
  const dropped = entry.financials.filter((/** @type {any} */ r) => !drafted.has(r.periodEnd));
  const droppedInside = dropped.filter((/** @type {any} */ r) => r.periodEnd >= oldest);
  if (droppedInside.length > 0) reasons.push(`新しい有報に無い年度が登録値の途中にある: ${droppedInside.map((/** @type {any} */ r) => r.fiscalYear).join("、")}`);

  // The year a filer starts consolidating (JCE-448): its table then prints only the consolidated years, beside registered
  // years that all say 提出会社単体. The scope is written on the new years, in the words already in use for such a filer.
  const alone = (/** @type {any} */ r) => /^提出会社単体/.test(r.revenueBasis ?? "");
  const starts = entry.financials.every(alone) && draft.financials.every((/** @type {any} */ r) => !r.revenueBasis && !registered.has(r.periodEnd))
    ? `連結（${[...draft.financials].sort((/** @type {any} */ a, /** @type {any} */ b) => a.periodEnd.localeCompare(b.periodEnd))[0].fiscalYear}より連結財務諸表を作成）`
    : null;
  const added = draft.financials.filter((/** @type {any} */ r) => !registered.has(r.periodEnd)).map((/** @type {any} */ r) => {
    const scoped = starts ? { ...r, revenueBasis: starts, netIncomeBasis: starts } : r;
    const note = irregular.notes.get(r.periodEnd);
    return note ? withNote(scoped, note) : scoped;
  });
  const arriving = new Map(added.map((/** @type {any} */ r) => [r.periodEnd, r]));
  // Years older than the new filing's table are kept: they were verified against their own filings, and a
  // five-year table that has moved past them says nothing against them (JCE-343). A registered year INSIDE
  // the table's range that the filing no longer prints is a different matter, and holds above.
  const financials = [
    ...dropped.filter((/** @type {any} */ r) => r.periodEnd < oldest),
    ...draft.financials.map((/** @type {any} */ r) => restatement?.rows?.get(r.periodEnd) ?? registered.get(r.periodEnd) ?? arriving.get(r.periodEnd)),
  ].sort((/** @type {any} */ a, /** @type {any} */ b) => a.periodEnd.localeCompare(b.periodEnd));

  // The scope note (revenueBasis) stands on every year or on none (the integrity rules), and a merge
  // can break that without changing any figure: a company that starts consolidating adds a year with
  // no note beside noted years, and one that stops does the reverse. Such a merge cannot be written
  // as it stands — hold, naming each range with its note, so a person writes the note for the year
  // the scope changes.
  /** @type {{ basis: string | null, from: string, to: string }[]} */
  const ranges = [];
  for (const r of financials) {
    const basis = r.revenueBasis ?? null;
    const last = ranges.at(-1);
    if (last && last.basis === basis) last.to = r.fiscalYear;
    else ranges.push({ basis, from: r.fiscalYear, to: r.fiscalYear });
  }
  const noted = ranges.filter((g) => g.basis !== null).length;
  if (noted > 0 && noted < ranges.length) {
    reasons.push(`集計範囲の注記が年度の途中でそろわない: ${ranges.map((g) => `${g.from}${g.to !== g.from ? `〜${g.to}` : ""} ${g.basis === null ? "（注記なし）" : `「${g.basis}」`}`).join(" ／ ")} — 範囲が変わる年度の注記を人が判断する`);
  }

  if (reasons.length > 0) return { kind: "hold", reasons };
  if (added.length === 0) return { kind: "current" };
  const source = existingSource
    ? null
    : {
        id: sourceIds[0],
        title: strip(draft._有報) || "有価証券報告書",
        publisher: draft.officialName ?? entry.officialName,
        url,
        ...(draft._提出日 ? { publishedAt: draft._提出日 } : {}),
        accessedAt: today,
        ...(/^S[0-9A-Z]{7}$/.test(draft._docID ?? "") ? { docId: draft._docID } : {}),
        ...(added.length > 0 ? { asOf: added.map((/** @type {any} */ r) => r.periodEnd).sort().at(-1) } : {}),
      };
  // 従業員の状況 follows the newest filing (JCE-038). An older one is kept only while its year is still in the table;
  // a year that has left the table would leave it pointing at nothing.
  const stillInTable = (/** @type {any} */ block) => (block && financials.some((/** @type {any} */ r) => r.fiscalYear === block.fiscalYear) ? block : null);
  const workforce = draft.workforce ?? stillInTable(entry.workforce);
  const shareFacts = draft.shareFacts ?? stillInTable(entry.shareFacts);
  // The two revenue tables (JCE-038) follow the newest filing the same way; segment revenue is matched to the
  // entry's businesses by the filing's own segment names, and is left out when they no longer match.
  const newest = [...financials].sort((/** @type {any} */ a, /** @type {any} */ b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  const builtSegment = segmentRevenueBlock(draft.segmentFacts, entry.businesses ?? [], newest, sourceIds[0]);
  if (builtSegment) {
    // JCE-097: the prior column of the same filing, when the year before the newest is a normal year back.
    const prior = priorRecordFor(financials, newest.periodEnd);
    const previous = prior && segmentRevenuePreviousBlock(draft.segmentPriorFacts, entry.businesses ?? [], prior);
    if (previous) builtSegment.previous = previous;
  }
  const segmentRevenue = builtSegment ?? stillInTable(entry.segmentRevenue);
  const regionalRevenue = draft.regionalRevenue ?? stillInTable(entry.regionalRevenue);
  // The reason a filing prints no table (JCE-351) holds only while there is no table, and only for its own year.
  const regionalRevenueAbsence = regionalRevenue ? undefined : (draft.regionalRevenueAbsence ?? stillInTable(entry.regionalRevenueAbsence));
  // R&D (JCE-110) names one of the entry's own years, like the workforce and share blocks: it is kept
  // only while that year is still in the table. Carrying it over unconditionally left it pointing at a
  // year the refresh had retired, and the integrity rules failed the whole run (JCE-166).
  const researchAndDevelopment = stillInTable(entry.researchAndDevelopment);
  const interestBearingDebt = stillInTable(entry.interestBearingDebt);
  const replaced = [...(restatement?.rows?.keys() ?? [])].map((end) => ({ before: registered.get(end), after: restatement?.rows?.get(end) }));
  return { kind: "update", financials, source, added, replaced, dropped: [], workforce, shareFacts, segmentRevenue, regionalRevenue, regionalRevenueAbsence, researchAndDevelopment, interestBearingDebt };
}

/**
 * The statement blocks with the new years read from the new filing (JCE-343), or null when the entry has no
 * statements or none of the new years passes the gates. The operating margin and the comparison read the
 * statements only when they reach the newest year, so a refresh that adds a year without them would blank both.
 *
 * A restated year's statements must be the restated ones (JCE-448): they are read again from the new filing, which prints
 * the year before beside its own. `unread` names a restated year whose statements it does not give.
 * @param {{ entry: any, financials: any[], added: any[], replaced?: { before: any, after: any }[], docID: string, sourceId: string, rows: Record<string, string>[] }} input
 * @returns {{ statements: any[] | null, reasons: string[], unread?: string[] }}
 */
export function withNewStatements({ entry, financials, added, replaced = [], docID, sourceId, rows }) {
  const have = entry.financialStatements ?? [];
  if (have.length === 0) return { statements: null, reasons: [] };
  const byEnd = new Map(financials.map((r) => [r.periodEnd, r]));
  const newest = added.map((r) => r.periodEnd).sort().at(-1);
  const { built, reasons } = readFilingYears(rows, { docID, periodEnd: newest }, byEnd, new Set([...added.map((r) => r.periodEnd), ...replaced.map((r) => r.after.periodEnd)]));
  const unread = replaced.map((r) => r.after).filter((r) => have.some((/** @type {any} */ s) => s.periodEnd === r.periodEnd) && !built.has(r.periodEnd)).map((r) => r.fiscalYear);
  if (built.size === 0) return { statements: null, reasons, unread };
  const blocks = [...built.values()].map((b) => ({ ...b, sourceIds: [sourceId] }));
  return { unread, statements: [...have.filter((/** @type {any} */ s) => !built.has(s.periodEnd)), ...blocks].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)), reasons };
}

/**
 * The plan with what the new filing says beside the segment revenue — profit and capex by segment — and the year's R&D
 * (JCE-408). The table is rebuilt for the new year, so without this every refresh took the profit away: 11 companies in
 * December 2026. A table kept from an older year keeps what it has.
 * @param {{ plan: any, entry: any, rows: Record<string, string>[], labelDocs: string[], sourceId: string }} input
 */
export function withFilingDetails({ plan, entry, rows, labelDocs, sourceId }) {
  const newest = [...plan.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
  const isNew = plan.segmentRevenue?.periodEnd === newest.periodEnd && plan.segmentRevenue.sourceIds.includes(sourceId);
  const fact = newest.sourceIds.includes(sourceId) ? researchDevelopmentFact(rows, newest.revenue) : { problem: "" };
  return {
    ...plan,
    ...(isNew ? { segmentRevenue: withSegmentDetails(rows, labelDocs, entry.businesses ?? [], plan.segmentRevenue) } : {}),
    ...("amount" in fact ? { researchAndDevelopment: { fiscalYear: newest.fiscalYear, periodEnd: newest.periodEnd, label: fact.label, amount: fact.amount, sourceIds: [sourceId], locator: fact.locator } } : {}),
  };
}

/**
 * The years verify-financials can compare with the new filing, under the new filing's row names. A filer rewords a row
 * between filings (キャスター: 「経常損失(△)」, then another name once it turned a profit), and a registered year keeps the
 * wording of the filing it cites — which the new filing does not print, so a correct year failed on its name (JCE-346).
 * Only the names are the new filing's; the figures compared are the registered ones.
 * @param {any[]} financials the merged rows
 * @param {any[]} drafted the new filing's rows
 */
export function comparableYears(financials, drafted) {
  const printed = new Map(drafted.map((r) => [r.periodEnd, r]));
  // A year printed in millions this time is compared as printed: sameInMillions has shown it to be the registered figure.
  const rounded = sameInMillions(financials, drafted);
  const figures = (/** @type {any} */ r) => (rounded.has(r.periodEnd) ? Object.fromEntries(FIGURES.filter((f) => f !== "employees").map((f) => [f, printed.get(r.periodEnd)[f]])) : {});
  const names = ["revenueLabel", "profitLabel", "netIncomeLabel", "totalAssetsLabel", "netAssetsLabel"];
  return financials
    .filter((r) => printed.has(r.periodEnd))
    .map((r) => ({ ...r, ...figures(r), ...Object.fromEntries(names.filter((k) => r[k] && printed.get(r.periodEnd)[k]).map((k) => [k, printed.get(r.periodEnd)[k]])) }));
}

/** `before`/`after` for a Revision: the figures of the years that left and the years that arrived. */
export function revisionChange(/** @type {any[]} */ dropped, /** @type {any[]} */ added) {
  const cells = (/** @type {any[]} */ rows) => rows.flatMap((r) => FIGURES.map((field) => ({ fiscalYear: r.fiscalYear, field, value: r[field] ?? null })));
  return { before: cells(dropped), after: cells(added) };
}

/**
 * The entry as it would have been before its newest year was registered — for `--rehearse`. The newest row is
 * removed, and so is its source if nothing else cites it, so the rehearsal also exercises "add the source".
 * @param {any} entry
 * @returns {{ entry: any, removed: any } | null} null if the entry has no financial rows
 */
export function rehearsalEntry(entry) {
  const sorted = [...entry.financials].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  const removed = sorted[0];
  if (!removed) return null;
  const rest = { ...entry, financials: entry.financials.filter((/** @type {any} */ r) => r !== removed) };
  const unused = (removed.sourceIds ?? []).filter((/** @type {string} */ id) => {
    const withoutSource = JSON.stringify({ ...rest, sources: [] });
    return !withoutSource.includes(`"${id}"`);
  });
  return { entry: { ...rest, sources: rest.sources.filter((/** @type {any} */ s) => !unused.includes(s.id)) }, removed };
}

/**
 * @typedef {{
 *   id: string, tier?: string,
 *   result: "up-to-date" | "unknown" | "updated" | "would-update" | "current" | "held" | "failed",
 *   detail: string, reasons?: string[],
 *   newFiling?: { docID: string, submitted: string, periodEnd: string },
 *   added?: any[], dropped?: any[], source?: any,
 *   undo?: () => void,
 * }} Outcome
 */

/**
 * 1 when anything failed or the run could not vouch for its inputs; 0 otherwise. A held company is a
 * decision for a person, and "no new filing" is the normal day — neither is an error.
 * @param {Outcome[]} outcomes
 * @param {string | null} fatal
 */
export function exitCodeFor(outcomes, fatal) {
  return fatal || outcomes.some((o) => o.result === "failed" || o.result === "unknown") ? 1 : 0;
}

const figuresOf = (/** @type {any} */ r) => ({ fiscalYear: r.fiscalYear, periodEnd: r.periodEnd, ...Object.fromEntries(FIGURES.map((f) => [f, r[f] ?? null])) });

/**
 * Consecutive days with the same reason as one line — a refused key or an outage fails every day alike, and 113
 * identical rows hide the one fact that matters.
 * @param {{ date: string, kind: string, detail: string, retryable: boolean }[]} reasons sorted by date
 */
export function groupReasons(reasons) {
  /** @type {{ from: string, to: string, days: number, kind: string, detail: string, retryable: boolean }[]} */
  const groups = [];
  for (const r of reasons) {
    const g = groups.at(-1);
    if (g && g.kind === r.kind && g.detail === r.detail) {
      g.to = r.date;
      g.days++;
    } else groups.push({ from: r.date, to: r.date, days: 1, kind: r.kind, detail: r.detail, retryable: r.retryable });
  }
  return groups;
}

/**
 * The run as data, for the Actions artifact. `undo` is a function and is left out on purpose.
 * @param {{ mode: "dry-run" | "apply" | "rehearse", today: string, scope: { companies: number, from: string | null, to: string | null }, outcomes: Outcome[], fatal: string | null, indexProblems?: { date: string, kind: string, detail: string, retryable: boolean }[] }} input
 */
export function buildReport({ mode, today, scope, outcomes, fatal, indexProblems = [] }) {
  const count = (/** @type {string} */ r) => outcomes.filter((o) => o.result === r).length;
  return {
    mode,
    date: today,
    scope,
    fatal,
    // Why EDINET day indexes could not be vouched for — one entry per day, with no URL and no key.
    indexProblems: indexProblems.map((p) => ({ date: p.date, kind: p.kind, detail: scrubSecrets(p.detail), retryable: p.retryable })),
    exitCode: exitCodeFor(outcomes, fatal),
    counts: { companies: scope.companies, withNewFiling: outcomes.length, updated: count("updated"), wouldUpdate: count("would-update"), current: count("current"), held: count("held"), failed: count("failed"), unknown: count("unknown") },
    outcomes: outcomes.map((o) => ({
      id: o.id,
      tier: o.tier ?? null,
      result: o.result,
      detail: o.detail,
      ...(o.reasons ? { reasons: o.reasons } : {}),
      ...(o.newFiling ? { newFiling: o.newFiling } : {}),
      ...(o.added ? { added: o.added.map(figuresOf) } : {}),
      ...(o.dropped ? { dropped: o.dropped.map((r) => r.fiscalYear) } : {}),
      ...(o.source ? { source: { id: o.source.id, url: o.source.url, title: o.source.title } } : {}),
    })),
  };
}

const cell = (/** @type {unknown} */ v) => String(v ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const yen = (/** @type {number | null} */ v) => (typeof v !== "number" ? "—" : v % 1_000_000 === 0 ? `${(v / 1_000_000).toLocaleString("ja-JP")}百万円` : `${(v / 1000).toLocaleString("ja-JP")}千円`);

/** The job summary a person reads first. @param {ReturnType<typeof buildReport>} report */
export function renderSummary(report) {
  const c = report.counts;
  const lines = [
    `## 財務データの更新検知（${report.mode === "dry-run" ? "ドライラン" : report.mode === "rehearse" ? "予行演習" : "書き込みあり"}） ${report.date}`,
    "",
    report.fatal ? `**失敗: ${cell(report.fatal)}**\n` : report.exitCode === 0 ? "結果: 正常終了（データは書き換えていません）。\n" : "**結果: 失敗あり（下の「失敗」を確認）**\n",
    `| 対象の会社 | 新しい有報あり | 更新候補 | 変更なし | 保留 | 失敗 |`,
    `|---:|---:|---:|---:|---:|---:|`,
    `| ${c.companies} | ${c.withNewFiling} | ${c.wouldUpdate + c.updated} | ${c.current} | ${c.held} | ${c.failed + c.unknown} |`,
    "",
    report.scope.from ? `索引の確認範囲: ${report.scope.from} 〜 ${report.scope.to}` : "",
    "",
  ];
  const by = (/** @type {string[]} */ ...results) => report.outcomes.filter((o) => results.includes(o.result));
  if (report.indexProblems.length > 0) {
    lines.push("### EDINET の日次索引を確認できなかった日（これが原因で失敗した）", "", "| 日 | 種類 | 内容 | 待てば解決するか |", "|---|---|---|---|");
    for (const g of groupReasons(report.indexProblems)) lines.push(`| ${g.days === 1 ? cell(g.from) : `${cell(g.from)} 〜 ${cell(g.to)}（${g.days}日）`} | ${cell(g.kind)} | ${cell(g.detail)} | ${g.retryable ? "はい（再実行で解決しうる）" : "いいえ"} |`);
    lines.push("");
  }
  const candidates = by("would-update", "updated");
  if (candidates.length > 0) {
    lines.push("### 更新候補（人が確認してから反映する）", "", "| 会社 | 追加される年度 | 売上高 | 純利益 | 新しい有報 |", "|---|---|---:|---:|---|");
    for (const o of candidates) {
      for (const r of o.added ?? []) lines.push(`| ${cell(o.id)}（${cell(o.tier)}） | ${cell(r.fiscalYear)} | ${yen(r.revenue)} | ${yen(r.netIncome)} | ${cell(o.newFiling?.docID)}（${cell(o.newFiling?.submitted)} 提出） |`);
    }
    lines.push("", "反映: `git pull` のあと手元で `npm run content:refresh-financials -- <会社ID> --apply`、`npm run content:diff` で差分を確認して人がコミットする。", "");
  }
  const held = by("held");
  if (held.length > 0) {
    lines.push("### 保留（書き込まない。理由を人が確認する）", "");
    for (const o of held) lines.push(`- **${cell(o.id)}** — ${cell((o.reasons ?? [o.detail]).join(" ／ "))}`);
    lines.push("");
  }
  const failed = by("failed", "unknown");
  if (failed.length > 0) {
    lines.push("### 失敗（ジョブを失敗にした）", "");
    for (const o of failed) lines.push(`- **${cell(o.id)}** — ${cell(o.detail)}`);
    lines.push("");
  }
  if (report.outcomes.length === 0 && !report.fatal) lines.push("新しい有価証券報告書はありません。", "");
  return `${lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n")}\n`;
}

// ----------------------------------------------------------------------------- the effects

const root = process.cwd();
const VITEST = "node_modules/vitest/vitest.mjs";
const run = (/** @type {string[]} */ args, env = {}) => execFileSync(process.execPath, args, { cwd: root, encoding: "utf8", env: { ...process.env, ...env }, stdio: "pipe" });

/** An error as one line, with the API key scrubbed — the key travels in EDINET URLs and must never reach a log. */
export function message(/** @type {any} */ error) {
  // stdout, then stderr: verify-financials prints its checks to stdout and the mismatches that failed it
  // (「不一致 N 件」) to stderr. With stdout alone, 14 failures on 2026-11-15 read as all-passing checks.
  const text = [error?.stdout, error?.stderr].map((s) => String(s ?? "").trim()).filter(Boolean).join("\n") || String(error?.message ?? error);
  return scrubSecrets(text.split("\n").filter((l) => l.trim()).slice(-8).join(" / ").slice(0, 900));
}

/**
 * Refresh one company. Throws nothing the caller must handle. With `apply`, the returned `undo` restores every
 * file it wrote (used if the integrity suite fails afterwards).
 * @param {string} id
 * @param {{ apply: boolean, newest: Map<string, any>, today: string, retry?: boolean, rehearse?: boolean }} options
 * @returns {Outcome}
 */
export function refreshOne(id, { apply, newest, today, retry = false, rehearse = false }) {
  const entryPath = join(root, "src/data/companies", `${id}.json`);
  if (!existsSync(entryPath)) return { id, result: "failed", detail: "登録済みエントリーがありません" };
  const entryText = readFileSync(entryPath, "utf8");
  const registered = JSON.parse(entryText);
  const tier = registered.status?.state ?? "published";
  const latest = newest.get(registered.code);
  const status = filingStatus(latest, registered);
  const base = { id, tier };

  let entry = registered;
  if (rehearse) {
    const rehearsal = rehearsalEntry(registered);
    if (!rehearsal || !latest || latest.periodEnd !== rehearsal.removed.periodEnd) {
      return { ...base, result: "failed", detail: `予行演習は、最新の有報が登録済みの最新年度（${rehearsal?.removed.periodEnd ?? "なし"}）と同じ会社でしか行えない（索引の最新: ${latest?.periodEnd ?? "なし"}）` };
    }
    entry = rehearsal.entry;
  } else if (status === "current") {
    return { ...base, result: "up-to-date", detail: "" };
  } else if (status === "unknown" || !latest) {
    return { ...base, result: "unknown", detail: `最新の有報 ${latest?.docID} の決算期末が索引に無く、新しい年度かどうか判定できない` };
  }
  if (!latest) return { ...base, result: "failed", detail: "索引に有報が無い" };
  const newFiling = { docID: latest.docID, submitted: latest.submitted, periodEnd: latest.periodEnd };

  // pipeline/state is only a memory of what a person already looked at; it never decides what is new.
  const identity = loadState(id).identity;
  if (!rehearse && !retry && identity?.financialsCheck?.result === "held" && identity.financialsCheck.docID === latest.docID) {
    return { ...base, newFiling, result: "held", detail: `保留のまま（${identity.financialsCheck.reasons.join(" ／ ")}）。--retry で再試行`, reasons: identity.financialsCheck.reasons };
  }
  const hold = (/** @type {string[]} */ reasons) => {
    if (apply && identity) {
      const s = loadState(id);
      s.identity = { ...s.identity, financialsCheck: { at: today, result: "held", docID: latest.docID, reasons } };
      saveState(s);
    }
    return { ...base, newFiling, result: /** @type {const} */ ("held"), detail: reasons.join(" ／ "), reasons };
  };

  try {
    // The cache holds packs per company id; this one is rebuilt for the NEW filing, over the same ±21-day window.
    rebuildPack(id, { code: registered.code, submitted: latest.submitted });
  } catch (error) {
    return { ...base, newFiling, result: "failed", detail: `証拠パックを作れない: ${message(error)}` };
  }
  const pack = readPack(id);
  const draftPath = join(cacheDir(), "evidence", id, "draft-entry.json");
  if (!pack || !existsSync(draftPath) || (pack.filing?.originalDocID ?? pack.filing?.docID) !== latest.docID) {
    return { ...base, newFiling, result: "failed", detail: `証拠パックが新しい有報 ${latest.docID} になっていない` };
  }
  const draft = JSON.parse(readFileSync(draftPath, "utf8"));

  let plan = planFinancialsRefresh({ entry, draft, pack, today });
  if (plan.kind === "hold") return hold(plan.reasons);
  if (plan.kind === "current") return { ...base, newFiling, result: "current", detail: `新しい有報 ${latest.docID} に、登録に無い年度はありません` };

  const zip = cachedZipPath(draft._docID);
  const details = zip
    ? withNewStatements({ entry, financials: plan.financials, added: plan.added, replaced: plan.replaced, docID: draft._docID, sourceId: draft.financials[0].sourceIds[0], rows: readCsvRows(zip) })
    : { statements: null, reasons: [], unread: plan.replaced.filter((r) => (entry.financialStatements ?? []).some((/** @type {any} */ s) => s.periodEnd === r.after.periodEnd)).map((r) => r.after.fiscalYear) };
  if ((details.unread ?? []).length > 0) return hold([`組み替えられた年度の財務諸表を新しい有報から読めない: ${details.unread?.join("、")}`]);
  if (zip) plan = /** @type {typeof plan} */ (withFilingDetails({ plan, entry, rows: readCsvRows(zip), labelDocs: cachedLabelDocuments(draft._docID), sourceId: draft.financials[0].sourceIds[0] }));

  const next = {
    ...entry,
    ...(details.statements ? { financialStatements: details.statements } : {}),
    workforce: undefined,
    shareFacts: undefined,
    segmentRevenue: undefined,
    regionalRevenue: undefined,
    regionalRevenueAbsence: undefined,
    researchAndDevelopment: undefined,
    interestBearingDebt: undefined,
    financials: plan.financials,
    ...(plan.workforce ? { workforce: plan.workforce } : {}),
    ...(plan.shareFacts ? { shareFacts: plan.shareFacts } : {}),
    ...(plan.segmentRevenue ? { segmentRevenue: plan.segmentRevenue } : {}),
    ...(plan.regionalRevenue ? { regionalRevenue: plan.regionalRevenue } : {}),
    ...(plan.regionalRevenueAbsence ? { regionalRevenueAbsence: plan.regionalRevenueAbsence } : {}),
    ...(plan.researchAndDevelopment ? { researchAndDevelopment: plan.researchAndDevelopment } : {}),
    ...(plan.interestBearingDebt ? { interestBearingDebt: plan.interestBearingDebt } : {}),
    sources: plan.source ? [...entry.sources, plan.source] : entry.sources,
    updatedAt: today,
  };
  // The explanation is never written by this script (docs/continuous-pipeline-design.md §4.1).
  assertMachineWrite(entry, next, "refresh-financials");

  // Gates, on a staged copy. A result that fails them is a FAILURE, not a hold: the extraction or the data
  // is wrong somewhere and a person must look.
  const stagedRelative = `pipeline/staging/${id}.json`;
  const stagedPath = join(root, stagedRelative);
  mkdirSync(join(root, "pipeline/staging"), { recursive: true });
  // verify-financials compares every row with the NEW filing, which prints only its own table's years. The older
  // years are byte-identical to the registered ones (asserted by the plan's tests), so it is shown the years it can
  // speak about; the integrity rules then read the whole entry.
  const comparable = { ...next, financials: comparableYears(next.financials, draft.financials) };
  try {
    writeFileSync(stagedPath, `${JSON.stringify(comparable, null, 2)}\n`);
    run(["scripts/research/verify-financials.mjs", id, "--entry", stagedRelative]);
    writeFileSync(stagedPath, `${JSON.stringify(next, null, 2)}\n`);
    run([VITEST, "run", "tests/validate-file.test.ts"], { CONTENT_FILE: stagedRelative });
  } catch (error) {
    return { ...base, newFiling, result: "failed", detail: `検査に通らない: ${message(error)}` };
  } finally {
    rmSync(stagedPath, { force: true });
  }

  const years = plan.added.map((/** @type {any} */ r) => r.fiscalYear).join("・");
  const planned = { newFiling, added: plan.added, dropped: plan.dropped, source: plan.source ?? undefined };
  if (!apply) return { ...base, ...planned, result: "would-update", detail: `${years} を追加（出典 ${plan.source?.id ?? "既存"}${details.statements ? "、財務諸表つき" : ""}${plan.replaced.length > 0 ? `、組み替え ${plan.replaced.map((r) => r.after.fiscalYear).join("・")}` : ""}）` };

  const revisionBase = `${today}-company-${id}-financials-refreshed`;
  let revisionId = revisionBase;
  for (let n = 2; existsSync(join(root, "src/data/revisions", `${revisionId}.json`)); n++) revisionId = `${revisionBase}-${n}`;
  const revisionPath = join(root, "src/data/revisions", `${revisionId}.json`);
  const revision = {
    id: revisionId,
    targetType: "company",
    targetId: id,
    changedAt: today,
    reason: "新しい有価証券報告書が提出されたため、財務データに新しい年度を追加した（" + (plan.replaced.length > 0 ? "会社が組み替えた年度は、新しい有価証券報告書の値に替えた" : "登録済みの年度は変更していない") + "。解説は変更していない）",
    summary: `${strip(draft._有報)}（docID ${draft._docID}、提出 ${draft._提出日}）から ${years} を追加${details.statements ? "（財務諸表の明細を含む）" : ""}${plan.replaced.length > 0 ? `。${plan.replaced.map((r) => r.after.fiscalYear).join("・")} は組み替え後の値` : ""}`,
    ...revisionChange([...plan.dropped, ...plan.replaced.map((r) => r.before)], [...plan.replaced.map((r) => r.after), ...plan.added]),
  };
  const stateBefore = identity ? loadState(id) : null;
  writeFileSync(entryPath, `${JSON.stringify(next, null, 2)}\n`);
  writeFileSync(revisionPath, `${JSON.stringify(revision, null, 2)}\n`);
  if (identity) {
    const s = loadState(id);
    s.identity = {
      ...s.identity,
      financials: { docID: draft._docID, originalDocID: draft._原本docID, submitted: draft._提出日, periodEnd: draft._決算期, refreshedAt: today },
      financialsCheck: undefined,
    };
    saveState(s);
  }
  const undo = () => {
    writeFileSync(entryPath, entryText);
    rmSync(revisionPath, { force: true });
    if (stateBefore) saveState(stateBefore);
  };
  return { ...base, ...planned, result: "updated", detail: `${years} を追加（改訂記録 ${revisionId}）`, undo };
}

// ---------------------------------------------------------------------------------- the CLI

if (process.argv[1]?.endsWith("refresh-financials.mjs")) {
  const args = process.argv.slice(2);
  const flag = (/** @type {string} */ name) => args.includes(`--${name}`);
  const value = (/** @type {string} */ name) => {
    const i = args.indexOf(`--${name}`);
    return i !== -1 ? args[i + 1] : undefined;
  };
  const valueIndexes = new Set(["--tier", "--limit", "--rehearse", "--report", "--summary", "--wait-final"].map((f) => args.indexOf(f) + 1).filter((i) => i > 0));
  const rehearseId = value("rehearse");
  const ids = rehearseId ? [rehearseId] : args.filter((a, i) => !a.startsWith("--") && !valueIndexes.has(i));
  const apply = flag("apply");
  const usage = (/** @type {string} */ problem) => {
    console.error(`${problem}\nusage: node scripts/pipeline/refresh-financials.mjs <company-id …> | --all | --rehearse <company-id>  [--tier promoted|all] [--limit N] [--apply] [--retry] [--report f.json] [--summary f.md]`);
    process.exit(1);
  };
  if (ids.length === 0 && !flag("all")) usage("対象の会社がありません");
  if (ids.some((id) => !/^[a-z0-9][a-z0-9-]*$/.test(id))) usage("会社 ID は kebab-case で指定する");
  if (rehearseId && (apply || flag("all"))) usage("--rehearse は --apply、--all と併用できない（予行演習は何も書かない）");
  const mode = rehearseId ? "rehearse" : apply ? "apply" : "dry-run";
  const today = jstToday();

  /** @type {Outcome[]} */
  const outcomes = [];
  /** @type {string | null} */
  let fatal = null;
  /** @type {any[]} */
  let indexProblems = [];
  const scope = { companies: 0, from: /** @type {string | null} */ (null), to: /** @type {string | null} */ (null) };

  try {
    // The registered companies this run is about, promoted entries first.
    const tierFilter = value("tier") ?? "promoted";
    const entries = loadEntries(root).filter((e) => (ids.length > 0 ? ids.includes(e.id) : tierFilter === "all" || e.tier !== "figures-only"));
    entries.sort((a, b) => Number(b.tier === "published") - Number(a.tier === "published") || a.id.localeCompare(b.id));
    const entryOf = (/** @type {string} */ id) => JSON.parse(readFileSync(join(root, "src/data/companies", `${id}.json`), "utf8"));
    const missing = ids.filter((id) => !entries.some((e) => e.id === id));
    if (missing.length > 0) throw new Error(`登録済みエントリーがありません: ${missing.join(", ")}`);
    scope.companies = entries.length;

    // "No newer filing" is only an answer if every day since the oldest registered filing in play is vouched for.
    // A rehearsal needs the entry's own newest filing too, so it scans from that fiscal year end.
    const startOf = (/** @type {string} */ id) => (rehearseId ? latestPeriod(entryOf(id)) : scanFrom(entryOf(id)));
    const oldest = entries.map((e) => startOf(e.id)).filter(Boolean).sort()[0];
    if (oldest) {
      scope.from = new Date(Date.parse(`${oldest}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      scope.to = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
      // Yesterday's index is final only after EDINET's nightly batch (0:00–0:06 JST): a run that starts just
      // after midnight waits for it, up to --wait-final minutes (default 10; 0 = do not wait).
      const waitMinutes = Number(value("wait-final") ?? 10);
      const checked = await ensureIndexCache(scope.from, scope.to, { waitForFinalMs: Math.max(0, waitMinutes) * 60_000, log: (line) => console.log(line) });
      indexProblems = checked.reasons;
      if (checked.unresolved.length > 0) {
        const groups = groupReasons(checked.reasons);
        const why = groups.slice(0, 3).map((g) => `${g.days === 1 ? g.from : `${g.from}〜${g.to}（${g.days}日）`} ${g.kind}: ${g.detail.slice(0, 110)}`).join(" ／ ");
        throw new Error(`EDINET の日次索引 ${checked.unresolved.length} 日を確認できず、新しい有報の有無を保証できない。何も変更していない — ${why}${groups.length > 3 ? ` ほか${groups.length - 3}件` : ""}`);
      }
    }
    const newest = newestFilings(indexDir(), oldest ?? "");
    const limit = Number(value("limit") ?? Infinity);
    const todo = (rehearseId ? entries : entries.filter((e) => filingStatus(newest.get(e.code), entryOf(e.id)) !== "current")).slice(0, limit);
    console.log(`対象 ${entries.length} 社のうち、${rehearseId ? "予行演習の対象は 1 社" : `新しい有報が出ているのは ${todo.length} 社`}（${mode}）`);

    for (const e of todo) {
      let outcome;
      try {
        outcome = refreshOne(e.id, { apply, newest, today, retry: flag("retry"), rehearse: Boolean(rehearseId) });
      } catch (error) {
        outcome = { id: e.id, tier: e.tier, result: /** @type {const} */ ("failed"), detail: message(error) };
      }
      outcomes.push(outcome);
      console.log(`${outcome.result.padEnd(12)} ${e.id}${outcome.detail ? ` — ${outcome.detail}` : ""}`);
    }

    // The integrity suite reads every entry and revision; run once for the whole batch, and put every
    // file back if it fails — an update must never leave the repository failing its own tests.
    const written = outcomes.filter((o) => o.result === "updated");
    if (written.length > 0) {
      try {
        run([VITEST, "run", "tests/data-integrity.test.ts"]);
      } catch (error) {
        for (const o of written) o.undo?.();
        for (const o of written) {
          o.result = "failed";
          o.detail = "統合テストに通らなかったため元に戻した";
        }
        fatal = `統合テストに通らなかったため ${written.length} 社すべてを元に戻した: ${message(error)}`;
      }
    }
  } catch (error) {
    fatal = message(error);
  }

  const report = buildReport({ mode, today, scope, outcomes, fatal, indexProblems });
  for (const [path, body] of [[value("report"), `${JSON.stringify(report, null, 2)}\n`], [value("summary"), renderSummary(report)]]) {
    if (!path) continue;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  }
  const c = report.counts;
  if (fatal) console.log(`FATAL: ${fatal}`);
  console.log(`\n更新 ${c.updated} ／ 更新予定 ${c.wouldUpdate} ／ 変更なし ${c.current} ／ 保留 ${c.held} ／ 失敗 ${c.failed + c.unknown}`);
  if (c.updated > 0) console.log("コミットは人が行うこと（このスクリプトは git を触りません）。差分: npm run content:diff");
  if (c.held > 0) console.log("保留は上の理由を人が確認すること（書き込みなしの実行では記録されない。--apply の実行で pipeline/state の financialsCheck に残る）。");
  // A rehearsal exists to show the path works; one that stopped anywhere else has proved nothing.
  process.exit(rehearseId ? (outcomes[0]?.result === "would-update" && !fatal ? 0 : 1) : report.exitCode);
}
