/**
 * Write the mechanical half of a company entry, so a researcher spends its
 * tokens only on the half that needs judgement.
 *
 *   node scripts/research/draft-entry.mjs <company-id> [more-ids …]
 *
 * Emits `<pack>/draft-entry.json` containing the fields that are
 * already settled by the filing: 証券コード, 商号, 英訳名, and the full five-year
 * financials block — all six figures per year with the filer's own labels and
 * the accounting standard from the DEI header.
 *
 * Every value here is copied from the filing's XBRL tags and is re-checked
 * afterwards by verify-financials.mjs, so this removes transcription, not
 * verification. What it deliberately does NOT write is anything requiring
 * judgement: the 3-second description, the business structure, the business
 * model, history, industries, sources, and `revenueBasis`/`netIncomeBasis`/
 * `note` — a scope change or a restatement still has to be reasoned about
 * against the filing, and the researcher does that.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { cacheDir } from "./edinet.mjs";
import { noteCandidates } from "./note-candidates.mjs";
import { regionalRevenueBlock } from "../pipeline/segment-revenue.mjs";
import { financialRows } from "./financial-rows.mjs";
import { coverNameFields } from "../pipeline/official-name.mjs";

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("usage: node scripts/research/draft-entry.mjs <company-id> [more-ids …]");
  process.exit(1);
}

/**
 * EDINET stores cover-page names with Latin letters and digits in their full-width
 * forms — 「株式会社ＡＤＥＫＡ」, 「ＡＦＣ－ＨＤアムスライフサイエンス」 — which is a
 * storage convention, not how the company writes itself or how a reader searches
 * for it. Only the alphanumerics are narrowed: 「（旧会社名…）」 keeps its full-width
 * brackets, because those are Japanese punctuation and half-width ones would be
 * wrong beside Japanese text.
 */
