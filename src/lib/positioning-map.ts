import { valueOf, type FieldId, type ScreeningRow } from "@/lib/screening";

/**
 * The premium report's positioning map (JCE-427): where a company stands among those of its industry on two figures
 * the reader picks. The figures and their definitions are 「財務で探す」's own (JCE-393), read from the same file, so the
 * map never says a number the screener would not. It places companies; it adds nothing up and calls no corner good.
 */
export type MapPreset = { id: string; ja: string; en: string; x: FieldId; y: FieldId };

export const MAP_PRESETS: MapPreset[] = [
  { id: "size-margin", ja: "規模 × 利益率", en: "Size × margin", x: "revenue", y: "operatingMargin" },
  { id: "growth-margin", ja: "成長 × 利益率", en: "Growth × margin", x: "revenueCagr3", y: "operatingMargin" },
  { id: "turnover-margin", ja: "資産の回転 × 利益率", en: "Asset turnover × margin", x: "assetTurnover", y: "operatingMargin" },
  { id: "equity-roe", ja: "自己資本比率 × ROE", en: "Equity ratio × ROE", x: "equityRatio", y: "roe" },
  { id: "capex-cash", ja: "設備投資 × 残るお金", en: "Capital spending × free cash", x: "capexRatio", y: "fcfMargin" },
  { id: "research-gross", ja: "研究開発 × 粗利率", en: "R&D × gross margin", x: "rdRatio", y: "grossMargin" },
  // About 190 companies (Toyota among them) have no statements on file here yet, so no operating margin: their map opens on this.
  { id: "size-net", ja: "規模 × 純利益率", en: "Size × net margin", x: "revenue", y: "netMargin" },
  { id: "size-overseas", ja: "規模 × 海外", en: "Size × overseas", x: "revenue", y: "overseas" },
  { id: "staff-salary", ja: "人数 × 給与", en: "Headcount × salary", x: "employees", y: "salary" },
  // For banks and insurers, whose top line is not a 売上高: neither figure reads it.
  { id: "staff-equity", ja: "人数 × 自己資本比率", en: "Headcount × equity ratio", x: "employees", y: "equityRatio" },
];

/** The angles this company can be placed on; the first is where the map opens. */
export const presetsFor = (own: ScreeningRow): MapPreset[] => MAP_PRESETS.filter((p) => valueOf(own, p.x) !== null && valueOf(own, p.y) !== null);

/** Figures of amounts and heads, spread over several powers of ten. */
const WIDE = new Set<FieldId>(["revenue", "employees", "backlog", "interestBearingDebt"]);

export type Near = "all" | "size";
/** The companies whose primary industry is this one, and the report's own company whichever of its industries is shown. */
export function membersOf(rows: ScreeningRow[], own: ScreeningRow, industry: string, near: Near): ScreeningRow[] {
  const size = valueOf(own, "revenue");
  return rows.filter((r) => {
    if (r.id === own.id) return true;
    if (r.industries[0] !== industry) return false;
    if (near === "all" || size === null || size <= 0) return true;
    const other = valueOf(r, "revenue");
    return other !== null && other >= size / 3 && other <= size * 3;
  });
}

export type Point = { row: ScreeningRow; x: number; y: number };
export const pointsOf = (rows: ScreeningRow[], x: FieldId, y: FieldId): Point[] =>
  rows.flatMap((row) => {
    const [a, b] = [valueOf(row, x), valueOf(row, y)];
    return a === null || b === null ? [] : [{ row, x: a, y: b }];
  });

export function medianOf(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  const half = v.length >> 1;
  return v.length % 2 ? v[half]! : (v[half - 1]! + v[half]!) / 2;
}

export type Axis = { log: boolean; low: number; high: number; ticks: number[]; /** 0–1 along the axis; a value past either end stands at that end. */ at: (v: number) => number; beyond: (v: number) => boolean };

/**
 * A few companies have a margin of minus a million percent; drawn to scale they would press all the others into one
 * line. The axis therefore covers the middle 94% of the values, and the rest stand at its ends, counted beside the map.
 */
export function axisOf(field: FieldId, values: number[], unit: number): Axis {
  const v = [...values].sort((a, b) => a - b);
  const log = WIDE.has(field) && v[0]! > 0;
  const cut = log ? 0 : Math.floor(v.length * 0.03);
  const to = log ? Math.log10 : (x: number) => x;
  let [from, until] = [to(v[cut]!), to(v[v.length - 1 - cut]!)];
  const pad = (until - from || Math.abs(from) * 0.1 || 1) * 0.06;
  [from, until] = [from - pad, until + pad];
  const ticks: number[] = [];
  if (log) {
    for (let p = Math.ceil(from); p <= until; p++) ticks.push(10 ** p);
  } else {
    // Round in the printed unit (億円), not in yen, so the labels are round too.
    const span = (until - from) / unit;
    const rough = span / 6;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
    for (let i = Math.ceil(from / unit / step); i * step <= until / unit; i++) ticks.push(Number((i * step).toPrecision(12)) * unit);
  }
  const share = (x: number) => (to(x) - from) / (until - from);
  return { log, low: from, high: until, ticks, at: (x) => Math.min(1, Math.max(0, share(x))), beyond: (x) => share(x) < 0 || share(x) > 1 };
}

/** Place counted from the largest value; equal values share a place. */
export const placeOf = (value: number, values: number[]): number => values.filter((v) => v > value).length + 1;

/** The companies standing closest on both figures, by place among the members, so no unit outweighs the other. */
export function closest(points: Point[], own: Point, count: number): Point[] {
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [ox, oy] = [placeOf(own.x, xs), placeOf(own.y, ys)];
  return points
    .filter((p) => p.row.id !== own.row.id)
    .map((p) => ({ p, d: Math.hypot(placeOf(p.x, xs) - ox, placeOf(p.y, ys) - oy) }))
    .sort((a, b) => a.d - b.d || a.p.row.name.localeCompare(b.p.row.name, "ja"))
    .slice(0, count)
    .map(({ p }) => p);
}

/** How many stand on each side of both medians: [upper left, upper right, lower left, lower right]. On the line counts as the larger side. */
export function corners(points: Point[], mx: number, my: number): [number, number, number, number] {
  const n: [number, number, number, number] = [0, 0, 0, 0];
  for (const p of points) n[(p.y >= my ? 0 : 2) + (p.x >= mx ? 1 : 0)]!++;
  return n;
}

export const hasFigure = (row: ScreeningRow, field: FieldId): boolean => valueOf(row, field) !== null;

/**
 * Where each name stands so that no two overlap: the first (the report's own company) stays beside its dot, and a
 * later one that would be written over an earlier one moves down or up by whole lines, whichever is nearer.
 */
export function nameRows(names: { left: number; right: number; y: number }[], line: number, top: number, bottom: number): number[] {
  const placed: { left: number; right: number; y: number }[] = [];
  for (const n of names) {
    const free = (y: number) => y >= top && y <= bottom && placed.every((p) => p.right <= n.left || n.right <= p.left || Math.abs(p.y - y) >= line);
    const steps = [0, ...Array.from({ length: names.length * 2 }, (_, i) => [i + 1, -(i + 1)]).flat()];
    const step = steps.find((k) => free(n.y + (k * line) / 2)) ?? 0;
    placed.push({ ...n, y: n.y + (step * line) / 2 });
  }
  return placed.map((p) => p.y);
}
