/**
 * The arithmetic of 「指標を比べる」 (JCE-394). Pure functions the browser runs; every rule that keeps a comparison honest
 * lives here, not in the page: a period without its counterpart is left out, a coefficient is not given on too few
 * observations, and the lag found in one half of the time is read again in the other half.
 */
export type Point = { date: string; value: number };
export type Frequency = "monthly" | "quarterly";
export type Series = { frequency: Frequency; unit: string; points: Point[] };

export const TRANSFORMS = ["level", "yoy", "step", "average3", "average6", "average12", "index", "zscore"] as const;
export type Transform = (typeof TRANSFORMS)[number];

const stepOf = (f: Frequency) => (f === "monthly" ? 1 : 3);
export function shiftMonths(date: string, months: number): string {
  const total = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

/** A rate, a DI or a balance moves by a difference; dividing it would call 0.5% → 1.0% a doubling. */
export const isDifference = (s: Series): boolean => /％|%|ポイント|^倍/.test(s.unit) || s.points.some((p) => p.value <= 0);

export function transform(s: Series, kind: Transform): Point[] {
  const at = new Map(s.points.map((p) => [p.date, p.value]));
  const step = stepOf(s.frequency);
  const against = (months: number) =>
    s.points.flatMap((p) => {
      const before = at.get(shiftMonths(p.date, -months));
      return before === undefined ? [] : [{ date: p.date, value: isDifference(s) ? p.value - before : (p.value / before - 1) * 100 }];
    });
  // The span is in months, so three means one quarter for a quarterly series; an average needs every period inside it.
  const averaged = (months: number) => {
    const count = Math.max(1, months / step);
    return s.points.flatMap((p) => {
      const values = Array.from({ length: count }, (_, i) => at.get(shiftMonths(p.date, -i * step)));
      return values.some((v) => v === undefined) ? [] : [{ date: p.date, value: values.reduce<number>((a, v) => a + v!, 0) / count }];
    });
  };
  if (kind === "yoy") return against(12);
  if (kind === "step") return against(step);
  if (kind === "average3") return averaged(3);
  if (kind === "average6") return averaged(6);
  if (kind === "average12") return averaged(12);
  if (kind === "index") {
    const base = s.points[0]?.value;
    return base === undefined || isDifference(s) ? [] : s.points.map((p) => ({ date: p.date, value: (p.value / base) * 100 }));
  }
  if (kind === "zscore") {
    const values = s.points.map((p) => p.value);
    const mean = values.reduce((a, v) => a + v, 0) / values.length;
    const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (values.length - 1));
    return sd > 0 ? s.points.map((p) => ({ date: p.date, value: (p.value - mean) / sd })) : [];
  }
  return s.points;
}

/** Three months averaged into their quarter; a quarter without all three is left out. */
export function toQuarters(points: Point[]): Point[] {
  const at = new Map(points.map((p) => [p.date, p.value]));
  return points
    .filter((p) => (Number(p.date.slice(5, 7)) - 1) % 3 === 0)
    .flatMap((p) => {
      const values = [0, 1, 2].map((i) => at.get(shiftMonths(p.date, i)));
      return values.some((v) => v === undefined) ? [] : [{ date: p.date, value: values.reduce<number>((a, v) => a + v!, 0) / 3 }];
    });
}

export type Pair = { date: string; a: number; b: number };

/** `lag` in months: a's value at a date beside b's value `lag` months later. */
export function pairsOf(a: Point[], b: Point[], lag = 0): Pair[] {
  const later = new Map(b.map((p) => [p.date, p.value]));
  return a.flatMap((p) => {
    const value = later.get(shiftMonths(p.date, lag));
    return value === undefined ? [] : [{ date: p.date, a: p.value, b: value }];
  });
}

export function pearson(x: number[], y: number[]): number | null {
  const n = x.length;
  if (n < 3) return null;
  const [mx, my] = [x.reduce((s, v) => s + v, 0) / n, y.reduce((s, v) => s + v, 0) / n];
  let [xy, xx, yy] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    xy += (x[i]! - mx) * (y[i]! - my);
    xx += (x[i]! - mx) ** 2;
    yy += (y[i]! - my) ** 2;
  }
  return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : null;
}

