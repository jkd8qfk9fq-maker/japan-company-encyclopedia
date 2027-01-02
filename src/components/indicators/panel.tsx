"use client";

// A Client Component: the figures answer to the pointer, and are drawn at the width they are shown at (JCE-394, JCE-442).

import { useEffect, useRef, useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import type { Cycle } from "@/lib/business-cycles";
import { isDifference, shiftMonths, unpack, type Frequency, type Line, type Packed, type Point, type Series, type Transform } from "@/lib/series-math";

export type CompareSeries = Omit<Series, "points"> & { id: string; name: string; nameEn: string; unitEn: string; source: string; sourceEn: string; updatedAt: string; packed: Packed };
export type LoadedSeries = Omit<CompareSeries, "packed"> & { points: Point[] };
/** The page carries the series packed; every reading below wants the points. */
export const load = ({ packed, ...rest }: CompareSeries): LoadedSeries => ({ ...rest, points: unpack(packed, rest.frequency) });

export const HOW: Record<Transform, [ja: string, en: string]> = {
  level: ["公表値のまま", "As published"],
  yoy: ["前年同期比（率やDIは前年との差）", "Year on year (difference for rates and DIs)"],
  step: ["前月比・前期比（率やDIは差）", "On the previous period (difference for rates and DIs)"],
  average3: ["3か月の移動平均", "3-month moving average"],
  average6: ["6か月の移動平均", "6-month moving average"],
  average12: ["12か月の移動平均", "12-month moving average"],
  index: ["最初の期を100とした指数", "Index, first period = 100"],
  zscore: ["平均からの離れ具合（標準偏差の何倍か）", "Distance from the mean (in standard deviations)"],
};

export const signed = (v: number, digits = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;
export const plain = (v: number) => v.toLocaleString("ja-JP", { maximumFractionDigits: 2 });

export function unitText(s: Pick<LoadedSeries, "unit" | "unitEn" | "points" | "frequency">, how: Transform, { t }: ReturnType<typeof useEnglish>): string {
  if (how === "index") return t("最初の期=100", "first period = 100");
  if (how === "zscore") return t("標準偏差の何倍か", "standard deviations");
  if (how === "yoy" || how === "step") return isDifference(s) ? t(`差・${s.unit}`, `difference, ${s.unitEn}`) : "%";
  return t(s.unit, s.unitEn);
}

/** Date → horizontal place, shared by the two panels so a date stands at one x in both. */
function useScale(dates: string[], width: number, left: number) {
  const index = new Map(dates.map((d, i) => [d, i]));
  const span = Math.max(1, dates.length - 1);
  return { x: (d: string) => left + ((index.get(d) ?? 0) / span) * (width - left - 8), at: (px: number) => dates[Math.max(0, Math.min(span, Math.round(((px - left) / (width - left - 8)) * span)))] };
}

const LEFT = 48;

export function Panel({ points, dates, hover, onHover, name, unit, bounds, period, zero, cycles = [], height = 170 }: {
  points: Point[]; dates: string[]; hover: string | null; onHover: (d: string | null) => void; name: string; unit: string; bounds?: [number, number]; period: (d: string) => string; zero?: boolean; cycles?: Cycle[]; height?: number;
}) {
  const H = height;
  const { t } = useEnglish();
  const frame = useRef<HTMLElement>(null);
  // Drawn at the width it is shown at, so the axis text keeps its size on a phone.
  const [W, setWidth] = useState(720);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry!.contentRect.width))));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const scale = useScale(dates, W, LEFT);
  const values = points.map((p) => p.value);
  const [low, high] = bounds ?? [Math.min(...values, ...(zero ? [0] : [])), Math.max(...values, ...(zero ? [0] : []))];
  const range = high - low || 1;
  const y = (v: number) => 12 + (1 - (v - low) / range) * (H - 40);
  const ticks = [low, low + range / 2, high];
  const now = hover ? points.find((p) => p.date === hover) : undefined;
  const every = dates.length === 0 || Number(dates.at(-1)!.slice(0, 4)) - Number(dates[0]!.slice(0, 4)) <= 14 ? 2 : 5;
  const marks = dates.filter((d) => d.slice(5, 7) === "01" && Number(d.slice(0, 4)) % every === 0);
  // From the peak to the trough, cut to what is drawn; a quarterly axis has no place for a month inside a quarter.
  const bands = cycles.flatMap(({ peak, trough }) => {
    const inside = dates.filter((d) => d > peak && d <= trough);
    return inside.length === 0 ? [] : [{ x: scale.x(inside[0]!), width: Math.max(2, scale.x(inside.at(-1)!) - scale.x(inside[0]!)) }];
  });
  // A period the publisher skipped breaks the line instead of being drawn across.
  const place = new Map(dates.map((d, i) => [d, i]));
  const path = points.map((p, i) => `${i > 0 && place.get(p.date)! - place.get(points[i - 1]!.date)! === 1 ? "L" : "M"}${scale.x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  return (
    <figure ref={frame}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-medium">{name} <span className="text-xs font-normal text-muted-foreground">{unit}</span></span>
        <span className={now ? "figures glass-button rounded-full px-2.5 py-0.5 text-xs" : "figures py-0.5 text-xs"} aria-live="polite">{now ? `${period(now.date)} ${plain(now.value)}` : " "}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full touch-pan-y" role="img" aria-label={`${name} ${points.length > 0 ? `${period(points[0]!.date)} ${plain(points[0]!.value)} – ${period(points.at(-1)!.date)} ${plain(points.at(-1)!.value)}` : ""}`}
        onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); onHover(scale.at(((e.clientX - box.left) / box.width) * W) ?? null); }} onPointerLeave={() => onHover(null)}>
        {bands.map((b) => <rect key={b.x} x={b.x} width={b.width} y={8} height={H - 34} fill="var(--muted-foreground)" opacity="0.18" />)}
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={LEFT} x2={W - 8} y1={y(v)} y2={y(v)} stroke="var(--border)" />
            <text x={LEFT - 6} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{Math.abs(v) >= 10_000 ? t(`${(v / 10_000).toLocaleString("ja-JP", { maximumFractionDigits: 0 })}万`, v.toLocaleString("en-US", { notation: "compact", maximumSignificantDigits: 3 })) : v.toLocaleString("ja-JP", { maximumFractionDigits: range < 10 ? 1 : 0 })}</text>
          </g>
        ))}
        {low < 0 && high > 0 && <line x1={LEFT} x2={W - 8} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" strokeWidth="1" />}
        {marks.map((d) => <text key={d} x={scale.x(d)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">{d.slice(0, 4)}</text>)}
        <path d={path} fill="none" stroke="var(--ink, currentColor)" strokeWidth="2" strokeLinejoin="round" />
        {hover && <line x1={scale.x(hover)} x2={scale.x(hover)} y1={8} y2={H - 26} stroke="var(--muted-foreground)" strokeDasharray="3 3" />}
        {now && <circle cx={scale.x(now.date)} cy={y(now.value)} r="4.5" fill="var(--ink, currentColor)" stroke="var(--background)" strokeWidth="2" />}
      </svg>
    </figure>
  );
}

/** Every period from the first point to the last, so that a skipped one keeps its place on the axis. */
export function axisOf(runs: Point[][], frequency: Frequency): string[] {
  const ends = runs.flatMap((r) => (r.length > 0 ? [r[0]!.date, r.at(-1)!.date] : [])).sort();
  const dates: string[] = [];
  for (let d = ends[0]; d && d <= ends.at(-1)!; d = shiftMonths(d, frequency === "monthly" ? 1 : 3)) dates.push(d);
  return dates;
}

export const periodOf = (frequency: Frequency, t: ReturnType<typeof useEnglish>["t"]) => (d: string) => {
  const [y, m] = [d.slice(0, 4), Number(d.slice(5, 7))];
  return frequency === "monthly" ? t(`${y}年${m}月`, `${y}-${String(m).padStart(2, "0")}`) : t(`${y}年${m}〜${m + 2}月`, `${y} Q${(m + 2) / 3}`);
};

/** One dot a period, with the least-squares line: the shape behind a coefficient. */
export function Scatter({ points, line, x, y, label }: { points: { key: string; text: string; x: number; y: number }[]; line: Line; x: string; y: string; label: string }) {
  const [on, setOn] = useState<string | null>(null);
  const [W, H] = [320, 260];
  const room = (values: number[]) => { const [lo, hi] = [Math.min(...values), Math.max(...values)]; const pad = (hi - lo || 1) * 0.06; return [lo - pad, hi + pad] as const; };
  const [[x0, x1], [y0, y1]] = [room(points.map((p) => p.x)), room(points.map((p) => p.y))];
  const px = (v: number) => 44 + ((v - x0) / (x1 - x0)) * (W - 52);
  const py = (v: number) => 8 + (1 - (v - y0) / (y1 - y0)) * (H - 38);
  const mark = (v: number, span: number) => v.toLocaleString("ja-JP", { maximumFractionDigits: span < 10 ? 1 : 0 });
  const shown = points.find((p) => p.key === on);
  // The line is cut where it leaves the frame rather than drawn over the axis text.
  const at = (v: number) => line.intercept + line.slope * v;
  const ends = [x0, x1].map((v) => { const h = Math.max(y0, Math.min(y1, at(v))); return line.slope === 0 ? { x: v, y: h } : { x: (h - line.intercept) / line.slope, y: h }; });
  return (
    <figure className="max-w-md">
      <figcaption className="flex min-h-6 items-baseline justify-between gap-3 text-xs text-muted-foreground"><span>{t2(y, "↑")}</span><span className="figures text-foreground" aria-live="polite">{shown?.text ?? ""}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label={label}>
        {[y0 + (y1 - y0) * 0.06, (y0 + y1) / 2, y1 - (y1 - y0) * 0.06].map((v) => <g key={v}><line x1={44} x2={W - 8} y1={py(v)} y2={py(v)} stroke="var(--border)" /><text x={38} y={py(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{mark(v, y1 - y0)}</text></g>)}
        {[x0 + (x1 - x0) * 0.06, (x0 + x1) / 2, x1 - (x1 - x0) * 0.06].map((v) => <text key={v} x={px(v)} y={H - 10} textAnchor="middle" className="fill-muted-foreground text-[11px]">{mark(v, x1 - x0)}</text>)}
        {x0 < 0 && x1 > 0 && <line x1={px(0)} x2={px(0)} y1={8} y2={H - 30} stroke="var(--muted-foreground)" strokeWidth="0.75" />}
        {y0 < 0 && y1 > 0 && <line x1={44} x2={W - 8} y1={py(0)} y2={py(0)} stroke="var(--muted-foreground)" strokeWidth="0.75" />}
        <line x1={px(ends[0]!.x)} y1={py(ends[0]!.y)} x2={px(ends[1]!.x)} y2={py(ends[1]!.y)} stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="5 4" />
        {points.map((p) => (
          <g key={p.key} onPointerEnter={() => setOn(p.key)} onPointerDown={() => setOn(p.key)}>
            <circle cx={px(p.x)} cy={py(p.y)} r="11" fill="transparent" />
            <circle cx={px(p.x)} cy={py(p.y)} r={on === p.key ? 6 : 4} fill="var(--ink, currentColor)" stroke="var(--background)" strokeWidth="1.5" />
          </g>
        ))}
      </svg>
      <p className="text-right text-xs text-muted-foreground">{t2(x, "→")}</p>
    </figure>
  );
}
const t2 = (text: string, arrow: string) => `${text} ${arrow}`;
