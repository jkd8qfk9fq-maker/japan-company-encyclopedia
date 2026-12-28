/**
 * 半期報告書 (EDINET docTypeCode 160, 訂正 170) → `interimFinancials` on a company entry (JCE-045).
 *
 *   node scripts/pipeline/interim-financials.mjs <company-id> [more-ids …] [--apply]
 *   node scripts/pipeline/interim-financials.mjs --all [--limit N] [--apply] [--report f.json]
 *
 * Since April 2024 the quarterly report is gone from EDINET; what remains there is the 半期報告書 for the
 * first half, and its own 主要な経営指標等の推移 prints the half's cumulative revenue, profit and net income
 * beside the same half of the previous year. This script reads those two columns from the filing's XBRL
 * (the type=5 CSV, like the annual extractor) and adds them as `interimFinancials` rows — never touching
 * `financials`, the five full years, and never estimating: a line the filing does not tag is null.
 *
 * Which companies have something new is decided from the entry and the cached day indexes alone, as
 * refresh-financials does: the newest 半期報告書 whose period end is later than the newest half the entry holds.
 * Without --apply nothing under src/data is written. With --apply the entry, its new source and a Revision are
 * written — never git. The EDINET key and the day-index cache are those of refresh-financials; this script is
 * run from the same workflow (tests/single-detector.test.ts), not from a schedule of its own.
 *
 * One run works through more than the newest filing (JCE-206): a 訂正 (170) that corrects a half the entry
 * holds is also read, even when a newer 半期報告書 has since become the newest filing for the company.
 * Reading only the newest filing made such a correction unreachable once the next half-year report arrived —
 * the lane never cited it, and the Step 4 proof (JCE-106) counted it as a detection leak forever
 * (kanefusa, relo-group and senkon-logistics, November 2026). The queue is worked oldest first, so the
 * newest filing's reading still wins wherever two filings print the same half differently.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { downloadDocument, indexDir, jstToday, readCsvRows } from "../research/edinet.mjs";
import { loadEntries } from "./jobs.mjs";
import { assertMachineWrite } from "./ownership.mjs";

const HALF_YEAR_REPORT = new Set(["160", "170"]);

/** Top line, profit line and net income: the same summary elements the annual extractor trusts, by element id. */
const REVENUE_ELEMENTS = [
  "NetSalesSummaryOfBusinessResults",
  "RevenueIFRSSummaryOfBusinessResults",
  "RevenuesUSGAAPSummaryOfBusinessResults",
  "OperatingRevenue1SummaryOfBusinessResults",
  "OperatingRevenueSummaryOfBusinessResults",
  "OrdinaryIncomeSummaryOfBusinessResults",
  "NetSalesAndOperatingRevenueSummaryOfBusinessResults",
  "TotalOperatingRevenuesSummaryOfBusinessResults",
  "BusinessRevenueSummaryOfBusinessResults",
  "IncomeIFRSSummaryOfBusinessResults",
  "Revenue2IFRSSummaryOfBusinessResults",
  "OperatingRevenue2SummaryOfBusinessResults",
  "GrossOperatingRevenueSummaryOfBusinessResults",
  "PremiumAndOtherIncomeSummaryOfBusinessResults",
  "InsurancePremiumsAndOthersSummaryOfBusinessResults",
  "InsurancePremiumsAndOtherIncomeSummaryOfBusinessResults",
  "RevenueKeyFinancialData",
  "BusinessRevenueKeyFinancialData",
  "OperatingRevenuesKeyFinancialData",
];
/**
 * Top lines some filers tag with an element of their own (JCE-413: インフロニア, 博報堂DY, Jトラスト, ファンペップ). Read after
 * every shared element, and only under one of these printed names: an own element's meaning is what its label says.
 */