function narrowLatin(value) {
  return value.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

/** The few entities EDINET leaves in the cover-page text. Names, not markup. */
function decodeEntities(value) {
  if (typeof value !== "string") return value ?? null;
  return narrowLatin(value)
    .replace(/&amp;/gi, "&")
    .replace(/&(?:nbsp|#160);/gi, " ")
    .replace(/&quot;/gi, String.fromCharCode(34))
    .replace(/&(?:apos|#39);/gi, String.fromCharCode(39))
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

for (const id of ids) {
  const packPath = join(cacheDir(), "evidence", id, "summary.json");
  if (!existsSync(packPath)) {
    console.error(`${id}: no evidence pack`);
    continue;
  }
  const pack = JSON.parse(readFileSync(packPath, "utf8"));
  const cover = pack.coverPage ?? {};
  const standard = { IFRS: "ifrs", "Japan GAAP": "jgaap", "US GAAP": "usgaap" }[cover["会計基準、DEI"]] ?? null;

  // Fiscal years come from the revenue series: it is the one row every filing
  // carries for all five years.
  const years = [...new Set((pack.figures.revenue ?? []).flatMap((s) => s.years.map((y) => y.fiscalYearEnd)))].sort();

  /**
   * The id every row cites for the filing this pack was built from, named after
   * ITS fiscal year rather than the calendar year the pipeline happens to run in.
   * ヤマハ発動機 closes in December, so its 有報 covers 2025年12月期; the id was
   * hardcoded "yuho-2026", and the entry ended up citing a source that no source
   * declared. It surfaced only because all six agents independently wrote
   * yuho-2025 — the filing's own year — and the assembler refused the mismatch.
   *
   * It is the filing's period end, not the last year this extractor managed to
   * read: アビスト's FY2025 filing yielded only FY2021–22 rows (its consolidated
   * columns end there), so deriving the id from the last row labelled a FY2025
   * document `yuho-2022`. The last row is only a fallback for a pack without one.
   */
  const filingSourceId = `yuho-${(pack.filing?.resolvedPeriodEnd ?? years.at(-1) ?? "").slice(0, 4)}`;

  // The rows themselves: one shared builder (financial-rows.mjs), so the
  // amendment path can rebuild the original filing's rows identically.
  const { financials, mixed } = financialRows(pack.figures, { deiStandard: standard, sourceId: filingSourceId });

  const draft = {
    id,
    code: pack.securitiesCode,
    // EDINET serves the cover page with HTML entities intact, so 秋川牧園's English
    // name arrives as "AKIKAWA FOODS &amp; FARMS CO., LTD." — which would be shown
    // to a reader exactly like that. These are names, not markup.
    // What the cover prints after the name in the same cell goes to its own field (JCE-350).
    nameEn: null,
    ...coverNameFields(decodeEntities(cover["会社名、表紙"]), decodeEntities(cover["英訳名、表紙"])),
    _上場金融商品取引所名: cover["上場金融商品取引所名又は登録認可金融商品取引業協会名"] ?? null,
    _決算期: pack.filing.resolvedPeriodEnd,
    _有報: `${pack.filing.docDescription} (docID ${pack.filing.docID})`,
    // The document these figures were read from — a 訂正 when one is of record — and the
    // original it amends, so a source's URL and date follow the document actually used.
    _docID: pack.filing.docID,
    _原本docID: pack.filing.originalDocID ?? pack.filing.docID,
    _提出日: (pack.filing.submitDateTime ?? "").slice(0, 10) || null,
    _確認すること: [
      "revenueLabel / netIncomeLabel を indicators.txt の印字と突き合わせること",
      "accountingStandard は年度ごとに確認すること（会計基準を変更した会社は年で異なる）",
      "fiscalYear の表記が会社の使い方と合っているか（2月期・8月期・3月20日決算などに注意）",
      "revenueBasis / netIncomeBasis は自分で判断して書き足すこと（このファイルには入っていない）",
      "note は businessModel の fragment の data.financialNotes に [{ fiscalYear, note }] で書く（_注記の候補 は事実の一覧。書くかどうかは自分で判断し、有報の説明だけを書く。原因を推測しない）",
    ],
    financials,
  };
  // 従業員の状況 (JCE-038): the current year only, which is the filing's own period end. Left out when the pack
  // predates it or prints none of the four, and when that year is not in the table (nothing to tie it to).
  const current = financials.find((f) => f.periodEnd === pack.filing?.resolvedPeriodEnd);
  const w = pack.workforce;
  if (current && w && [w.employees, w.averageAnnualSalary, w.averageTenureYears].some((v) => v !== null)) {
    draft.workforce = {
      fiscalYear: current.fiscalYear,
      asOf: current.periodEnd,
      employees: w.employees,
      averageAnnualSalary: w.averageAnnualSalary,
      averageTenureYears: w.averageTenureYears,
      averageTenureMonths: w.averageTenureMonths,
      // JCE-261: 平均年齢・人的資本開示の各比率。古いパックには無いので null で揃える。
      averageAgeYears: w.averageAgeYears ?? null,
      averageAgeMonths: w.averageAgeMonths ?? null,
      femaleManagerRatio: w.femaleManagerRatio ?? null,
      maleChildcareLeaveRatio: w.maleChildcareLeaveRatio ?? null,
      maleChildcareLeaveMethod: w.maleChildcareLeaveMethod ?? null,
      genderWageGapRatio: w.genderWageGapRatio ?? null,
      sourceIds: [filingSourceId],
      locator: "【従業員の状況】（提出会社の状況）",
    };
  }
  // 1株当たり配当額・発行済株式総数 (JCE-066): the current year only, as printed, for the same reasons as 従業員の状況.
  const sh = pack.shares;
  if (current && sh && (sh.dividendPerShare !== null || sh.issuedShares !== null)) {
    draft.shareFacts = {
      fiscalYear: current.fiscalYear,
      asOf: current.periodEnd,
      dividendPerShare: sh.dividendPerShare,
      issuedShares: sh.issuedShares,
      sourceIds: [filingSourceId],
      locator: "【主要な経営指標等の推移】（提出会社の経営指標等）",
    };
  }
  // JCE-038. Regional revenue needs only the table's revenue to be checked against, so it is settled here; segment
  // revenue waits for the businesses (merge-fragments, refresh-financials), so its facts ride along as they are.
  if (current) {
    const regional = regionalRevenueBlock(pack.regionalNote, current, filingSourceId);
    if (regional) draft.regionalRevenue = regional;
  }
  if (pack.segmentFacts) draft.segmentFacts = pack.segmentFacts;
  if (pack.segmentPriorFacts) draft.segmentPriorFacts = pack.segmentPriorFacts;
  if (mixed.length > 0) draft._会計基準がそろわない項目 = mixed;
  const candidates = noteCandidates(pack, financials);
  if (candidates.length > 0) draft._注記の候補 = candidates;

  // Beside the evidence pack, never in src/data/companies: anything that globs
  // that directory (the integrity suite, verify-all) would otherwise pick up a
  // half-finished draft as though it were a published entry.
  const out = join(cacheDir(), "evidence", id, "draft-entry.json");
  writeFileSync(out, `${JSON.stringify(draft, null, 2)}\n`);
  console.log(`${id}: ${financials.length} 年分 → ${out}`);
}
