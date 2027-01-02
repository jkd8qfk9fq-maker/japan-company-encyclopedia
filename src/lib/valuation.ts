/**
 * 事業価値の試算 (JCE-472, docs/analysis-system/web-ui-specification.md). Pure, and run in the browser on the reader's own
 * assumptions: this site never fills in a discount rate or a terminal growth rate, and stops at the value of the business
 * — nothing per share, nothing beside a share price (invariant 4).
 */

/** Goes up when the arithmetic below changes; each change gets its line in docs/decisions.md. */
export const VALUATION_MODEL = "dcf-5y-v1";
export const YEARS = 5;

/** Every rate as a share: 0.05 is 5%. `null` is a blank field, and a blank is never read as zero. */
export type Assumptions = {
  growth: number | null;
  margin: number | null;
  tax: number | null;
  /** Shares of revenue, a year. */
  depreciation: number | null;
  capex: number | null;
  /** Working capital held for each yen of revenue: what grows with revenue has to be paid for. */
  workingCapital: number | null;
  discount: number | null;
  terminal: number | null;
};
export type AssumptionKey = keyof Assumptions;
export const ASSUMPTION_KEYS: AssumptionKey[] = ["growth", "margin", "tax", "depreciation", "capex", "workingCapital", "discount", "terminal"];

export type ForecastYear = { revenue: number; operatingProfit: number; afterTax: number; depreciation: number; capex: number; workingCapital: number; cashFlow: number; present: number };
export type Valuation = { years: ForecastYear[]; explicit: number; /** Present value of everything after the last year. */ terminal: number; value: number };
export type Refusal = { missing: AssumptionKey[] } | { refused: "rate" | "terminal-flow" };

function year(before: number, growth: number, a: Record<AssumptionKey, number>): Omit<ForecastYear, "present"> {
  const revenue = before * (1 + growth);
  const operatingProfit = revenue * a.margin;
  // A loss is not given a tax refund: whether one can be used is not something the filing tells.
  const afterTax = operatingProfit - Math.max(0, operatingProfit) * a.tax;
  const [depreciation, capex, workingCapital] = [revenue * a.depreciation, revenue * a.capex, (revenue - before) * a.workingCapital];
  return { revenue, operatingProfit, afterTax, depreciation, capex, workingCapital, cashFlow: afterTax + depreciation - capex - workingCapital };
}

export function valuation(revenue: number, assumptions: Assumptions): Valuation | Refusal {
  const missing = ASSUMPTION_KEYS.filter((k) => assumptions[k] === null || !Number.isFinite(assumptions[k]));
  if (missing.length > 0) return { missing };
  const a = assumptions as Record<AssumptionKey, number>;
  if (a.discount <= a.terminal || a.discount <= 0) return { refused: "rate" };
  const years: ForecastYear[] = [];
  for (let n = 1; n <= YEARS; n++) {
    const y = year(years.at(-1)?.revenue ?? revenue, a.growth, a);
    years.push({ ...y, present: y.cashFlow / (1 + a.discount) ** n });
  }
  // The year after the last is drawn up at the terminal growth, so that working capital grows only as fast as that.
  const after = year(years.at(-1)!.revenue, a.terminal, a).cashFlow;
  if (after <= 0) return { refused: "terminal-flow" };
  const explicit = years.reduce((s, y) => s + y.present, 0);
  const terminal = after / (a.discount - a.terminal) / (1 + a.discount) ** YEARS;
  return { years, explicit, terminal, value: explicit + terminal };
}

/** The reader's own cost of capital: nothing here but the weighted average of what they typed. */
export function weightedCost(equityCost: number | null, equityShare: number | null, debtCost: number | null): number | null {
  if (equityCost === null || equityShare === null || equityShare < 0 || equityShare > 1) return null;
  if (equityShare === 1) return equityCost;
  return debtCost === null ? null : equityCost * equityShare + debtCost * (1 - equityShare);
}

/** "5.2", "５．２", "-3" or "▲3" typed as percent, to a share; null where it is blank or not a number. */
export function readPercent(text: string): number | null {
  const plain = text.normalize("NFKC").replace(/[,%\s]/g, "").replace(/^[▲△−]/, "-");
  return /^-?\d+(\.\d*)?$|^-?\.\d+$/.test(plain) ? Number(plain) / 100 : null;
}

export const CASES = ["high", "base", "low"] as const;
export type Case = (typeof CASES)[number];

/** Why a company has no starting points at all. */
export type NoBasis = "financial" | "years" | "basis" | "rows";

/** What a company's own printed years give as starting points. */
export type ValuationBasis = {
  fiscalYear: string;
  revenue: number;
  /** The printed years the ranges come from, oldest first. */
  years: { fiscalYear: string; growth: number | null; margin: number }[];
  growth: Record<Case, number>;
  margin: Record<Case, number>;
  /** Null where the filing’s rows do not give it: the field starts blank and the reader fills it in. */
  tax: number | null;
  depreciation: number | null;
  capex: number | null;
  workingCapital: number | null;
  debtCost: number | null;
  roic: number | null;
};
