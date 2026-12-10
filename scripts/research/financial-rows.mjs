/**
 * The five-year `financials` rows of an entry, built from a filing's extracted
 * series (evidence-pack's `figures`) — the one place that decides, per fiscal
 * year, which printed series a row follows.
 *
 * Shared by draft-entry.mjs (a new entry's mechanical half) and
 * apply-amendment.mjs (which builds the ORIGINAL filing's rows with the same
 * extractor, so an amendment is judged document against document, never
 * registered entry against today's extractor — JCE-264).
 *
 * Two shapes this has to survive, both from the Step 4 proof's held pair:
 *
 * - A filer that changed standards prints BOTH tables for the overlap years
 *   (ヤマハ発動機: 2022 is tagged 売上高 under J-GAAP with a value and 売上収益
 *   under IFRS with none). The year's standard is the highest-ranked one whose
 *   top line actually prints a value that year; a series that covers the year
 *   only with a blank does not claim the row. Picking the blank IFRS series
 *   produced a row with revenue null beside an XBRL value, and the
 *   verify-financials gate rightly held it.
 * - The oldest column can print only the balance sheet (クエスト: 2022 revenue
 *   is tagged blank and the net-income series starts a year later). The row
 *   still carries the series' printed label — revenueLabel/netIncomeLabel are
 *   required text in the schema — with the value null, exactly as printed.
 *   Emitting a null label made the whole draft schema-invalid.
 */

const STANDARD = { IFRS: "ifrs", "Japan GAAP": "jgaap", "US GAAP": "usgaap" };

/** The DEI accounting standard of a filing's CSV rows, as the entry enum. */
export function deiStandardFromRows(rows) {
  const row =
    rows.find((r) => r["要素ID"] === "jpdei_cor:AccountingStandardsDEI") ??
    rows.find((r) => (r["項目名"] ?? "") === "会計基準、DEI");
  return STANDARD[String(row?.["値"] ?? "").trim()] ?? null;
}

/** The standard an element names outright, if it names one. */
const explicitStandardOf = (element) => (/IFRS/.test(element) ? "ifrs" : /USGAAP/.test(element) ? "usgaap" : /JPGAAP/.test(element) ? "jgaap" : null);
/**
 * Which accounting standard a tagged element belongs to.
 *
 * An element whose name carries no marker is not automatically J-GAAP.
 * The plain SummaryOfBusinessResults elements ARE the J-GAAP taxonomy, so
 * they stay jgaap — but a KeyFinancialData element is the filer's summary
 * row for the basis it reports on, and a filer reporting in a foreign
 * currency prints its 邦貨併記 series with exactly those elements. MODEC
 * (found 2026-11-08): its JPY revenue series is only
 * RevenueKeyFinancialData, calling it jgaap made every year "jgaap", and
 * the 2021 row then mixed the unaudited J-GAAP reference table (純損失
 * △50,359) into an IFRS series whose own printed figure is △41,860.
 * Unmarked KeyFinancialData elements therefore take the filing's DEI
 * standard, passed in as `deiStandard`.
 */
const standardOf = (element, deiStandard = null) =>
  explicitStandardOf(element) ?? (/KeyFinancialData$/.test(element) && deiStandard ? deiStandard : "jgaap");
const RANK = { ifrs: 3, usgaap: 2, jgaap: 1 };

const valueAt = (series, periodEnd) => {
  const y = (series.years ?? []).find((row) => row.fiscalYearEnd === periodEnd);
  return y ? (y.value ?? y.yen ?? null) : undefined;
};

/**
 * The value and printed label for one fiscal year, from the pack's series.
 *
 * `standard` matters more than it looks. A filer in the year it changed
 * standards prints BOTH tables, so the same fiscal year has an IFRS 売上収益 and
 * a J-GAAP 売上高, an IFRS 税引前利益 and a J-GAAP 経常利益, and so on. Taking
 * whichever series happened to come first per field built rows that mixed the
 * two — いすゞ's 2024/2025 rows had IFRS revenue beside J-GAAP equity, and
 * 純資産 then appeared to fall by 127 billion yen between 2025 and 2026 purely
 * because the row changed from 純資産額 (including non-controlling interests) to
 * 親会社の所有者に帰属する持分. Every figure in a row now comes from one standard.
 *
 * Within that, a printed value beats a blank: a series that covers the year
 * only with null (the overlap column of the other basis) must not shadow the
 * series that prints the number. And when no series covers the year at all,
 * the label still comes from the series the row would have followed — the
 * printed row label — with a null value.
 *
 * Revenue and net income carry their amount as `yen`, the four series added
 * later as `value`; reading only one of the two silently produced entries with
 * no revenue at all, because JSON.stringify drops undefined.
 */
