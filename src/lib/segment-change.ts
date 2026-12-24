import type { Company, FinancialRecord } from "@/types/company";

/**
 * The two years of the segment note, side by side (JCE-205): for each business present in both years of the
 * one filing's segment note (the current column and the prior-year column transcribed in JCE-097), the printed
 * amounts and each year's share of that year's segment total — and how the share moved, in points. Shares are
 * computed on the page from printed figures of one filing, like the JCE-038 ratios: labelled 計算値, never
 * stored. The latest year's segment margin (the note's printed profit over the note's printed sales, the A4
 * base) rides along where the note prints segment profit.
 *
 * The display conditions are the analysis layer's (A3, JCE-097): the segment block's two years must be the
 * financial records' own newest pair, under one accounting standard and one revenue scope, at least twelve
 * months apart, with at least two businesses in both years and a positive total in each. A company that fails
 * any of them gets nothing here — never an approximation, never a partial table. The prior year's segment
 * profit is not registered anywhere, so no margin change is computed: what is not there is not shown.
 */

export type SegmentChangeRow = {
  businessId: string;
  name: string;
  currentAmount: number;
  previousAmount: number;
  /** This business's share of the year's segment total (計算値). */
  currentShare: number;
  previousShare: number;
  /** currentShare − previousShare, as a fraction (0.01 = 1 point). */
  shareChange: number;
  /** Latest year only: the note's segment profit over the note's segment sales (計算値). Null where the
   * note prints no segment profit for this business, or the business is the residual その他 (A4's rule:
   * not a business a reader can name). */
  margin: number | null;
};

export type SegmentChange = {
  label: string;
  currentFiscalYear: string;
  previousFiscalYear: string;
  rows: SegmentChangeRow[];
  currentTotal: number;
  previousTotal: number;
  /** Businesses present in only one of the two years: counted in the totals, absent from the rows. */
  oneSided: number;
  /** The filer's own name for the segment profit measure (営業利益, 経常利益, …), when any row carries a margin. */
  profitLabel: string | null;
  sourceIds: string[];
};

const byPeriod = (records: FinancialRecord[]): FinancialRecord[] => [...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));

/** A fiscal period shorter than twelve months cannot carry a year-on-year change (JCE-096's proxy). */
const SHORT_PERIOD_DAYS = 340;

export function segmentChange(company: Company): SegmentChange | null {
  const seg = company.segmentRevenue;
  if (!seg?.previous) return null;

  const records = byPeriod(company.financials);
  const latest = records.at(-1);
  const prev = records.at(-2);
  if (!latest || !prev) return null;
  // The segment years must be the records' own pair, as in A3: a block left behind by a refresh, or a pair
  // the comparability rules reject, proves nothing about the change between the two printed years.
  if (latest.periodEnd !== seg.periodEnd || prev.periodEnd !== seg.previous.periodEnd) return null;
  if (prev.accountingStandard !== latest.accountingStandard) return null;
  if (prev.revenueBasis !== latest.revenueBasis) return null;
  if (Date.parse(latest.periodEnd) - Date.parse(prev.periodEnd) < SHORT_PERIOD_DAYS * 86_400_000) return null;

  const currentTotal = seg.items.reduce((a, i) => a + i.amount, 0);
  const previousTotal = seg.previous.items.reduce((a, i) => a + i.amount, 0);
  if (currentTotal <= 0 || previousTotal <= 0) return null;

  const businessById = new Map(company.businesses.map((b) => [b.id, b]));
  const collectNames = (bs: Company["businesses"]) => bs.forEach((b) => { if (!businessById.has(b.id)) businessById.set(b.id, b); if (b.children) collectNames(b.children); });
  collectNames(company.businesses);

  const profitById = new Map((seg.profit?.items ?? []).map((p) => [p.businessId, p]));
  const previousById = new Map(seg.previous.items.map((i) => [i.businessId, i.amount]));
  const currentIds = new Set(seg.items.map((i) => i.businessId));

  const rows: SegmentChangeRow[] = [];
  for (const item of seg.items) {
    const before = previousById.get(item.businessId);
    if (before === undefined) continue;
    const business = businessById.get(item.businessId);
    const name = business?.shortName ?? business?.name ?? item.businessId;
    const profit = profitById.get(item.businessId);
    const isResidual = business !== undefined && business.name.normalize("NFKC").trim() === "その他";
    rows.push({
      businessId: item.businessId,
      name,
      currentAmount: item.amount,
      previousAmount: before,
      currentShare: item.amount / currentTotal,
      previousShare: before / previousTotal,
      shareChange: item.amount / currentTotal - before / previousTotal,
      margin: profit && !isResidual && profit.sales > 0 ? profit.profit / profit.sales : null,
    });
  }
  if (rows.length < 2) return null;
  rows.sort((a, b) => b.currentAmount - a.currentAmount);

  const oneSided = seg.items.filter((i) => !previousById.has(i.businessId)).length + seg.previous.items.filter((i) => !currentIds.has(i.businessId)).length;

  return {
    label: seg.label,
    currentFiscalYear: seg.fiscalYear,
    previousFiscalYear: seg.previous.fiscalYear,
    rows,
    currentTotal,
    previousTotal,
    oneSided,
    profitLabel: rows.some((r) => r.margin !== null) ? (seg.profit?.label ?? null) : null,
    sourceIds: seg.sourceIds,
  };
}