const OWN_REVENUE_ELEMENTS = ["NetSalesIFRSKeyFinancialData", "OperatingRevenueIFRSSummaryOfBusinessResults", "RevenueRevOAKeyFinancialData", "BusinessRevenueSummaryOfBusinessResults"];
const OWN_REVENUE_LABEL = /^(売上高|売上収益|営業収益|事業収益|収益)([（(]IFRS[）)])?$/;
const PROFIT_ELEMENTS = [
  "OrdinaryIncomeLossSummaryOfBusinessResults",
  "ProfitLossBeforeTaxIFRSSummaryOfBusinessResults",
  "ProfitLossBeforeTaxUSGAAPSummaryOfBusinessResults",
  "OperatingIncomeLossSummaryOfBusinessResults",
  "OperatingProfitLossIFRSSummaryOfBusinessResults",
];
const NET_INCOME_ELEMENTS = [
  "ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults",
  "ProfitLossAttributableToOwnersOfParentIFRSSummaryOfBusinessResults",
  "NetIncomeLossAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults",
  "NetIncomeLossSummaryOfBusinessResults",
];
const STANDARD = { IFRS: "ifrs", "Japan GAAP": "jgaap", "US GAAP": "usgaap" };

const strip = (/** @type {string} */ label) => label.replace(/、経営指標等$/, "").trim();
const isoDates = (/** @type {string} */ text) => [...String(text ?? "").matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]);

/**
 * One column of the half-year summary: the first listed element tagged in the given context, consolidated
 * unless the filer has no consolidated statements (then its NonConsolidated rows are the only table).
 */
function pick(rows, elements, contexts, nonConsolidated) {
  const wanted = contexts.map((c) => (nonConsolidated ? `${c}_NonConsolidatedMember` : c));
  for (const element of elements) {
    for (const context of wanted) {
      const row = rows.find((r) => r["要素ID"] === `jpcrp_cor:${element}` && (r["コンテキストID"] ?? "") === context && r["単位"] === "円" && Number.isFinite(Number(r["値"])));
      if (row) return { value: Number(row["値"]), label: strip(row["項目名"] ?? ""), element, period: isoDates(row["期間・時点"]) };
    }
  }
  return null;
}

/**
 * The same, for a filer's own element. Two of its elements fitting would leave which is the top line open: null. The CSV
 * leaves the name of an own element blank for most filers; then it is the top line only if its figure for the last full
 * year is the revenue already registered for that year, whose printed label it takes.
 */
function pickOwnRevenue(rows, contexts, nonConsolidated, annual) {
  const suffix = nonConsolidated ? "_NonConsolidatedMember" : "";
  const wanted = contexts.map((c) => `${c}${suffix}`);
  /** @returns {string | null} */
  const ownLabel = (/** @type {any} */ row) => {
    const printed = strip(row["項目名"] ?? "");
    if (printed) return OWN_REVENUE_LABEL.test(printed) ? printed : null;
    const lastYear = rows.find((r) => r["要素ID"] === row["要素ID"] && r["コンテキストID"] === `Prior1YearDuration${suffix}` && r["単位"] === "円");
    return (lastYear && annual.find((f) => f.revenue !== null && f.revenue === Number(lastYear["値"]))?.revenueLabel) || null;
  };
  for (const context of wanted) {
    const found = rows.filter((r) => {
      const [prefix, element] = String(r["要素ID"] ?? "").split(":");
      return /-ssr_|-q\dr_/.test(prefix) && OWN_REVENUE_ELEMENTS.includes(element) && (r["コンテキストID"] ?? "") === context && r["単位"] === "円" && Number.isFinite(Number(r["値"])) && ownLabel(r) !== null;
    });
    if (found.length > 1) return null;
    if (found.length === 1) return { value: Number(found[0]["値"]), label: ownLabel(found[0]), element: found[0]["要素ID"], period: isoDates(found[0]["期間・時点"]) };
  }
  return null;
}

/**
 * The last way to know the top line (JCE-448): no name is recognised, but one row of the summary printed, for the last full
 * year, exactly the revenue registered for that year. The filer's own row names are endless (トヨタ, コメリ, 太平電業…); a
 * figure that agrees to the yen is not. Two such rows are the same line only when this half's figures agree as well.
 */
