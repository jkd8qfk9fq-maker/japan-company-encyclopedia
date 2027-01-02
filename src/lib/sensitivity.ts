import type { YearPair } from "@/lib/company-years";
import { fit, T95, type Fit } from "@/lib/industry-outlook";

/**
 * Whether a company's own past ties its revenue to an economic indicator (JCE-470, docs/analysis-system/statistical-models.md).
 * Pure. A relation is given only when it passes four tests, and otherwise the test it failed is given instead: on years it had
 * not seen, a line fitted to every company missed by more than the company's own average did, for every indicator tried.
 */

/** Goes up when a test, the indicators, or the way a year is read changes; each change gets its line in docs/decisions.md. */
export const SENSITIVITY_MODEL = "annual-revenue-v1";

/** The indicators whose relations pass clearly more often than on shuffled years. Interest rates and real wages do not, and are not tried. */
export const SENSITIVITY_INDICATORS = [
  "usd-jpy", "us-wti-crude-oil", "japan-import-energy-prices", "japan-import-metal-prices", "japan-cpi",
  "japan-real-gdp", "us-real-gdp", "japan-private-consumption", "japan-machinery-orders",
] as const;
export type SensitivityIndicator = (typeof SENSITIVITY_INDICATORS)[number];

export const MIN_SENSITIVITY_YEARS = 10;
/** The newest years, each guessed from the years before it alone; the earliest guess has six behind it. */
const TRIALS = 4;
const MIN_BEHIND = 6;

export type Failure = { test: "years"; years: number } | { test: "interval" } | { test: "one-year"; end: string } | { test: "halves" } | { test: "unseen" };
export type Line = Fit & { se: number; low: number; high: number; p: number };
export type Sensitivity = Line & {
  from: string;
  to: string;
  /** Mean miss on the unseen years, in points of yearly growth: with the indicator, and saying the company's own average. */
  miss: number;
  averageMiss: number;
};

/** Two-sided p of Student's t with whole degrees of freedom: the finite sums of Abramowitz & Stegun 26.7.3–4. */
export function studentP(t: number, df: number): number {
  const angle = Math.atan(Math.abs(t) / Math.sqrt(df));
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const odd = df % 2 === 1;
  let [term, sum] = [odd ? cos : 1, df === 1 ? 0 : odd ? cos : 1];
  for (let k = odd ? 3 : 2; k <= df - 2; k += 2) {
    term *= ((k - 1) / k) * cos * cos;
    sum += term;
  }
  const inside = odd ? (2 / Math.PI) * (angle + sin * sum) : sin * sum;
  return Math.min(1, Math.max(0, 1 - inside));
}

/** The line with its standard error; null where nothing varies, or the points lie on it exactly and say nothing of error. */
export function lineOf(x: number[], y: number[]): Line | null {
  const f = fit(x, y);
  const critical = f && T95[f.n - 5];
  if (!f || critical === undefined || critical === null || f.r ** 2 >= 1) return null;
  const mx = x.reduce((a, v) => a + v, 0) / f.n;
  const left = x.reduce((a, v, i) => a + (y[i]! - f.intercept - f.slope * v) ** 2, 0);
  const se = Math.sqrt(left / (f.n - 2) / x.reduce((a, v) => a + (v - mx) ** 2, 0));
  return { ...f, se, low: f.slope - critical * se, high: f.slope + critical * se, p: studentP(f.slope / se, f.n - 2) };
}

const clear = (l: Line | null): l is Line => l !== null && l.low * l.high > 0;
const sameSide = (a: Fit | null, b: Fit | null) => a !== null && b !== null && Math.sign(a.slope) === Math.sign(b.slope);

/** `pairs` in order of years. */
export function sensitivity(pairs: YearPair[]): { passed: Sensitivity } | { failed: Failure } {
  const n = pairs.length;
  if (n < MIN_SENSITIVITY_YEARS) return { failed: { test: "years", years: n } };
  const [x, y] = [pairs.map((p) => p.indicator), pairs.map((p) => p.company)];
  const whole = lineOf(x, y);
  if (!clear(whole)) return { failed: { test: "interval" } };
  const without = (v: number[], at: number) => v.filter((_, i) => i !== at);
  for (const [i, pair] of pairs.entries()) {
    const rest = lineOf(without(x, i), without(y, i));
    if (!clear(rest) || !sameSide(rest, whole)) return { failed: { test: "one-year", end: pair.end } };
  }
  const half = Math.ceil(n / 2);
  if (!sameSide(fit(x.slice(0, half), y.slice(0, half)), fit(x.slice(half), y.slice(half)))) return { failed: { test: "halves" } };
  let [miss, averageMiss, tried] = [0, 0, 0];
  for (let t = Math.max(MIN_BEHIND, n - TRIALS); t < n; t++) {
    const [past, f] = [y.slice(0, t), fit(x.slice(0, t), y.slice(0, t))];
    if (!f) continue;
    miss += Math.abs(y[t]! - f.intercept - f.slope * x[t]!);
    averageMiss += Math.abs(y[t]! - past.reduce((a, v) => a + v, 0) / t);
    tried++;
  }
  if (tried === 0 || miss >= averageMiss) return { failed: { test: "unseen" } };
  return { passed: { ...whole, from: pairs[0]!.end, to: pairs.at(-1)!.end, miss: miss / tried, averageMiss: averageMiss / tried } };
}