/** One bar of a bridge: a total standing on zero, or a step from the running sum to the next (JCE-360). */
export type BridgeBar = { key: string; name: string; nameEn?: string; kind: "total" | "step"; from: number; to: number; value: number };

/**
 * The segment total of the prior year, each business's change, and the total of the newest year. The steps are the
 * printed differences, so they close on the total without a remainder; businesses printed in one year only are one step.
 */
export function salesBridge(change: SegmentChange): BridgeBar[] {
  const bars: BridgeBar[] = [total("previous", change.previousFiscalYear, change.previousTotal)];
  let at = change.previousTotal;
  const steps = change.rows.map((r) => ({ key: r.businessId, name: r.name, value: r.currentAmount - r.previousAmount }));
  const rest = change.currentTotal - change.previousTotal - steps.reduce((a, s) => a + s.value, 0);
  steps.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  for (const s of steps) bars.push(step(s.key, s.name, at, (at += s.value)));
  if (change.oneSided > 0) bars.push(step("one-sided", "片方の年度だけにある事業", at, (at += rest), "Businesses in one year only"));
  return [...bars, total("current", change.currentFiscalYear, change.currentTotal)];
}

/**
 * The segment note's operating profit by business, and the consolidated income statement's own 営業利益 of the same year.
 * What lies between is one computed step, never named as a cause: the note's adjustments are not registered. Null unless the
 * note's measure is 営業利益 itself — a 経常利益 note does not add up to operating income.
 */
export function profitBridge(company: Company): BridgeBar[] | null {
  const seg = company.segmentRevenue;
  const profit = seg?.profit;
  if (!seg || profit?.label !== "営業利益" || profit.items.length < 2) return null;
  const consolidated = company.financialStatements?.find((y) => y.periodEnd === seg.periodEnd)?.incomeStatement.find((l) => l.role === "operating-income");
  if (!consolidated) return null;
  const names = new Map<string, string>();
  const walk = (bs: Company["businesses"]) => bs.forEach((b) => { names.set(b.id, b.shortName ?? b.name); walk(b.children ?? []); });
  walk(company.businesses);
  let at = 0;
  const bars = [...profit.items].sort((a, b) => b.profit - a.profit).map((i) => step(i.businessId, names.get(i.businessId) ?? i.businessId, at, (at += i.profit)));
  if (consolidated.amount !== at) bars.push(step("difference", "事業の合計と連結の差", at, consolidated.amount, "Gap between businesses and group"));
  return [...bars, total("consolidated", consolidated.amount < 0 ? "連結の営業損失" : "連結の営業利益", consolidated.amount, consolidated.amount < 0 ? "Consolidated operating loss" : "Consolidated operating income")];
}

const total = (key: string, name: string, value: number, nameEn?: string): BridgeBar => ({ key, name, nameEn, kind: "total", from: 0, to: value, value });
const step = (key: string, name: string, from: number, to: number, nameEn?: string): BridgeBar => ({ key, name, nameEn, kind: "step", from, to, value: to - from });
