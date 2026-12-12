import type { AccountingStandard, FinancialRecord } from "@/types/company";

/**
 * JCE-276: the long financial history (up to ten printed years) beside the
 * existing five-year display. `financials` may now carry years older than the
 * latest filing's five-year table, added from older filings after the overlap
 * check. Every display or calculation that was written for "the five printed
 * years" must read `recentFinancials` so its meaning does not move when older
 * years arrive; only the long-history block and the change-point comparison
 * read the whole series.
 */

export const RECENT_YEARS = 5;

export function sortFinancials(records: FinancialRecord[]): FinancialRecord[] {
  return [...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
}

/** The latest five printed years, oldest first — the window every 5期 display and 5期の伸び reads. */
export function recentFinancials(records: FinancialRecord[]): FinancialRecord[] {
  return sortFinancials(records).slice(-RECENT_YEARS);
}

/** True when years older than the five-year table have been registered. */
export function hasLongHistory(records: FinancialRecord[]): boolean {
  return records.length > RECENT_YEARS;
}

export const STANDARD_NAME: Record<AccountingStandard, string> = {
  ifrs: "国際会計基準（IFRS）",
  jgaap: "日本基準",
  usgaap: "米国会計基準",
};

/** 連結 unless the record itself says 個別 (提出会社）. Older years may be 個別 where no consolidated table was printed. */
export function consolidationLabel(record: FinancialRecord): "連結" | "個別" {
  return record.consolidated === false ? "個別" : "連結";
}

export type BasisChange = {
  /** The later of the two years — the year the change first shows in. */
  fiscalYear: string;
  periodEnd: string;
  /** What changed, in reading words, e.g. 「会計基準が日本基準から国際会計基準（IFRS）に変わっています」. */
  notes: string[];
};

/**
 * Where consecutive years stop being one comparable series: a change of
 * accounting standard, of 連結/個別， or of what revenue covers. The long
 * history draws a divider and this note at each such year; differences across
 * the divider are not computed anywhere.
 */
export function basisChanges(records: FinancialRecord[]): BasisChange[] {
  const sorted = sortFinancials(records);
  const changes: BasisChange[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const before = sorted[i - 1]!;
    const record = sorted[i]!;
    const notes: string[] = [];
    if (before.accountingStandard !== record.accountingStandard) {
      notes.push(
        `会計基準が${STANDARD_NAME[before.accountingStandard]}から${STANDARD_NAME[record.accountingStandard]}に変わっています。基準をまたぐ数値は厳密には比較できません。`,
      );
    }
    if (consolidationLabel(before) !== consolidationLabel(record)) {
      notes.push(
        `${consolidationLabel(before)}から${consolidationLabel(record)}に変わっています。範囲が異なるため、そのままでは比較できません。`,
      );
    }
    if (before.revenueBasis !== record.revenueBasis) {
      notes.push(
        `売上の集計範囲が変わっています（${before.fiscalYear}：${before.revenueBasis ?? "範囲の注記なし"}／${record.fiscalYear}：${record.revenueBasis ?? "範囲の注記なし"}）。範囲をまたぐ売上はそのままでは比較できません。`,
      );
    }
    if (notes.length > 0) changes.push({ fiscalYear: record.fiscalYear, periodEnd: record.periodEnd, notes });
  }
  return changes;
}

/**
 * Whether two years can be read as one series for a difference: same standard,
 * same 連結/個別， and — for revenue, net income and ratios built from them —
 * the same revenue scope. The one comparability rule (JCE-047) extended to
 * the long history.
 */
export function comparableYears(a: FinancialRecord, b: FinancialRecord, scopeBound: boolean): boolean {
  if (a.accountingStandard !== b.accountingStandard) return false;
  if (consolidationLabel(a) !== consolidationLabel(b)) return false;
  if (scopeBound && a.revenueBasis !== b.revenueBasis) return false;
  return true;
}