/** Below these, no coefficient is given: 観測数が足りない. */
export const MIN_PAIRS: Record<Frequency, number> = { monthly: 36, quarterly: 20 };

export type Correlation = {
  r: number;
  n: number;
  /** How many independent observations the series are worth: neighbouring months resemble each other. */
  effective: number;
  /** Approximate 95% interval on the effective number; null when that number is too small for one. */
  low: number | null;
  high: number | null;
};

/** Pearson's r with an interval that discounts serial correlation (Bartlett, first order), or null on too few pairs. */
export function correlate(pairs: Pair[], minimum: number): Correlation | null {
  if (pairs.length < minimum) return null;
  const [x, y] = [pairs.map((p) => p.a), pairs.map((p) => p.b)];
  const r = pearson(x, y);
  if (r === null) return null;
  const n = pairs.length;
  const persistence = Math.max(0, (pearson(x.slice(1), x.slice(0, -1)) ?? 0) * (pearson(y.slice(1), y.slice(0, -1)) ?? 0));
  const effective = Math.max(1, Math.round((n * (1 - persistence)) / (1 + persistence)));
  if (effective < 6) return { r, n, effective, low: null, high: null };
  const z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r)));
  const half = 1.96 / Math.sqrt(effective - 3);
  return { r, n, effective, low: Math.tanh(z - half), high: Math.tanh(z + half) };
}

export type LagResult = { lag: number; r: number; n: number };
export type LagScan = {
  all: LagResult[];
  /** The lag with the largest |r| in the earlier half, and what that same lag gives in the later half. */
  chosen: { lag: number; earlier: number; later: number; split: string } | null;
};

/**
 * Trying 25 lags finds a strong one by chance. So the lag is picked on the earlier half of the dates only, and the
 * later half, which had no say in it, shows whether it held.
 */
export function scanLags(a: Point[], b: Point[], frequency: Frequency, reach = 12): LagScan {
  const step = stepOf(frequency);
  const minimum = MIN_PAIRS[frequency];
  const lags = Array.from({ length: (2 * reach) / step + 1 }, (_, i) => -reach + i * step);
  const paired = lags.map((lag) => ({ lag, pairs: pairsOf(a, b, lag) }));
  const all = paired.flatMap(({ lag, pairs }) => {
    const r = pairs.length >= minimum ? pearson(pairs.map((p) => p.a), pairs.map((p) => p.b)) : null;
    return r === null ? [] : [{ lag, r, n: pairs.length }];
  });
  const dates = pairsOf(a, b).map((p) => p.date);
  const split = dates[Math.floor(dates.length / 2)];
  if (!split) return { all, chosen: null };
  const half = Math.floor(minimum / 2);
  const on = (pairs: Pair[]) => (pairs.length >= half ? pearson(pairs.map((p) => p.a), pairs.map((p) => p.b)) : null);
  // Both halves must stand clear of each other: a pair belongs to a half by the later of its two dates.
  const end = (p: Pair, lag: number) => (lag > 0 ? shiftMonths(p.date, lag) : p.date);
  const start = (p: Pair, lag: number) => (lag < 0 ? shiftMonths(p.date, lag) : p.date);
  const halves = paired.flatMap(({ lag, pairs }) => {
    const [earlier, later] = [on(pairs.filter((p) => end(p, lag) < split)), on(pairs.filter((p) => start(p, lag) >= split))];
    return earlier === null || later === null ? [] : [{ lag, earlier, later, split }];
  });
  const chosen = halves.reduce<LagScan["chosen"]>((best, h) => (best === null || Math.abs(h.earlier) > Math.abs(best.earlier) ? h : best), null);
  return { all, chosen };
}

