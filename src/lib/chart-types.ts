import { quantile } from "@/lib/industry-figures";

/**
 * Geometry for the three chart forms added 2026-12-12 (JCE-278): treemap of
 * segment revenue, box plot with dot distribution of net margin inside an
 * industry, and a revenue (log) × net-margin scatter. Everything is
 * arithmetic on printed figures; shares and margins are computed values and
 * are labelled as such where they are drawn. No ranking, no score.
 */

export type TreemapRect = {
  name: string;
  amount: number;
  sharePercent: number;
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
};

/**
 * Squarified treemap: rectangle area proportional to amount, largest first.
 * Items with a non-positive amount cannot have an area and are left out
 * (they stay in the table beside the chart).
 */
export function treemapLayout(
  items: { name: string; amount: number }[],
  width: number,
  height: number,
): TreemapRect[] {
  const positive = items
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.index - b.index);
  const total = positive.reduce((acc, item) => acc + item.amount, 0);
  if (positive.length === 0 || total <= 0) return [];
  const scale = (width * height) / total;
  const scaled = positive.map((item) => ({ ...item, area: item.amount * scale }));

  const rects: TreemapRect[] = [];
  let rest = scaled;
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;

  const worst = (row: typeof scaled, side: number) => {
    const sum = row.reduce((acc, item) => acc + item.area, 0);
    const thickness = sum / side;
    return Math.max(...row.map((item) => Math.max(thickness / (item.area / thickness), item.area / thickness / thickness)));
  };

  while (rest.length > 0) {
    const side = Math.min(w, h);
    let row = [rest[0]!];
    let i = 1;
    while (i < rest.length && worst([...row, rest[i]!], side) <= worst(row, side)) {
      row = [...row, rest[i]!];
      i += 1;
    }
    const rowArea = row.reduce((acc, item) => acc + item.area, 0);
    if (w >= h) {
      const thickness = rowArea / h;
      let cy = y;
      for (const item of row) {
        const rh = item.area / thickness;
        rects.push({ name: item.name, amount: item.amount, sharePercent: (item.amount / total) * 100, x, y: cy, width: thickness, height: rh, index: item.index });
        cy += rh;
      }
      x += thickness;
      w -= thickness;
    } else {
      const thickness = rowArea / w;
      let cx = x;
      for (const item of row) {
        const rw = item.area / thickness;
        rects.push({ name: item.name, amount: item.amount, sharePercent: (item.amount / total) * 100, x: cx, y, width: rw, height: thickness, index: item.index });
        cx += rw;
      }
      y += thickness;
      h -= thickness;
    }
    rest = rest.slice(row.length);
  }
  return rects;
}

export type DistributionStats = {
  count: number;
  q1: number;
  median: number;
  q3: number;
  min: number;
  max: number;
  axisMin: number;
  axisMax: number;
  clippedLow: number;
  clippedHigh: number;
};

/**
 * Quartiles plus a display axis for a percentage distribution. The axis
 * covers the 1st–99th percentile range (and zero), rounded outward to a
 * multiple of 5, so a handful of extreme margins does not crush the rest;
 * values outside the axis are counted, drawn as edge markers, and their
 * extreme is stated in the caption — never silently dropped.
 */
export function distributionStats(values: number[]): DistributionStats | null {
  if (values.length === 0) return null;
  const q1 = quantile(values, 0.25)!;
  const median = quantile(values, 0.5)!;
  const q3 = quantile(values, 0.75)!;
  const lo = Math.min(quantile(values, 0.01)!, 0, q1);
  const hi = Math.max(quantile(values, 0.99)!, 0, q3);
  const pad = Math.max((hi - lo) * 0.08, 1);
  const axisMin = Math.floor((lo - pad) / 5) * 5;
  const axisMax = Math.ceil((hi + pad) / 5) * 5;
  return {
    count: values.length,
    q1,
    median,
    q3,
    min: Math.min(...values),
    max: Math.max(...values),
    axisMin: axisMax > axisMin ? axisMin : axisMin - 5,
    axisMax: axisMax > axisMin ? axisMax : axisMax + 5,
    clippedLow: values.filter((v) => v < axisMin).length,
    clippedHigh: values.filter((v) => v > axisMax).length,
  };
}

/** Deterministic vertical jitter in [0, 1) from an id, so dots do not stack. */
export function jitterOf(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return (hash % 1000) / 1000;
}

/** Powers of ten inside [min, max] for the log revenue axis, in yen. */
export function logTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  for (let power = Math.ceil(Math.log10(Math.max(min, 1))); 10 ** power <= max; power += 1) {
    ticks.push(10 ** power);
  }
  return ticks;
}
