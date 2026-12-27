"use client";

// A Client Component: the reader picks the series, the transformation and the period, and the arithmetic runs in the
// browser on the snapshots the page already holds (JCE-394). Nothing chosen here is sent anywhere.

import { useEffect, useMemo, useRef, useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import {
  correlate, isDifference, MIN_PAIRS, pairsOf, rolling, scanLags, toQuarters, transform, TRANSFORMS, yearAverage,
  type Point, type Series, type Transform,
} from "@/lib/series-math";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { FigureImage } from "@/components/tools/figure-image";
import { saveTable } from "@/lib/tool-csv";
import { cn } from "@/lib/utils";
import type { IndustryYear } from "@/lib/industry-year-growth";

export type CompareSeries = Series & { id: string; name: string; nameEn: string; unitEn: string; source: string; sourceEn: string; updatedAt: string };
export type CompareIndustry = { id: string; name: string; nameEn: string; years: IndustryYear[] };

type State = { a: string; b: string; how: Transform; years: number; industry: string };
const START: State = { a: "japan-import-prices", b: "japan-cgpi", how: "yoy", years: 0, industry: "" };
const select = "min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
type English = ReturnType<typeof useEnglish>;

const HOW: Record<Transform, [ja: string, en: string]> = {
  level: ["公表値のまま", "As published"],
  yoy: ["前年同期比（率やDIは前年との差）", "Year on year (difference for rates and DIs)"],
  step: ["前月比・前期比（率やDIは差）", "On the previous period (difference for rates and DIs)"],
  average3: ["3か月の移動平均", "3-month moving average"],
  average12: ["12か月の移動平均", "12-month moving average"],
  index: ["最初の期を100とした指数", "Index, first period = 100"],
  zscore: ["平均からの離れ具合（標準偏差の何倍か）", "Distance from the mean (in standard deviations)"],
};

function decode(hash: string, ids: Set<string>, industries: Set<string>): State | null {
  if (!hash.startsWith("#c=")) return null;
  const [a, b, how, years, industry] = decodeURIComponent(hash.slice(3)).split(",");
  if (!a || !b || !ids.has(a) || !ids.has(b) || !TRANSFORMS.includes(how as Transform)) return null;
  return { a, b, how: how as Transform, years: Number(years) === 5 ? 5 : 0, industry: industry && industries.has(industry) ? industry : "" };
}

const signed = (v: number, digits = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;
const plain = (v: number) => v.toLocaleString("ja-JP", { maximumFractionDigits: 2 });

function unitText(s: CompareSeries, how: Transform, { t }: English): string {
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

function Panel({ points, dates, hover, onHover, name, unit, bounds, period, zero }: {
  points: Point[]; dates: string[]; hover: string | null; onHover: (d: string | null) => void; name: string; unit: string; bounds?: [number, number]; period: (d: string) => string; zero?: boolean;
}) {
  const H = 170;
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
  const marks = dates.filter((d) => d.slice(5, 7) === "01" && Number(d.slice(0, 4)) % 2 === 0);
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
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={LEFT} x2={W - 8} y1={y(v)} y2={y(v)} stroke="var(--border)" />
            <text x={LEFT - 6} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{Math.abs(v) >= 10_000 ? `${(v / 10_000).toLocaleString("ja-JP", { maximumFractionDigits: 0 })}万` : v.toLocaleString("ja-JP", { maximumFractionDigits: range < 10 ? 1 : 0 })}</text>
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

export function IndicatorCompare({ series, industries }: { series: CompareSeries[]; industries: CompareIndustry[] }) {
  const l = useEnglish();
  const { t } = l;
  const [state, setState] = useState<State>(START);
  const [hover, setHover] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const byId = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);

  useEffect(() => {
    const found = decode(window.location.hash, new Set(series.map((s) => s.id)), new Set(industries.map((i) => i.id)));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is known only in the browser
    if (found) setState(found);
  }, [series, industries]);

  const set = (part: Partial<State>) => { setState((s) => ({ ...s, ...part })); setCopied(""); };
  const [a, b] = [byId.get(state.a)!, byId.get(state.b)!];
  const work = useMemo(() => {
    const frequency = a.frequency === "monthly" && b.frequency === "monthly" ? "monthly" as const : "quarterly" as const;
    // Changes first, quarters second would average twelve-month changes; the published figure is averaged, then changed.
    // An index or a z-score is taken within the period shown; a change may look back past its start.
    const last = [a.points.at(-1)!.date, b.points.at(-1)!.date].sort().at(-1)!;
    const from = state.years > 0 ? `${Number(last.slice(0, 4)) - state.years}${last.slice(4)}` : "";
    const cut = (points: Point[]) => points.filter((p) => p.date > from);
    const inside = state.how === "index" || state.how === "zscore";
    const ready = (s: CompareSeries) => {
      const points = frequency === "quarterly" && s.frequency === "monthly" ? toQuarters(s.points) : s.points;
      return cut(transform({ ...s, frequency, points: inside ? cut(points) : points }, state.how));
    };
    const [pa, pb] = [ready(a), ready(b)];
    const pairs = pairsOf(pa, pb);
    const minimum = MIN_PAIRS[frequency];
    const ends = [...pa, ...pb].map((p) => p.date).sort();
    const dates: string[] = [];
    const step = frequency === "monthly" ? 1 : 3;
    for (let d = ends[0]; d && d <= ends.at(-1)!;) { dates.push(d); const m = Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1 + step; d = `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}-01`; }
    return { frequency, pa, pb, pairs, minimum, dates, result: correlate(pairs, minimum), lags: scanLags(pa, pb, frequency), moving: rolling(pairs, minimum) };
  }, [a, b, state.how, state.years]);

  const period = (d: string) => {
    const [y, m] = [d.slice(0, 4), Number(d.slice(5, 7))];
    return work.frequency === "monthly" ? t(`${y}年${m}月`, `${y}-${String(m).padStart(2, "0")}`) : t(`${y}年${m}〜${m + 2}月`, `${y} Q${(m + 2) / 3}`);
  };
  const nameOf = (s: CompareSeries) => t(s.name, s.nameEn);
  const lagText = (lag: number) => lag === 0 ? t("同じ時期", "same period") : lag > 0 ? t(`①の${lag}か月後の②`, `② ${lag} month${lag === 1 ? "" : "s"} after ①`) : t(`①の${-lag}か月前の②`, `② ${-lag} month${lag === -1 ? "" : "s"} before ①`);
  const same = state.a === state.b;
  const options = (["japan", "us"] as const).map((g) => (
    <optgroup key={g} label={g === "us" ? t("米国・為替・原油", "United States, exchange rate, crude oil") : t("日本", "Japan")}>
      {series.filter((s) => s.id.startsWith("us") === (g === "us")).map((s) => <option key={s.id} value={s.id}>{nameOf(s)}</option>)}
    </optgroup>
  ));

  const address = `#c=${[state.a, state.b, state.how, state.years, state.industry].join(",")}`;
  const share = async () => {
    window.history.replaceState(null, "", address);
    try { await navigator.clipboard.writeText(window.location.href); setCopied(t("リンクをコピーしました", "Link copied")); }
    catch { setCopied(t("アドレスバーのURLをコピーしてください", "Please copy the URL in the address bar")); }
  };
  const download = (format: "csv" | "xlsx") => {
    const [ma, mb] = [new Map(work.pa.map((p) => [p.date, p.value])), new Map(work.pb.map((p) => [p.date, p.value]))];
    saveTable("indicators", format, [
      [t("日本企業百科事典 指標を比べる", "Japan Company Encyclopedia, compare indicators"), t(HOW[state.how][0], HOW[state.how][1])],
      [t("出典", "Source"), t(a.source, a.sourceEn), t(b.source, b.sourceEn)],
      [t("期間の初日", "Period start"), `${nameOf(a)} (${unitText(a, state.how, l)})`, `${nameOf(b)} (${unitText(b, state.how, l)})`],
      ...work.dates.map((d) => [d, ma.get(d) ?? null, mb.get(d) ?? null]),
    ]);
  };

  const industry = industries.find((i) => i.id === state.industry);
  const yearly = industry?.years.flatMap((y) => {
    const [now, before] = [yearAverage(a, y.month), yearAverage(a, `${Number(y.month.slice(0, 4)) - 1}-03`)];
    return now === null || before === null ? [] : [{ ...y, change: isDifference(a) ? now - before : (now / before - 1) * 100 }];
  }) ?? [];
  const agree = yearly.filter((y) => Math.sign(y.growth) === Math.sign(y.change)).length;

  return (
    <div className="space-y-8">
      <section aria-label={t("条件", "Choices")} className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-medium">{t("① 指標", "① Indicator")}</span><select className={cn(select, "mt-1")} value={state.a} onChange={(e) => set({ a: e.target.value })}>{options}</select></label>
        <label className="block text-sm"><span className="font-medium">{t("② 指標", "② Indicator")}</span><select className={cn(select, "mt-1")} value={state.b} onChange={(e) => set({ b: e.target.value })}>{options}</select></label>
        <label className="block text-sm"><span className="font-medium">{t("見方", "View as")}</span><select className={cn(select, "mt-1")} value={state.how} onChange={(e) => set({ how: e.target.value as Transform })}>{TRANSFORMS.map((k) => <option key={k} value={k}>{t(HOW[k][0], HOW[k][1])}</option>)}</select></label>
        <label className="block text-sm"><span className="font-medium">{t("期間", "Period")}</span><select className={cn(select, "mt-1")} value={state.years} onChange={(e) => set({ years: Number(e.target.value) })}><option value={0}>{t("収録しているすべて（約10年）", "All held here (about 10 years)")}</option><option value={5}>{t("直近5年", "Last 5 years")}</option></select></label>
      </section>

      <section aria-label={t("推移", "Over time")} className="space-y-5">
        {([["①", a, work.pa], ["②", b, work.pb]] as const).map(([mark, s, points]) =>
          points.length > 1 ? (
            <Panel key={mark} points={points} dates={work.dates} hover={hover} onHover={setHover} name={`${mark} ${nameOf(s)}`} unit={unitText(s, state.how, l)} period={period} />
          ) : (
            <p key={mark} className="text-sm text-muted-foreground">{mark} {nameOf(s)}{t("：この見方では計算できません（率やマイナスのある指標は、100を基準にした指数にできません）。", ": cannot be shown this way (a rate, or a series with negative values, has no index on a base of 100).")}</p>
          ),
        )}
        {work.frequency === "quarterly" && a.frequency !== b.frequency && <p className="text-xs leading-5 text-muted-foreground">{t("片方が四半期の指標なので、月次の指標は3か月の平均にそろえています。", "One of the two is quarterly, so the monthly one is averaged over each quarter.")}</p>}
        {(work.pa.length > 1 || work.pb.length > 1) && (
          <FigureImage
            name={`indicators-${a.id}-${b.id}`}
            make={() => ({
              title: same ? nameOf(a) : t(`${nameOf(a)}と${nameOf(b)}`, `${nameOf(a)} and ${nameOf(b)}`),
              subtitle: `${t(HOW[state.how][0], HOW[state.how][1])}${t("、", ", ")}${period(work.dates[0]!)}–${period(work.dates.at(-1)!)}`,
              lines: (same ? [[a, work.pa] as const] : [[a, work.pa] as const, [b, work.pb] as const]).filter(([, points]) => points.length > 1).map(([s, points]) => ({ name: nameOf(s), unit: unitText(s, state.how, l), points })),
              notes: [
                t("図ごとに目盛りが違います。並べて見えることは、一方が他方の原因であることを示しません。", "Each panel has its own scale. Moving together does not show that one causes the other."),
                t(`出典：${[...new Set([a.source, b.source])].join("、")}`, `Source: ${[...new Set([a.sourceEn, b.sourceEn])].join("; ")}`),
              ],
              site: t("日本企業百科事典 kigyo-hyakka.com/indicators/compare/", "Encyclopedia of Japanese Companies, kigyo-hyakka.com/indicators/compare/"),
            })}
          />
        )}
      </section>

      {!same && (
        <section>
          <h2 className="font-serif text-lg font-semibold">{t("2つの指標の相関", "Correlation between the two")}</h2>
          {work.result ? (
            <>
              <p className="mt-2 text-sm leading-7"><span className="figures font-serif text-2xl font-semibold">{signed(work.result.r)}</span> <span className="text-muted-foreground">{t("相関係数（−1〜+1）", "correlation coefficient (−1 to +1)")}</span></p>
              <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {[
                  [t("対象期間", "Period"), `${period(work.pairs[0]!.date)}–${period(work.pairs.at(-1)!.date)}`],
                  [t("観測数", "Observations"), `${work.result.n}`],
                  [t("独立した観測に直した数", "Worth, as independent observations"), t(`約${work.result.effective}`, `about ${work.result.effective}`)],
                  [t("おおよその95%区間", "Approximate 95% interval"), work.result.low === null ? t("観測数が足りず計算しません", "not computed: too few") : `${signed(work.result.low)} – ${signed(work.result.high!)}`],
                ].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-border py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="figures text-right">{v}</dd></div>)}
              </dl>
              {work.result.low !== null && work.result.low <= 0 && work.result.high! >= 0 && <p className="mt-2 text-sm leading-6">{t("区間が0をまたいでいます。この期間のデータだけでは、関係があるとも無いとも言えません。", "The interval includes zero: these data alone cannot say whether the two are related.")}</p>}
              {(state.how === "level" || state.how === "average12" || state.how === "index") && <p className="mt-2 text-sm leading-6">{t("水準のままの比較です。どちらも右上がりの指標なら、関係がなくても相関は高く出ます。前年同期比でも確かめてください。", "These are levels. Two series that both rise over time correlate even without any relation; check year on year as well.")}</p>}
            </>
          ) : (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{t(`両方の値がそろう期が${work.pairs.length}しかありません（${work.minimum}未満）。少ない観測からの相関は当てにならないため、計算しません。`, `Only ${work.pairs.length} periods have both values (fewer than ${work.minimum}). A correlation on so few would not be reliable, so it is not computed.`)}</p>
          )}

          {work.lags.all.length > 0 && (
            <>
              <h3 className="mt-7 font-serif text-base font-semibold">{t("時期をずらしたときの相関", "Correlation with one series shifted in time")}</h3>
              <div className="mt-3 max-w-xl">
                <ul>
                  {work.lags.all.map((x) => (
                    <li key={x.lag} className="grid grid-cols-[8.5rem_minmax(0,1fr)_3.25rem] items-center gap-2 py-0.5 text-xs" title={`${lagText(x.lag)} ${signed(x.r)} (n=${x.n})`}>
                      <span className={cn("text-muted-foreground", x.lag === 0 && "font-semibold text-foreground")}>{lagText(x.lag)}</span>
                      <span className="relative block h-3 border-x border-border" aria-hidden>
                        <span className="absolute inset-y-0 left-1/2 w-px bg-muted-foreground" />
                        <span className="absolute inset-y-0 rounded-sm bg-navy" style={{ left: `${50 + Math.min(0, x.r) * 50}%`, width: `${Math.abs(x.r) * 50}%` }} />
                      </span>
                      <span className="figures text-right">{signed(x.r)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {work.lags.chosen && (
                <p className="mt-3 text-sm leading-7">
                  {t(
                    `期間の前半だけで最も強かったのは「${lagText(work.lags.chosen.lag)}」で${signed(work.lags.chosen.earlier)}。同じずらし方を、選ぶのに使っていない後半（${period(work.lags.chosen.split)}から）で見ると${signed(work.lags.chosen.later)}です。`,
                    `In the earlier half alone the strongest was “${lagText(work.lags.chosen.lag)}” at ${signed(work.lags.chosen.earlier)}. The same shift in the later half (from ${period(work.lags.chosen.split)}), which played no part in choosing it, gives ${signed(work.lags.chosen.later)}.`,
                  )}
                  {" "}{t("何通りも試せば偶然強く見えるずれが必ず出るので、2つの値が離れていれば、そのずれは当てになりません。", "Trying many shifts always turns up one that looks strong by chance; if the two values are far apart, that shift is not to be relied on.")}
                </p>
              )}
            </>
          )}

          {work.moving.length > 6 && (
            <div className="mt-7">
              <h3 className="font-serif text-base font-semibold">{t("相関は時期によって変わったか", "Did the correlation change over time?")}</h3>
              <div className="mt-2"><Panel points={work.moving} dates={work.dates} hover={hover} onHover={setHover} name={work.frequency === "monthly" ? t("直近36か月の相関係数", "Correlation over the last 36 months") : t("直近5年（20四半期）の相関係数", "Correlation over the last 20 quarters")} unit="−1 – +1" bounds={[-1, 1]} period={period} /></div>
            </div>
          )}
        </section>
      )}

      <section>
        <h2 className="font-serif text-lg font-semibold">{t("業界の売上高の伸びと並べる", "Beside an industry’s revenue growth")}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t(`①「${a.name}」の年度平均（4月〜3月）の前年度からの変化と、3月決算の会社の売上高の前期比（中央値）を、年ごとに並べます。`, `The change in the fiscal-year average (April–March) of ① “${a.nameEn}”, beside the median year-on-year revenue growth of companies that close in March.`)}</p>
        <label className="mt-3 block max-w-sm text-sm"><span className="sr-only">{t("業界", "Industry")}</span>
          <select className={select} value={state.industry} onChange={(e) => set({ industry: e.target.value })}><option value="">{t("業界を選ぶ", "Choose an industry")}</option>{industries.map((i) => <option key={i.id} value={i.id}>{t(i.name, i.nameEn)}</option>)}</select>
        </label>
        {industry && (yearly.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("年度平均を計算できる期間がありません。", "There is no year whose average can be computed.")}</p> : (
          <>
            <table className="mt-4 w-full max-w-xl text-sm">
              <thead><tr className="border-b border-foreground/40 text-left text-xs"><th scope="col" className="py-2 pr-2 font-medium">{t("年度の末", "Year to")}</th><th scope="col" className="py-2 pr-2 text-right font-medium">{t("①の変化", "Change in ①")}</th><th scope="col" className="py-2 pr-2 text-right font-medium">{t("売上高の前期比", "Revenue growth")}</th><th scope="col" className="py-2 text-right font-medium">{t("会社数", "Companies")}</th></tr></thead>
              <tbody>{yearly.map((y) => <tr key={y.month} className="border-b border-border/70"><td className="figures py-1.5 pr-2">{t(`${y.month.slice(0, 4)}年3月`, `Mar ${y.month.slice(0, 4)}`)}</td><td className="figures py-1.5 pr-2 text-right">{signed(y.change, isDifference(a) ? 2 : 1)}{isDifference(a) ? "" : "%"}</td><td className="figures py-1.5 pr-2 text-right">{signed(y.growth, 1)}%</td><td className="figures py-1.5 text-right">{y.companies.toLocaleString("ja-JP")}</td></tr>)}</tbody>
            </table>
            <p className="mt-3 text-sm leading-7">{t(`${yearly.length}年のうち、増減の向きが同じだったのは${agree}年です。`, `The two moved in the same direction in ${agree} of ${yearly.length} years.`)} {t("年1回の数字で観測が少ないため、相関係数は計算しません。いま掲載している会社だけの集計で、上場をやめた会社は入っていません。", "One figure a year is too few for a correlation, so none is computed. Only companies listed here today are counted; those since delisted are not.")}</p>
          </>
        ))}
      </section>

      <section className="border-t border-border pt-5 text-xs leading-6 text-muted-foreground">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={share} className="min-h-11 rounded-full border border-border px-4 text-sm text-foreground hover:border-foreground">{t("この条件のリンクをコピー", "Copy a link to this view")}</button>
          <button type="button" onClick={() => download("csv")} className="min-h-11 rounded-full border border-border px-4 text-sm text-foreground hover:border-foreground">{t("値をCSVでダウンロード", "Download the values as CSV")}</button>
          <button type="button" onClick={() => download("xlsx")} className="min-h-11 rounded-full border border-border px-4 text-sm text-foreground hover:border-foreground">{t("値をExcelでダウンロード", "Download the values as Excel")}</button>
          <span className="text-foreground"><SaveToNotebook make={() => ({
            kind: "view", title: t(`指標を比べる：${nameOf(a)}と${nameOf(b)}`, `Indicators: ${nameOf(a)} and ${nameOf(b)}`), href: `/indicators/compare/${address}`,
            detail: [
              `${t(HOW[state.how][0], HOW[state.how][1])}${t("、", ", ")}${work.dates.length > 0 ? `${period(work.dates[0]!)}–${period(work.dates.at(-1)!)}` : ""}`,
              work.result ? t(`相関係数 ${signed(work.result.r)}（観測数 ${work.result.n}、独立した観測に直すと約${work.result.effective}）`, `Correlation ${signed(work.result.r)} (${work.result.n} observations, worth about ${work.result.effective} independent ones)`) : t("観測数が足りず、相関は計算しない", "Too few observations for a correlation"),
              t("相関は因果関係を示しません。", "Correlation does not show cause."),
            ].join("\n"),
            source: t(`${a.source}（${a.updatedAt}取得）、${b.source}（${b.updatedAt}取得）`, `${a.sourceEn} (retrieved ${a.updatedAt}); ${b.sourceEn} (retrieved ${b.updatedAt})`),
          })} /></span>
          <span role="status">{copied}</span>
        </div>
        <p>{t("相関は、2つの数字がそろって動いた度合いです。どちらかが原因だという意味ではなく、今後も続くという意味でもありません。", "Correlation is how far two figures moved together. It does not mean one causes the other, nor that it will continue.")}</p>
        <p>{t("使っているのは、取得した時点で公表されていた最新の値です。あとから改定された値を含むので、当時の人が見ていた数字とは違うことがあります。", "The values are the latest published when they were retrieved. They include later revisions, so they can differ from what people saw at the time.")}</p>
        <p>{t("独立した観測に直した数：前後の期の値は似るため、観測数をその分だけ割り引いた数（1次の自己相関による近似）。区間はフィッシャーのz変換による近似です。", "Worth as independent observations: neighbouring periods resemble each other, so the count is discounted for it (first-order autocorrelation). The interval uses Fisher’s z transformation.")}</p>
        <p>{t("出典：", "Sources: ")}① {t(a.source, a.sourceEn)}{t(`（${a.updatedAt}取得）`, ` (retrieved ${a.updatedAt})`)}{t("、", "; ")}② {t(b.source, b.sourceEn)}{t(`（${b.updatedAt}取得）`, ` (retrieved ${b.updatedAt})`)}{t("。変換と計算は日本企業百科事典。", ". Transformations and calculations by 日本企業百科事典.")}</p>
      </section>
    </div>
  );
}
