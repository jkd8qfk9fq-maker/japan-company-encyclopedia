import { isDifference, pearson, shiftMonths, yearAverage, type Series } from "@/lib/series-math";

/**
 * The arithmetic of 産業の見通し (JCE-449). Pure. What keeps an estimate honest is decided here, not in the page:
 * every past year is estimated only from the years before it, with the indicators as far as they would have been
 * published at the same time of year, and the range around the next year is the size of those past misses.
 */
export type YearValue = { month: string; value: number; companies: number };
export type Reading = { id: string; series: Series };

/** The last month a series covers: a quarterly point is dated by its quarter's first month. */
export const lastMonth = (s: Series) => shiftMonths(s.points.at(-1)!.date, s.frequency === "quarterly" ? 2 : 0).slice(0, 7);
const monthsBetween = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5)) - Number(from.slice(5));
const back = (month: string, n: number) => shiftMonths(`${month}-01`, -n).slice(0, 7);

/**
 * The change of the twelve-month average, over the twelve months ending `lag` months before `month`: percent, or a
 * difference for a rate, a DI or a balance. Null where a period is missing.
 */
export function yearChange(s: Series, month: string, lag: number): number | null {
  const end = back(month, lag);
  const [now, before] = [yearAverage(s, end), yearAverage(s, back(end, 12))];
  if (now === null || before === null) return null;
  return isDifference(s) ? now - before : (now / before - 1) * 100;
}

/** How long before the closing of `target` a series stops today. Every past year is read with the same gap. */
export const gapTo = (s: Series, target: string) => Math.max(0, monthsBetween(lastMonth(s), target));

export type Fit = { slope: number; intercept: number; r: number; n: number };
export function fit(x: number[], y: number[]): Fit | null {
  const r = pearson(x, y);
  if (r === null) return null;
  const n = x.length;
  const [mx, my] = [x.reduce((a, v) => a + v, 0) / n, y.reduce((a, v) => a + v, 0) / n];
  const slope = x.reduce((a, v, i) => a + (v - mx) * (y[i]! - my), 0) / x.reduce((a, v) => a + (v - mx) ** 2, 0);
  return { slope, intercept: my - slope * mx, r, n };
}

/** Years an estimate must have behind it, and past years it must have been tried on. */
export const MIN_TRAIN = 7;
export const MIN_TESTS = 5;

/** One indicator's change beside each year, in the order of `months`; `next` is the change already published for the year ahead. */
export type Regressor = { id: string; gap: number; changes: number[]; next: number };
export function regressors(readings: Reading[], months: string[], target: string): Regressor[] {
  return readings.flatMap(({ id, series }) => {
    const gap = gapTo(series, target);
    const changes = months.map((m) => yearChange(series, m, gap));
    const next = yearChange(series, target, gap);
    return changes.some((c) => c === null) || next === null ? [] : [{ id, gap, changes: changes as number[], next }];
  });
}

/** The same indicators, cut to the years one industry has. */
export function forMonths<R extends { changes: number[] }>(x: R[], months: string[], wanted: string[]): R[] {
  const at = wanted.map((m) => months.indexOf(m));
  return x.map((r) => ({ ...r, changes: at.map((i) => r.changes[i]!) }));
}

const mean = (v: number[]) => v.reduce((a, x) => a + x, 0) / v.length;

/**
 * Year `i` (or the one after the last), knowing only the years before it. Each indicator gives its own estimate from a
 * straight line through those years, and the estimate is the plain average of them all: choosing the one indicator
 * that fitted the past best was tried on the same years and missed by more.
 */
export function estimate(values: number[], x: Regressor[], i: number): { value: number; average: number; parts: { id: string; push: number }[] } {
  const past = values.slice(0, i);
  const average = mean(past);
  const says = x.flatMap((r) => {
    const f = fit(r.changes.slice(0, i), past);
    return f ? [{ id: r.id, says: f.intercept + f.slope * (i < values.length ? r.changes[i]! : r.next) }] : [];
  });
  if (says.length === 0) return { value: average, average, parts: [] };
  return { value: mean(says.map((s) => s.says)), average, parts: says.map((s) => ({ id: s.id, push: s.says - average })) };
}

export type Test = { month: string; actual: number; estimate: number; average: number };
export type Outlook = {
  tests: Test[];
  /** Mean absolute miss of the estimate, and of simply saying the average of the years before. */
  miss: number;
  averageMiss: number;
  worst: number;
  /** Whether the indicators helped on the past years. Where they did not, `next` is the plain average. */
  helped: boolean;
  next: number;
  parts: { id: string; push: number }[];
};

/**
 * `trusted` is whether the indicators helped over all industries together: with a handful of past years each, some
 * industry will look helped by chance alone (利益率 is such a case, and there every industry gets the plain average).
 */
export function outlook(years: YearValue[], x: Regressor[], trusted = true): Outlook | null {
  const values = years.map((y) => y.value);
  if (x.length === 0 || values.length < MIN_TRAIN + MIN_TESTS) return null;
  const tests = years.slice(MIN_TRAIN).map((y, k) => {
    const e = estimate(values, x, MIN_TRAIN + k);
    return { month: y.month, actual: y.value, estimate: e.value, average: e.average };
  });
  const miss = mean(tests.map((t) => Math.abs(t.actual - t.estimate)));
  const averageMiss = mean(tests.map((t) => Math.abs(t.actual - t.average)));
  const helped = trusted && miss < averageMiss;
  const next = estimate(values, x, values.length);
  return {
    tests, miss, averageMiss, helped,
    worst: Math.max(...tests.map((t) => Math.abs(t.actual - (helped ? t.estimate : t.average)))),
    next: helped ? next.value : next.average,
    parts: [...next.parts].sort((a, b) => Math.abs(b.push) - Math.abs(a.push)),
  };
}

/** Two-sided 95% points of Student's t, by degrees of freedom from 3. */
export const T95 = [3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086];

export type Relation = Fit & { /** 95% interval of the slope. */ low: number; high: number };
export function relation(x: number[], y: number[]): Relation | null {
  const f = fit(x, y);
  if (!f || f.n < 5) return null;
  const mx = mean(x);
  const left = x.reduce((a, v, i) => a + (y[i]! - f.intercept - f.slope * v) ** 2, 0);
  const half = (T95[f.n - 5] ?? 1.96) * Math.sqrt(left / (f.n - 2) / x.reduce((a, v) => a + (v - mx) ** 2, 0));
  return { ...f, low: f.slope - half, high: f.slope + half };
}

/**
 * The past years whose twelve months looked most like the ones now being published: the distance over every indicator,
 * each measured against its own usual spread so that no unit counts for more.
 */
export function similarYears(months: string[], x: Regressor[]): { month: string; distance: number }[] {
  const usable = x.flatMap((r) => {
    const m = mean(r.changes);
    const sd = Math.sqrt(mean(r.changes.map((c) => (c - m) ** 2)));
    return sd > 0 ? [{ r, sd }] : [];
  });
  if (usable.length === 0) return [];
  return months.map((month, i) => ({ month, distance: Math.sqrt(mean(usable.map(({ r, sd }) => ((r.changes[i]! - r.next) / sd) ** 2))) })).sort((a, b) => a.distance - b.distance);
}

export const usualMiss = (o: Outlook) => (o.helped ? o.miss : o.averageMiss);

/** Whether the estimates missed by less than the plain average, over every industry's past years together. */
export function helpedOverall(all: Outlook[]): boolean {
  return all.reduce((a, o) => a + o.miss - o.averageMiss, 0) < 0;
}