function pickByLastYear(rows, contexts, nonConsolidated, annual, lastYearEnd) {
  const suffix = nonConsolidated ? "_NonConsolidatedMember" : "";
  const year = annual.find((f) => f.periodEnd && f.periodEnd === lastYearEnd);
  if (!year?.revenue) return null;
  const summary = rows.filter((r) => /(SummaryOfBusinessResults|KeyFinancialData)$/.test(r["要素ID"] ?? "") && r["単位"] === "円" && Number.isFinite(Number(r["値"])) && String(r["値"]).trim() !== "");
  const lines = new Set(summary.filter((r) => r["コンテキストID"] === `Prior1YearDuration${suffix}` && Number(r["値"]) === year.revenue).map((r) => r["要素ID"]));
  for (const context of contexts) {
    const found = summary.filter((r) => lines.has(r["要素ID"]) && r["コンテキストID"] === `${context}${suffix}`);
    if (new Set(found.map((r) => Number(r["値"]))).size > 1) return null;
    if (found.length > 0) return { value: Number(found[0]["値"]), label: strip(found[0]["項目名"] ?? "") || year.revenueLabel, element: found[0]["要素ID"], period: isoDates(found[0]["期間・時点"]) };
  }
  return null;
}

/**
 * The context names of the half and of the same half a year earlier. The 半期報告書 of 2024 onwards names them
 * InterimDuration / Prior1InterimDuration; the quarterly report it replaced used CurrentYTDDuration /
 * Prior1YTDDuration, which a filer may still carry. Both are accepted, the half-year names first.
 */
const CURRENT_CONTEXTS = ["InterimDuration", "CurrentYTDDuration"];
const PRIOR_CONTEXTS = ["Prior1InterimDuration", "Prior1YTDDuration"];

/** What a filing's summary rows are tagged with, for a failure message a person can act on. */
export function summaryContexts(rows) {
  const seen = new Set(rows.filter((r) => /(SummaryOfBusinessResults|KeyFinancialData)$/.test(r["要素ID"] ?? "") && /(NetSales|Revenue)/.test(r["要素ID"] ?? "")).map((r) => `${(r["要素ID"] ?? "").replace(/^jpcrp_cor:/, "")}@${r["コンテキストID"] ?? ""}#${r["単位"] ?? ""}${/^jpcrp_cor:/.test(r["要素ID"]) ? "" : `「${strip(r["項目名"] ?? "")}」`}`));
  return [...seen].slice(0, 8);
}

/** A DEI value by element id, or by the printed name when a filer's CSV leaves the id blank. */
function dei(rows, element, name) {
  const row = rows.find((r) => r["要素ID"] === `jpdei_cor:${element}`) ?? (name ? rows.find((r) => (r["項目名"] ?? "") === name) : undefined);
  return row ? String(row["値"] ?? "").trim() : "";
}

/**
 * The half-year figures of one 半期報告書, from its CSV rows: the current half (CurrentYTDDuration) and the
 * same half of the previous year (Prior1YTDDuration), each cited to this filing.
 * @param {any[]} rows
 * @param {{ docID: string, sourceId: string, annual?: { revenue: number | null, revenueLabel: string, periodEnd?: string }[] }} filing annual: the entry's full years, to recognise a top line the CSV does not name
 * @returns {{ current: object, prior: object | null, docID: string } | null} null when no top line is tagged
 */