function at(series, periodEnd, standard = null, deiStandard = null) {
  const all = series ?? [];
  const covering = all.filter((s) => valueAt(s, periodEnd) !== undefined);
  const preferred = standard ? covering.filter((s) => standardOf(s.element, deiStandard) === standard) : covering;
  const pool = preferred.length > 0 ? preferred : covering;
  const chosen = pool.find((s) => valueAt(s, periodEnd) !== null) ?? pool[0];
  if (chosen) {
    return { value: valueAt(chosen, periodEnd) ?? null, label: chosen.label, standard: standardOf(chosen.element, deiStandard) };
  }
  // No series covers this year: keep the printed label of the series this row
  // follows (preferred standard first), value null as printed.
  const labelSeries =
    (standard ? all.find((s) => standardOf(s.element, deiStandard) === standard) : null) ?? all[0] ?? null;
  return {
    value: null,
    label: labelSeries?.label ?? null,
    standard: labelSeries ? standardOf(labelSeries.element, deiStandard) : null,
  };
}

/**
 * The standard a fiscal year is reported on: the highest-ranked one whose top
 * line prints a value that year. A company that has moved to IFRS reports the
 * overlap years on both, and the entry follows the basis the company reports
 * on now — the same choice スズキ's researcher made and recorded. A top line
 * tagged blank for the year (ヤマハ発動機 2022 売上収益） is not a basis the
 * year is reported on; the basis that prints the number is.
 */
function standardForYear(revenueSeries, periodEnd, deiStandard = null) {
  const covering = (revenueSeries ?? []).filter((s) => valueAt(s, periodEnd) != null);
  return covering.map((s) => standardOf(s.element, deiStandard)).sort((a, b) => RANK[b] - RANK[a])[0] ?? null;
}

/**
 * Build the financials rows from extracted figures.
 * @param {any} figures evidence-pack `figures` (series per kind, plus nonConsolidated)
 * @param {{ deiStandard?: string|null, sourceId: string }} options
 * @returns {{ financials: any[], mixed: string[] }}
 */
export function financialRows(figures, { deiStandard = null, sourceId }) {
  // Fiscal years come from the revenue series: it is the one row every filing
  // carries for all five years.
  const years = [...new Set((figures.revenue ?? []).flatMap((s) => s.years.map((y) => y.fiscalYearEnd)))].sort();
  const mixed = [];
  const financials = years.map((periodEnd) => {
    const yearStandard = standardForYear(figures.revenue, periodEnd, deiStandard) ?? deiStandard;
    const revenue = at(figures.revenue, periodEnd, yearStandard, deiStandard);
    const profit = at(figures.profit, periodEnd, yearStandard, deiStandard);
    const netIncome = at(figures.netIncome, periodEnd, yearStandard, deiStandard);
    const totalAssets = at(figures.totalAssets, periodEnd, yearStandard, deiStandard);
    const netAssets = at(figures.netAssets, periodEnd, yearStandard, deiStandard);
    // Standard-specific too: a filer printing both a J-GAAP and an IFRS table
    // reports each table's own consolidation scope (東京海上HD: 51,717 vs 67,526).
    const employees = at(figures.employees, periodEnd, yearStandard, deiStandard);
    // If some figure could only be found on another basis, say so rather than
    // letting a silently mixed row through.
    for (const [name, f] of [["利益", profit], ["総資産", totalAssets], ["純資産", netAssets]]) {
      if (f.standard && f.standard !== yearStandard) mixed.push(`${periodEnd} ${name}: ${f.standard}（この年度は${yearStandard}）`);
    }
    const [y, m] = periodEnd.split("-");
    return {
      fiscalYear: `${y}年${Number(m)}月期`,
      periodEnd,
      revenue: revenue.value,
      revenueLabel: revenue.label,
      profit: profit.value,
      profitLabel: profit.label,
      netIncome: netIncome.value,
      netIncomeLabel: netIncome.label,
      totalAssets: totalAssets.value,
      totalAssetsLabel: totalAssets.label,
      netAssets: netAssets.value,
      netAssetsLabel: netAssets.label,
      employees: employees.value,
      currency: "JPY",
      accountingStandard: yearStandard,
      // A filer that publishes no consolidated statements for the current period —
      // it has no subsidiaries, or it stopped consolidating — has a 主要な経営指標等の
      // 推移 that is the parent company alone. Every other entry on the site is
      // consolidated, and the reader cannot see the difference from the figures —
      // so it is stated here, on every year, which is also what the integrity rule
      // requires (all years or none). The wording names the condition that selects
      // this series (no consolidated statements), not one of its causes.
      ...(figures.nonConsolidated
        ? {
            revenueBasis: "提出会社単体（連結財務諸表を作成していないため）",
            netIncomeBasis: "提出会社単体（連結財務諸表を作成していないため）",
          }
        : {}),
      sourceIds: [sourceId],
    };
  });
  return { financials, mixed };
}
