import type { FinancialRecord } from "@/types/company";

/**
 * One earlier year against the latest, from the printed five-year records (JCE-205): the two printed values,
 * their difference, and the change between them — every derived figure a 計算値 computed here, never stored.
 * The rows are the report's printed lines (revenue, the profit line, net income, total assets, net assets,
 * employees) plus the two ratios the report layer already computes from one year's printed figures
 * (純利益率 = net income ÷ revenue, 自己資本比率 = net assets ÷ total assets).
 *
 * A difference is computed only where the two years can be read as one series, under the free summary's
 * comparability rule (financialSummary): the same accounting standard, and — for revenue, net income and
 * the margin built from them — the same revenue scope (`revenueBasis`). Where the rule fails, the two
 * printed values still stand side by side and the difference is left out, with the reason kept on the row.
 * A change rate needs a positive base; a ratio's change is stated in points, not percent.
 */

export type PeriodChangeRow = {
  key: string;
  /** The latest filing's own wording for the line. */
  label: string;
  kind: "yen" | "people" | "ratio";
  baseValue: number | null;
  latestValue: number | null;
  /** latestValue − baseValue, or null where the two years are not comparable or a value is missing. */
  diff: number | null;
  /** latestValue ÷ baseValue − 1 (yen rows only), or null under the same conditions or a non-positive base. */
  changeRate: number | null;
};

export type PeriodComparison = {
  baseFiscalYear: string;
  basePeriodEnd: string;
  latestFiscalYear: string;
  /** How many periods before the latest the base year is (1 = the year right before). */
  periodsBack: number;
  rows: PeriodChangeRow[];
};

const byPeriod = (records: FinancialRecord[]): FinancialRecord[] => [...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));

type LineDef = {
  key: string;
  label: (r: FinancialRecord) => string | null;
  pick: (r: FinancialRecord) => number | null;
  kind: PeriodChangeRow["kind"];
  /** Revenue-scope changes break this line's comparability (the financialSummary rule). */
  scopeBound: boolean;
};

const LINES: LineDef[] = [
  { key: "revenue", label: (r) => r.revenueLabel, pick: (r) => r.revenue, kind: "yen", scopeBound: true },
  { key: "profit", label: (r) => r.profitLabel, pick: (r) => r.profit, kind: "yen", scopeBound: false },
  { key: "netIncome", label: (r) => r.netIncomeLabel, pick: (r) => r.netIncome, kind: "yen", scopeBound: true },
  { key: "totalAssets", label: (r) => r.totalAssetsLabel ?? "総資産", pick: (r) => r.totalAssets, kind: "yen", scopeBound: false },
  { key: "netAssets", label: (r) => r.netAssetsLabel ?? "純資産", pick: (r) => r.netAssets, kind: "yen", scopeBound: false },
  { key: "employees", label: () => "従業員数（連結）", pick: (r) => r.employees, kind: "people", scopeBound: false },
];

const ratio = (num: number | null, den: number | null): number | null => (num === null || den === null || den <= 0 ? null : num / den);

/** Every earlier year of the series against the latest, newest base first. Empty under three records:
 * with two, the year-on-year figures of the first chapter already say what there is to say. */
export function periodComparisons(records: FinancialRecord[]): PeriodComparison[] {
  const sorted = byPeriod(records);
  const latest = sorted.at(-1);
  if (!latest || sorted.length < 3) return [];
  const sameStandard = (r: FinancialRecord) => r.accountingStandard === latest.accountingStandard;
  const sameScope = (r: FinancialRecord) => r.revenueBasis === latest.revenueBasis;

  return sorted.slice(0, -1).map((base, j) => {
    const rows: PeriodChangeRow[] = [];
    for (const line of LINES) {
      const label = line.label(latest) ?? line.label(base);
      const baseValue = line.pick(base);
      const latestValue = line.pick(latest);
      if (label === null || (baseValue === null && latestValue === null)) continue;
      const comparable = sameStandard(base) && (!line.scopeBound || sameScope(base));
      const diff = comparable && baseValue !== null && latestValue !== null ? latestValue - baseValue : null;
      rows.push({
        key: line.key,
        label,
        kind: line.kind,
        baseValue,
        latestValue,
        diff,
        changeRate: diff !== null && line.kind === "yen" && baseValue !== null && baseValue > 0 ? latestValue! / baseValue - 1 : null,
      });
    }
    const ratioRow = (key: string, label: string, pick: (r: FinancialRecord) => number | null, scopeBound: boolean): PeriodChangeRow => {
      const baseValue = pick(base);
      const latestValue = pick(latest);
      const comparable = sameStandard(base) && (!scopeBound || sameScope(base));
      return {
        key,
        label,
        kind: "ratio",
        baseValue,
        latestValue,
        diff: comparable && baseValue !== null && latestValue !== null ? latestValue - baseValue : null,
        changeRate: null,
      };
    };
    // Sony's case (netIncomeBasis): where what net income covers differs from what revenue covers, the two
    // cannot be read as a margin for that year — the report layer's own rule (report-metrics), applied per year.
    const margin = (r: FinancialRecord) =>
      r.netIncomeBasis === undefined || r.netIncomeBasis === r.revenueBasis ? ratio(r.netIncome, r.revenue) : null;
    rows.push(ratioRow("netMargin", "純利益率", margin, true));
    rows.push(ratioRow("equityRatio", "自己資本比率", (r) => ratio(r.netAssets, r.totalAssets), false));
    return {
      baseFiscalYear: base.fiscalYear,
      basePeriodEnd: base.periodEnd,
      latestFiscalYear: latest.fiscalYear,
      periodsBack: sorted.length - 1 - j,
      rows: rows.filter((r) => r.baseValue !== null || r.latestValue !== null),
    };
  }).reverse();
}