export function extractInterim(rows, { docID, sourceId, annual = [] }) {
  const consolidated = dei(rows, "WhetherConsolidatedFinancialStatementsArePreparedDEI", "連結決算の有無、DEI");
  const nonConsolidated = /^false$/i.test(consolidated);
  const standard = STANDARD[dei(rows, "AccountingStandardsDEI", "会計基準、DEI")] ?? null;
  const fiscalYearEnd = dei(rows, "CurrentFiscalYearEndDateDEI", "当事業年度終了日、DEI");
  const periodEnd = dei(rows, "CurrentPeriodEndDateDEI", "当会計期間終了日、DEI");
  const periodStart = dei(rows, "CurrentFiscalYearStartDateDEI", "当事業年度開始日、DEI");

  // The day before this fiscal year began.
  const lastYearEnd = periodStart ? new Date(Date.parse(`${periodStart}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : "";

  const column = (contexts, start, end) => {
    const revenue = pick(rows, REVENUE_ELEMENTS, contexts, nonConsolidated) ?? pickOwnRevenue(rows, contexts, nonConsolidated, annual) ?? pickByLastYear(rows, contexts, nonConsolidated, annual, lastYearEnd);
    if (!revenue) return null;
    const profit = pick(rows, PROFIT_ELEMENTS, contexts, nonConsolidated);
    const net = pick(rows, NET_INCOME_ELEMENTS, contexts, nonConsolidated);
    const [s, e] = revenue.period.length === 2 ? revenue.period : [start, end];
    if (!e) return null;
    return {
      fiscalYear: `${e.slice(0, 4)}年${Number(e.slice(5, 7))}月期`,
      period: "H1",
      periodStart: s || `${Number(e.slice(0, 4)) - (Number(e.slice(5, 7)) < 10 ? 1 : 0)}-${String(((Number(e.slice(5, 7)) + 6) % 12) + 1).padStart(2, "0")}-01`,
      periodEnd: e,
      revenue: revenue.value,
      revenueLabel: revenue.label || "売上高",
      profit: profit?.value ?? null,
      profitLabel: profit?.label || null,
      netIncome: net?.value ?? null,
      netIncomeLabel: net?.label || "当期純利益",
      currency: "JPY",
      accountingStandard: standard ?? "jgaap",
      ...(nonConsolidated ? { note: "提出会社単体（連結財務諸表を作成していないため）" } : {}),
      sourceIds: [sourceId],
      locator: "【主要な経営指標等の推移】",
    };
  };

  const current = column(CURRENT_CONTEXTS, periodStart, periodEnd);
  if (!current) return null;
  // The year label is the fiscal year the half belongs to, which the DEI states outright.
  if (fiscalYearEnd) current.fiscalYear = `${fiscalYearEnd.slice(0, 4)}年${Number(fiscalYearEnd.slice(5, 7))}月期`;
  // The CSV's 期間・時点 is text for these rows (「前中間期」), not dates; the previous year's half is the current
  // half moved back one year, which is what the filing's own column header states.
  const shift = (/** @type {string} */ d) => (d ? `${Number(d.slice(0, 4)) - 1}${d.slice(4)}` : d);
  const prior = column(PRIOR_CONTEXTS, shift(current.periodStart), shift(current.periodEnd));
  if (prior) prior.fiscalYear = fiscalYearEnd ? `${Number(fiscalYearEnd.slice(0, 4)) - 1}年${Number(fiscalYearEnd.slice(5, 7))}月期` : prior.fiscalYear;
  return { current, prior, docID };
}

/**
 * The newest 半期報告書 per 4-digit securities code in the cached day indexes (withdrawn filings excluded).
 * @returns {Map<string, { docID: string, docTypeCode: string, submitted: string, periodEnd: string, filerName: string }>}
 */
export function newestHalfYearReports(dir = indexDir(), onlyAfter = "") {
  const best = new Map();
  if (!existsSync(dir)) return best;
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".json") || file.slice(0, 10) <= onlyAfter) continue;
    for (const row of JSON.parse(readFileSync(join(dir, file), "utf8")).results ?? []) {
      if (!HALF_YEAR_REPORT.has(row.docTypeCode) || !row.secCode) continue;
      if (row.withdrawalStatus && row.withdrawalStatus !== "0") continue;
      const code = row.secCode.slice(0, 4);
      const known = best.get(code);
      if (!known || row.submitDateTime > known.submittedAt) {
        best.set(code, { docID: row.docID, docTypeCode: row.docTypeCode, submittedAt: row.submitDateTime, submitted: row.submitDateTime.slice(0, 10), periodEnd: row.periodEnd ?? "", filerName: row.filerName ?? "" });
      }
    }
  }
  return best;
}

/**
 * Every 半期報告書 (160) and 訂正 (170) per 4-digit securities code in the cached day indexes, oldest first
 * (withdrawn filings excluded). `newestHalfYearReports` keeps only the newest per code; the lane also needs
 * the corrections the newest filing has since covered over (JCE-206).
 * @returns {Map<string, { docID: string, docTypeCode: string, submitted: string, submittedAt: string, periodEnd: string, filerName: string }[]>}
 */
export function halfYearFilings(dir = indexDir()) {
  const byCode = new Map();
  if (!existsSync(dir)) return byCode;
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".json")) continue;
    for (const row of JSON.parse(readFileSync(join(dir, file), "utf8")).results ?? []) {
      if (!HALF_YEAR_REPORT.has(row.docTypeCode) || !row.secCode) continue;
      if (row.withdrawalStatus && row.withdrawalStatus !== "0") continue;
      const code = row.secCode.slice(0, 4);
      const list = byCode.get(code) ?? [];
      if (!list.some((f) => f.docID === row.docID)) {
        list.push({ docID: row.docID, docTypeCode: row.docTypeCode, submittedAt: row.submitDateTime, submitted: row.submitDateTime.slice(0, 10), periodEnd: row.periodEnd ?? "", filerName: row.filerName ?? "" });
      }
      byCode.set(code, list);
    }
  }
  for (const list of byCode.values()) list.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  return byCode;
}

/**
 * The filings one run of the lane works through for a company, oldest first (JCE-206): the newest filing,
 * plus every 訂正 (170) the entry does not cite yet that can still correct a half in reach of the entry.
 * A correction is in reach when it was submitted no earlier than the start of the oldest half the entry
 * holds — or, for an entry holding no half yet, within the year before the newest filing's fiscal year end:
 * the two halves the newest filing brings were first filed inside that span, so a correction of either can
 * sit there. Whether a correction really touches a held half is decided by reading it (planInterim only
 * replaces the halves it covers); this list only decides what is worth reading.
 */
export function filingsToProcess(entry, filings) {
  if (!filings?.length) return [];
  const newest = filings[filings.length - 1];
  const cited = new Set();
  for (const s of entry.sources ?? []) {
    if (s.docId) cited.add(s.docId);
    const fromUrl = /(S[0-9A-Z]{7})\.pdf/.exec(s.url ?? "")?.[1];
    if (fromUrl) cited.add(fromUrl);
  }
  const held = entry.interimFinancials ?? [];
  const floor = held.length
    ? held.reduce((m, h) => (h.periodStart && h.periodStart < m ? h.periodStart : m), held[0].periodStart)
    : newest.periodEnd
      ? `${Number(newest.periodEnd.slice(0, 4)) - 1}${newest.periodEnd.slice(4)}`
      : newest.submitted;
  const corrections = filings.filter((f) => f.docTypeCode === "170" && f.docID !== newest.docID && !cited.has(f.docID) && f.submitted >= floor);
  return [...corrections, newest].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
}

/** `--all`: the published companies. `loadEntries` (jobs.mjs) gives each entry's status as `tier`. */
export const allTargets = (/** @type {{ id: string, tier: string }[]} */ entries) => entries.filter((e) => e.tier === "published").map((e) => e.id);

/** The newest half the entry already holds ("" if none). */
export const latestHalf = (/** @type {any} */ entry) => (entry.interimFinancials ?? []).reduce((/** @type {string} */ m, /** @type {any} */ r) => (r.periodEnd > m ? r.periodEnd : m), "");

/** The fields a half's figures consist of (its citation, `sourceIds`, is not one of them). */
const HALF_FIGURE_FIELDS = ["fiscalYear", "period", "periodStart", "periodEnd", "revenue", "revenueLabel", "profit", "profitLabel", "netIncome", "netIncomeLabel", "currency", "accountingStandard", "note"];

/** Two readings of the same half agree exactly when every figure field does. */
const sameHalf = (/** @type {any} */ a, /** @type {any} */ b) => HALF_FIGURE_FIELDS.every((f) => (a[f] ?? null) === (b[f] ?? null));

/**
 * Merge the extracted halves into the entry's `interimFinancials`: a half already present (same period end) is
 * replaced by a 訂正 (170) of the same filing — the correction cites a different source — or whenever the
 * extracted figures differ from the ones held, even if the source is the one already cited; the list stays
 * oldest first. A re-reading that agrees with what is held changes nothing.
 */
export function planInterim(entry, extracted, filing, source) {
  const existing = entry.interimFinancials ?? [];
  const incoming = [extracted.prior, extracted.current].filter(Boolean);
  const added = [];
  const replaced = [];
  let next = [...existing];
  for (const half of incoming) {
    const i = next.findIndex((h) => h.period === half.period && h.periodEnd === half.periodEnd);
    if (i === -1) {
      next.push(half);
      added.push(half);
    } else if ((filing.docTypeCode === "170" && next[i].sourceIds[0] !== source.id) || !sameHalf(next[i], half)) {
      replaced.push(next[i]);
      next[i] = half;
    }
  }
  next = next.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const sources = added.length + replaced.length > 0 && !entry.sources.some((s) => s.id === source.id) ? [...entry.sources, source] : entry.sources;
  return { next, added, replaced, sources };
}

/**
 * The filing as a source, named after the half it covers. `halfEnd` is the half's own end as the filing's XBRL
 * states it: the day index's periodEnd is the fiscal year end for some filers and the half's end for others
 * (2026-11-14: hanki-202703 beside hanki-202609 for halves that both end in September), so it is not used for the name.
 * A 訂正 (170) is a source of its own, carrying its docID: naming it after the half alone made its id collide
 * with the filing it corrects, so planInterim's replacement never fired and no entry ever cited a correction
 * (JCE-160). The docID keeps a second correction of the same half distinct from the first, too.
 */
export function sourceFor(filing, today, halfEnd = filing.periodEnd) {
  const end = halfEnd || filing.submitted;
  const half = `${end.slice(0, 4)}年${Number(end.slice(5, 7))}月`;
  return {
    id: `hanki-${end.slice(0, 7).replace("-", "")}${filing.docTypeCode === "170" ? `-teisei-${filing.docID.toLowerCase()}` : ""}`,
    title: `半期報告書（${half}中間期）${filing.docTypeCode === "170" ? "（訂正）" : ""}`,
    publisher: "EDINET（金融庁）",
    url: `https://disclosure2.edinet-fsa.go.jp/WZEK0040.aspx?S100=${filing.docID}`,
    publishedAt: filing.submitted,
    accessedAt: today,
    docId: filing.docID,
    ...(halfEnd ? { asOf: halfEnd } : {}),
  };
}

const VITEST = "node_modules/.bin/vitest";
function run(args, env = {}) {
  execFileSync("node", args, { stdio: "pipe", env: { ...process.env, ...env } });
}

/**
 * One company: find, read, plan and (with --apply) write. Never throws; the outcome says what happened.
 * The filings are worked oldest first (filingsToProcess): usually just the newest one, plus any 訂正 the
 * entry does not cite yet (JCE-206). The halves and sources are threaded through each filing's plan, so a
 * later filing's reading replaces an earlier one's wherever they print the same half differently, and one
 * Revision at the end names every filing that changed something.
 */
export async function refreshInterim(id, { apply, newest, today, root = process.cwd(), all = null }) {
  const entryPath = join(root, "src/data/companies", `${id}.json`);
  const entryText = readFileSync(entryPath, "utf8");
  const entry = JSON.parse(entryText);
  const base = { id, name: entry.name };
  const filing = newest.get(entry.code);
  if (!filing) return { ...base, result: "none", detail: "半期報告書が索引にない" };
  const queue = filingsToProcess(entry, all?.get(entry.code) ?? [filing]);
  // Up to date only when the newest half AND the same half a year earlier are both held: a half registered without
  // its previous year (as the first import of 2026-11-14 did) is read again until the pair is complete. The shortcut
  // stands only when nothing else is queued — an uncited 訂正 is worked even when the newest half is complete.
  const held = latestHalf(entry);
  const yearBefore = held ? `${Number(held.slice(0, 4)) - 1}${held.slice(4)}` : "";
  const paired = held !== "" && (entry.interimFinancials ?? []).some((/** @type {any} */ h) => h.periodEnd === yearBefore);
  if (queue.length === 1 && paired && filing.periodEnd && filing.periodEnd <= held && filing.docTypeCode !== "170") return { ...base, result: "current", detail: `${held} まで登録済み` };
  let halvesNow = entry.interimFinancials ?? [];
  let sourcesNow = entry.sources ?? [];
  /** @type {{ filing: any, source: any, plan: any, extracted: any, rows: any[] }[]} */
  const done = [];
  /** @type {string[]} */
  const failures = [];
  for (const item of queue) {
    let extracted;
    let rows = [];
    try {
      const zip = await downloadDocument(item.docID, 5);
      rows = readCsvRows(zip);
      extracted = extractInterim(rows, { docID: item.docID, sourceId: "pending", annual: entry.financials ?? [] });
    } catch (error) {
      failures.push(`読み取れない: ${String(error?.message ?? error).slice(0, 200)}`);
      continue;
    }
    if (!extracted) {
      failures.push(`半期の売上高の行が見つからない（docID ${item.docID}。主要な経営指標の要素@文脈: ${summaryContexts(rows).join(", ") || "なし"}）`);
      continue;
    }
    // The source is named after the half the filing itself states, then cited by both halves read from it.
    const source = sourceFor(item, today, extracted.current.periodEnd);
    for (const half of [extracted.current, extracted.prior]) if (half) half.sourceIds = [source.id];
    const plan = planInterim({ sources: sourcesNow, interimFinancials: halvesNow }, extracted, item, source);
    halvesNow = plan.next;
    sourcesNow = plan.sources;
    done.push({ filing: item, source, plan, extracted, rows });
  }
  const changed = done.filter((d) => d.plan.added.length + d.plan.replaced.length > 0);
  if (changed.length === 0) {
    if (failures.length) return { ...base, result: "failed", detail: failures.join("／") };
    return { ...base, result: "current", detail: "新しい半期はない" };
  }
  // What each filing changed, in the wording a single-filing run has always used.
  const segments = changed.map((d) => {
    // The halves this filing changes, in their new form: the added ones, plus the new readings that replaced held ones.
    const replacedEnds = new Set(d.plan.replaced.map((h) => h.periodEnd));
    const changedHalves = d.plan.next.filter((h) => d.plan.added.includes(h) || replacedEnds.has(h.periodEnd));
    const halves = changedHalves.map((h) => `${h.fiscalYear} ${h.period}`).join("・");
    const verb = d.plan.added.length > 0 && d.plan.replaced.length > 0 ? "追加・差し替え" : d.plan.added.length > 0 ? "追加" : "差し替え";
    // Without the previous year's half there is no 前年同期比; say which contexts the filing's summary rows did carry.
    const priorNote = d.extracted.prior ? "" : `（前年の半期なし。要素@文脈: ${summaryContexts(d.rows).join(", ")}）`;
    return { ...d, changedHalves, halves, verb, text: `${halves} を${verb}（出典 ${d.source.id}、docID ${d.filing.docID}）${priorNote}` };
  });
  const added = segments.flatMap((s) => s.plan.added);
  const detail = segments.map((s) => s.text).join("／") + (failures.length ? `／${failures.join("／")}` : "");
  if (!apply) return { ...base, result: "would-update", detail, added };

  const next = { ...entry, interimFinancials: halvesNow, sources: sourcesNow, updatedAt: today };
  assertMachineWrite(entry, next, "interim-financials");
  const stagedRelative = `pipeline/staging/${id}.json`;
  const stagedPath = join(root, stagedRelative);
  mkdirSync(join(root, "pipeline/staging"), { recursive: true });
  writeFileSync(stagedPath, `${JSON.stringify(next, null, 2)}\n`);
  try {
    run([VITEST, "run", "tests/validate-file.test.ts"], { CONTENT_FILE: stagedRelative });
  } catch (error) {
    return { ...base, result: "failed", detail: `検査に通らない: ${String(error?.message ?? error).slice(0, 200)}` };
  } finally {
    rmSync(stagedPath, { force: true });
  }
  const revisionBase = `${today}-company-${id}-interim-added`;
  let revisionId = revisionBase;
  for (let n = 2; existsSync(join(root, "src/data/revisions", `${revisionId}.json`)); n++) revisionId = `${revisionBase}-${n}`;
  const totalAdded = segments.reduce((n, s) => n + s.plan.added.length, 0);
  const totalReplaced = segments.reduce((n, s) => n + s.plan.replaced.length, 0);
  // The Revision's before/after are the entry's own readings, not any one filing's: the halves any filing
  // replaced, as they stood before this run, and as they stand now that the whole queue has been worked.
  const replacedEnds = new Set(segments.flatMap((s) => s.plan.replaced.map((h) => h.periodEnd)));
  const changedEnds = new Set([...replacedEnds, ...segments.flatMap((s) => s.plan.added.map((h) => h.periodEnd))]);
  const before = (entry.interimFinancials ?? []).filter((h) => replacedEnds.has(h.periodEnd));
  const after = halvesNow.filter((h) => changedEnds.has(h.periodEnd));
  const revision = segments.length === 1
    ? (() => {
        const s = segments[0];
        const docLabel = s.filing.docTypeCode === "170" ? "訂正半期報告書" : "半期報告書";
        return {
          reason: totalAdded > 0 && totalReplaced > 0
            ? `${docLabel}が提出されたため、半期の財務データを追加し、既存の半期を新しい値に差し替えた（五年の年次データと解説は変更していない）`
            : totalAdded > 0
              ? `${docLabel}が提出されたため、半期の財務データを追加した（五年の年次データと解説は変更していない）`
              : "訂正半期報告書が提出されたため、半期の財務データを訂正の値に差し替えた（五年の年次データと解説は変更していない）",
          summary: totalAdded > 0 && totalReplaced > 0
            ? `${docLabel}（docID ${s.filing.docID}、提出 ${s.filing.submitted}）により ${s.halves} を追加・差し替え`
            : totalAdded > 0
              ? `${docLabel}（docID ${s.filing.docID}、提出 ${s.filing.submitted}）から ${s.halves} を追加`
              : `訂正半期報告書（docID ${s.filing.docID}、提出 ${s.filing.submitted}）により ${s.halves} を差し替え`,
        };
      })()
    : {
        reason: `半期報告書・訂正半期報告書が提出されたため、半期の財務データを${totalAdded > 0 && totalReplaced > 0 ? "追加し、既存の半期を新しい値に差し替えた" : totalAdded > 0 ? "追加した" : "訂正の値に差し替えた"}（五年の年次データと解説は変更していない）`,
        summary: segments.map((s) => `${s.filing.docTypeCode === "170" ? "訂正半期報告書" : "半期報告書"}（docID ${s.filing.docID}、提出 ${s.filing.submitted}）により ${s.halves} を${s.verb}`).join("／"),
      };
  writeFileSync(entryPath, `${JSON.stringify(next, null, 2)}\n`);
  writeFileSync(join(root, "src/data/revisions", `${revisionId}.json`), `${JSON.stringify({ id: revisionId, targetType: "company", targetId: id, changedAt: today, ...revision, before: before.length ? before : undefined, after }, null, 2)}\n`);
  return { ...base, result: "updated", detail: `${segments.map((s) => `${s.halves} を${s.verb}`).join("／")}（改訂記録 ${revisionId}）`, added };
}

if (process.argv[1]?.endsWith("interim-financials.mjs")) {
  const args = process.argv.slice(2);
  const flag = (name) => args.includes(`--${name}`);
  const value = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
  const skip = new Set(["--limit", "--report"].map((f) => args.indexOf(f) + 1).filter((i) => i > 0));
  let ids = args.filter((a, i) => !a.startsWith("--") && !skip.has(i));
  if (flag("all")) ids = allTargets(loadEntries());
  if (value("limit")) ids = ids.slice(0, Number(value("limit")));
  if (ids.length === 0) {
    console.error("usage: node scripts/pipeline/interim-financials.mjs <company-id …> | --all [--limit N] [--apply] [--report f.json]");
    process.exit(1);
  }
  const today = jstToday();
  const newest = newestHalfYearReports();
  const all = halfYearFilings();
  const outcomes = [];
  for (const id of ids) {
    const outcome = await refreshInterim(id, { apply: flag("apply"), newest, today, all });
    outcomes.push(outcome);
    console.log(`${outcome.id}: ${outcome.result} — ${outcome.detail}`);
  }
  if (value("report")) writeFileSync(value("report"), `${JSON.stringify({ today, apply: flag("apply"), outcomes }, null, 2)}\n`);
  const counts = outcomes.reduce((c, o) => ({ ...c, [o.result]: (c[o.result] ?? 0) + 1 }), {});
  console.log(Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(" / "));
}