/** The coefficient over a moving window, dated by the window's last period. */
export function rolling(pairs: Pair[], window: number): Point[] {
  return pairs.slice(window - 1).flatMap((last, i) => {
    const part = pairs.slice(i, i + window);
    const r = pearson(part.map((p) => p.a), part.map((p) => p.b));
    return r === null ? [] : [{ date: last.date, value: r }];
  });
}

/** Average over the twelve months to and including `month` (YYYY-MM); null unless every period of the year is there. */
export function yearAverage(s: Series, month: string): number | null {
  const needed = 12 / stepOf(s.frequency);
  const after = shiftMonths(`${month}-01`, -12);
  const inside = s.points.filter((p) => p.date > after && p.date <= `${month}-01`);
  return inside.length === needed ? inside.reduce((a, p) => a + p.value, 0) / needed : null;
}

/** What travels to the browser: a start and a run of values, null where the publisher skipped a period. A date per value would be five times the size. */
export type Packed = { from: string; values: (number | null)[] };

export function pack(points: Point[], frequency: Frequency): Packed {
  const at = new Map(points.map((p) => [p.date, p.value]));
  const values: (number | null)[] = [];
  const last = points.at(-1)!.date;
  for (let d = points[0]!.date; d <= last; d = shiftMonths(d, stepOf(frequency))) values.push(at.get(d) ?? null);
  return { from: points[0]!.date, values };
}

export const unpack = ({ from, values }: Packed, frequency: Frequency): Point[] =>
  values.flatMap((value, i) => (value === null ? [] : [{ date: shiftMonths(from, i * stepOf(frequency)), value }]));

/** Least squares, b on a: the average change in b for one unit of a over these observations, and the share of b's variance it goes with. */
export type Line = { slope: number; intercept: number; r2: number; n: number };

export function regress(pairs: Pair[]): Line | null {
  const r = pearson(pairs.map((p) => p.a), pairs.map((p) => p.b));
  if (r === null) return null;
  const n = pairs.length;
  const [ma, mb] = [pairs.reduce((s, p) => s + p.a, 0) / n, pairs.reduce((s, p) => s + p.b, 0) / n];
  const slope = pairs.reduce((s, p) => s + (p.a - ma) * (p.b - mb), 0) / pairs.reduce((s, p) => s + (p.a - ma) ** 2, 0);
  return { slope, intercept: mb - slope * ma, r2: r * r, n };
}

export type Plane = { first: number; second: number; r2: number; n: number; between: number };

/** Two explanatory series at once; null where they move so alike that their parts cannot be told from each other. */
export function regressTwo(rows: { x: number; z: number; y: number }[]): Plane | null {
  const [x, z, y] = [rows.map((r) => r.x), rows.map((r) => r.z), rows.map((r) => r.y)];
  const [xz, xy, zy] = [pearson(x, z), pearson(x, y), pearson(z, y)];
  if (xz === null || xy === null || zy === null || Math.abs(xz) > 0.95) return null;
  const spread = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0)); };
  const [bx, bz] = [(xy - xz * zy) / (1 - xz * xz), (zy - xz * xy) / (1 - xz * xz)];
  return { first: (bx * spread(y)) / spread(x), second: (bz * spread(y)) / spread(z), r2: bx * xy + bz * zy, n: rows.length, between: xz };
}

export type MeanShift = { at: string; before: number; after: number };

/** The one date that splits the run into the two halves whose averages explain most of it; each side keeps `room` periods. */
export function meanShift(points: Point[], room: number): MeanShift | null {
  if (points.length < room * 2) return null;
  const total = points.reduce((s, p) => s + p.value, 0);
  let [left, best, found] = [0, 0, null as MeanShift | null];
  for (let i = 0; i < points.length - room; i++) {
    left += points[i]!.value;
    const n = i + 1;
    if (n < room) continue;
    const [before, after] = [left / n, (total - left) / (points.length - n)];
    const gain = (before - after) ** 2 * ((n * (points.length - n)) / points.length);
    if (gain > best) [best, found] = [gain, { at: points[i + 1]!.date, before, after }];
  }
  return found;
}
