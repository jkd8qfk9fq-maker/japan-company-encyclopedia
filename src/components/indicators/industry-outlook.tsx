"use client";

// A Client Component: the industry, the indicator and the assumed change are the reader's, and the arithmetic runs here (JCE-449).

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Scatter, signed } from "@/components/indicators/panel";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { useEnglish } from "@/hooks/use-english";
import { forMonths, outlook, relation, similarYears, usualMiss, type Outlook, type YearValue } from "@/lib/industry-outlook";
import type { OutlookData } from "@/lib/industry-outlook-data";
import type { IndustryMeasure } from "@/lib/industry-year-growth";
import { saveTable } from "@/lib/tool-csv";
import type { IndustryId } from "@/types/company";

type State = { industry: IndustryId; measure: IndustryMeasure; indicator: string };
const field = "min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const button = "min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground";

function decode(hash: string, data: OutlookData): Partial<State> {
  const [industry, measure, indicator] = decodeURIComponent(hash.replace(/^#i=/, "")).split(",");
  if (!hash.startsWith("#i=")) return {};
  return {
    ...(data.measures.revenue.industries.some((i) => i.id === industry) && { industry: industry as IndustryId }),
    ...((measure === "revenue" || measure === "margin") && { measure }),
    ...(data.indicators.some((i) => i.id === indicator) && { indicator }),
  };
}

export function IndustryOutlook({ data, names }: { data: OutlookData; names: Record<string, [ja: string, en: string]> }) {
  const { t, en } = useEnglish();
  const [state, setState] = useState<State>({ industry: "automotive", measure: "revenue", indicator: "usd-jpy" });
  const [assumed, setAssumed] = useState<string | null>(null);
  // The address is known only in the browser; the static page holds the first industry.
  useEffect(() => { void Promise.resolve(decode(window.location.hash, data)).then((found) => setState((s) => ({ ...s, ...found }))); }, [data]);

  const { trusted, industries } = data.measures[state.measure];
  const row = industries.find((i) => i.id === state.industry);
  const read = useMemo(() => {
    if (!row) return null;
    const months = row.years.map((y) => y.month);
    const x = forMonths(data.indicators, data.months, months);
    return { o: outlook(row.years, x, trusted), similar: similarYears(months, x).slice(0, 2) };
  }, [data, row, trusted]);

  const set = (part: Partial<State>) => {
    const next = { ...state, ...part };
    setState(next);
    if (part.indicator) setAssumed(null);
    window.history.replaceState(window.history.state, "", `#i=${[next.industry, next.measure, next.indicator].join(",")}`);
  };

  const digits = state.measure === "revenue" ? 1 : 2;
  const unit = state.measure === "revenue" ? "%" : t("ポイント", " pts");
  const show = (v: number) => `${signed(v, digits)}${unit}`;
  const name = names[state.industry]![en ? 1 : 0];
  const year = (month: string) => t(`${month.slice(0, 4)}年${Number(month.slice(5))}月期`, `FY to ${month}`);
  const what = state.measure === "revenue" ? t("売上高の伸び", "Revenue growth") : t("利益率の前年差", "Change in profit margin");
  const nameOf = (id: string) => { const i = data.indicators.find((x) => x.id === id)!; return t(i.name, i.nameEn); };

  const choices = (
    <section aria-label={t("条件", "Choices")} className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm"><span className="font-medium">{t("業界", "Industry")}</span>
        <select className={`${field} mt-1`} value={state.industry} onChange={(e) => set({ industry: e.target.value as IndustryId })}>{data.measures.revenue.industries.map((i) => <option key={i.id} value={i.id}>{names[i.id]![en ? 1 : 0]}</option>)}</select>
      </label>
      <label className="block text-sm"><span className="font-medium">{t("見る数字", "Figure")}</span>
        <select className={`${field} mt-1`} value={state.measure} onChange={(e) => set({ measure: e.target.value as IndustryMeasure })}>
          <option value="revenue">{t("売上高の伸び（前期比）", "Revenue growth on the year before")}</option>
          <option value="margin">{t("利益率の前年差（ポイント）", "Change in profit margin (points)")}</option>
        </select>
      </label>
    </section>
  );
  if (!row || !read?.o) return <div className="space-y-6">{choices}<p className="text-sm leading-6 text-muted-foreground">{t("この業界は、比べられる年度が足りないため見積もりません。", "Too few comparable years: no estimate is made for this industry.")}</p></div>;

  const o = read.o;
  const usual = usualMiss(o);
  const last = row.years.at(-1)!;
  const n = data.indicators.length;
  const pushes = o.parts.map((p) => ({ ...p, push: p.push / n }));
  const [up, down] = [pushes.filter((p) => p.push > 0).slice(0, 3), pushes.filter((p) => p.push < 0).slice(0, 3)];
  const table = [...o.tests].reverse();

  const chosen = data.indicators.find((i) => i.id === state.indicator)!;
  const pairs = row.years.flatMap((y) => { const x = chosen.same[data.months.indexOf(y.month)]; return x === null || x === undefined ? [] : [{ month: y.month, x, y: y.value }]; });
  const link = relation(pairs.map((p) => p.x), pairs.map((p) => p.y));
  const step = assumed ?? (chosen.difference ? "1" : "10");
  const amount = step.trim() === "" ? NaN : Number(step);
  const change = chosen.difference ? t(`前年度の平均との差（${chosen.unit}）`, `difference from the year before (${chosen.unitEn})`) : t("前年度の平均からの変化（%）", "change on the year before (%)");
  const topics = data.topics.filter((x) => x.indicators.includes(chosen.id) && x.shares[state.industry]);

  const download = (format: "csv" | "xlsx") => saveTable(`industry-outlook-${state.industry}`, format, [
    [t("日本企業百科事典 産業の見通し（計算値）", "Japan Company Encyclopedia, industry outlook (calculated)"), name, what],
    [t("年度", "Fiscal year"), t("実績", "Actual"), t("見積もり", "Estimate"), t("それまでの平均", "Average before"), t("会社数", "Companies")],
    ...row.years.map((y) => { const test = o.tests.find((x) => x.month === y.month); return [y.month, y.value, test ? Number(test.estimate.toFixed(2)) : "", test ? Number(test.average.toFixed(2)) : "", y.companies]; }),
    [data.target, "", Number(o.next.toFixed(2)), "", ""],
    [t("外れの平均", "Usual miss"), "", Number(usual.toFixed(2)), Number(o.averageMiss.toFixed(2)), ""],
  ]);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        {choices}
        <section>
          <h2 className="font-serif text-lg font-semibold"><Link href={`/industries/${state.industry}`} className="link-ink">{name}</Link>{t(`の${year(data.target)}`, `, ${year(data.target)}`)}</h2>
          <p className="mt-3 text-sm leading-7"><span className="figures font-serif text-3xl font-semibold">{show(o.next)}</span> <span className="text-muted-foreground">{t(`${what}の見積もり（計算値）`, `${what}, estimated (calculated)`)}</span></p>
          <p className="text-sm leading-7">{t(`過去${o.tests.length}年を同じ方法で見積もると、平均${usual.toFixed(digits)}ポイント、最大${o.worst.toFixed(digits)}ポイント外れました。`, `Tried on the last ${o.tests.length} years, the same method missed by ${usual.toFixed(digits)} points on average and ${o.worst.toFixed(digits)} at most.`)}</p>
          {!o.helped && <p className="mt-1 text-sm leading-6">{!trusted ? t("利益率は、どの業界をまとめて見ても、経済指標を使った見積もりのほうが大きく外れました。そのため指標を使わず、それまでの年度の平均を置いています。", "For profit margins, estimates from the indicators missed by more over all industries together, so the plain average of the years before is shown instead.") : t("この業界では、経済指標を使っても外れが小さくならなかったため、それまでの年度の平均を置いています。", "In this industry the indicators did not reduce the miss, so the plain average of the years before is shown instead.")}</p>}
          <dl className="mt-3 grid gap-x-6 text-sm sm:grid-cols-2">
            {[
              [t(`${year(last.month)}の実績`, `Actual, ${year(last.month)}`), show(last.value), last.companies],
              ...(row.half ? [[t("今年度の上半期の実績", "First half of this year"), show(row.half.value), row.half.companies]] : []),
            ].map(([k, v, c]) => <div key={k} className="flex justify-between gap-3 border-b border-border py-2"><dt className="text-muted-foreground">{k}</dt><dd className="figures text-right whitespace-nowrap">{v} <span className="text-xs text-muted-foreground">{t(`${c}社の中央値`, `median of ${c}`)}</span></dd></div>)}
          </dl>
          {row.half && Math.abs(row.half.value - o.next) > usual && <p className="mt-2 text-sm leading-6">{t(`上半期の実績は、見積もりより${Math.abs(row.half.value - o.next).toFixed(digits)}ポイント${row.half.value > o.next ? "高く" : "低く"}、いつもの外れより離れています。見積もりは上半期の業績を使っていません。`, `The first half is ${Math.abs(row.half.value - o.next).toFixed(digits)} points ${row.half.value > o.next ? "above" : "below"} the estimate, further than the usual miss. The estimate does not use first-half results.`)}</p>}
        </section>
        <Chart years={row.years} o={o} usual={usual} target={data.target} show={show} year={year} label={`${name} ${what}`} t={t} />
      </div>

      <section>
        <h2 className="font-serif text-lg font-semibold">{t("過去の答え合わせ", "How past years turned out")}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("その年度より前の数字だけを使って見積もり、あとから出た実績と比べたものです。", "Each year was estimated from earlier years only, then set beside what was later filed.")}</p>
        <table className="mt-3 w-full max-w-xl text-right text-sm">
          <thead><tr className="border-b border-foreground/40 align-bottom text-xs">{[t("年度", "Fiscal year"), t("実績", "Actual"), t("見積もり", "Estimate"), t("外れ", "Miss"), t("平均だけの場合の外れ", "Miss of the plain average")].map((h, i) => <th key={h} scope="col" className={`py-2 font-medium ${i === 0 ? "text-left" : "pl-2"}`}>{h}</th>)}</tr></thead>
          <tbody>
            {table.map((r) => <tr key={r.month} className="border-b border-border/70"><td className="figures py-1.5 text-left whitespace-nowrap">{year(r.month)}</td>{[signed(r.actual, digits), signed(r.estimate, digits), Math.abs(r.actual - r.estimate).toFixed(digits), Math.abs(r.actual - r.average).toFixed(digits)].map((v, i) => <td key={i} className="figures py-1.5 pl-2">{v}</td>)}</tr>)}
            <tr className="font-medium"><td className="py-1.5 text-left">{t("外れの平均", "Average miss")}</td><td /><td /><td className="figures py-1.5 pl-2">{o.miss.toFixed(digits)}</td><td className="figures py-1.5 pl-2">{o.averageMiss.toFixed(digits)}</td></tr>
          </tbody>
        </table>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => download("csv")}>CSV</button>
          <button type="button" className={button} onClick={() => download("xlsx")}>Excel</button>
          <SaveToNotebook make={() => ({
            kind: "view", title: t(`${name}の見通し（${year(data.target)}）`, `Outlook for ${name} (${year(data.target)})`), href: `/indicators/outlook/#i=${[state.industry, state.measure, state.indicator].join(",")}`,
            detail: [t(`${what}の見積もり ${show(o.next)}（計算値）`, `${what}, estimated ${show(o.next)} (calculated)`), t(`過去${o.tests.length}年の外れは平均${usual.toFixed(digits)}、最大${o.worst.toFixed(digits)}ポイント`, `Past ${o.tests.length} years: missed by ${usual.toFixed(digits)} on average, ${o.worst.toFixed(digits)} at most`), t("業界の中央値の見積もりで、個別の会社の見積もりではない。", "About an industry’s middle company, not any one company.")].join("\n"),
            source: t("有価証券報告書・半期報告書（EDINET）と公的統計から日本企業百科事典が計算", "Calculated by 日本企業百科事典 from EDINET filings and public statistics"),
          })} />
        </div>
      </section>

      {o.helped && (
        <section>
          <h2 className="font-serif text-lg font-semibold">{t("見積もりを動かしている指標", "What moves the estimate")}</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{t(`過去の平均${show(o.next - pushes.reduce((a, p) => a + p.push, 0))}から見積もり${show(o.next)}までを、${n}件の指標に分けたうちの大きいものです。過去の関係に当てはめた計算で、原因を示すものではありません。`, `The largest parts, out of ${n} indicators, of the way from the past average ${show(o.next - pushes.reduce((a, p) => a + p.push, 0))} to the estimate ${show(o.next)}. A calculation from past relations, not causes.`)}</p>
          <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {([[t("上げている", "Raising it"), up], [t("下げている", "Lowering it"), down]] as const).map(([title, list]) => list.length > 0 && (
              <div key={title}><h3 className="text-sm font-medium">{title}</h3>
                <ul>{list.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 border-b border-border/70 text-sm"><Link href={`/indicators/${p.id}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{nameOf(p.id)}</Link><span className="figures whitespace-nowrap">{signed(p.push, 2)}</span></li>)}</ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-serif text-lg font-semibold">{t("指標がこう動いたら", "If an indicator moved")}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t(`指標を1つ選び、同じ年度の${name}の数字とどう一緒に動いてきたかを見ます。動く幅を入れると、過去の関係に当てはめた大きさを計算します。`, `Pick one indicator to see how it moved with ${name} in the same fiscal years, and enter a change to see its size under that past relation.`)}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm"><span className="font-medium">{t("経済指標", "Indicator")}</span><select className={`${field} mt-1`} value={state.indicator} onChange={(e) => set({ indicator: e.target.value })}>{data.indicators.map((i) => <option key={i.id} value={i.id}>{t(i.name, i.nameEn)}</option>)}</select></label>
          <label className="block text-sm"><span className="font-medium">{t("仮に動く幅", "Assumed change")}</span> <span className="text-xs text-muted-foreground">{chosen.difference ? t(chosen.unit, chosen.unitEn) : "%"}</span><input type="number" step="any" inputMode="decimal" className={`${field} figures mt-1`} value={step} onChange={(e) => setAssumed(e.target.value)} /></label>
        </div>
        {link ? (
          <>
            {Number.isFinite(amount) && (() => {
              const [a, b] = [link.low * amount, link.high * amount].sort((p, q) => p - q);
              return (
                <p className="mt-4 text-sm leading-7"><span className="figures font-serif text-2xl font-semibold">{signed(link.slope * amount, digits)}{t("ポイント", " pts")}</span> <span className="text-muted-foreground">{t(`${what}の違い（計算値）`, `difference in ${what.toLowerCase()} (calculated)`)}</span><br />
                  {t(`95%の幅は${signed(a!, digits)}〜${signed(b!, digits)}ポイント、${link.n}年分、相関係数${signed(link.r)}。`, `95% range ${signed(a!, digits)} to ${signed(b!, digits)} points; ${link.n} years; correlation ${signed(link.r)}.`)}{a! < 0 && b! > 0 && t("幅が0をまたぐため、上がるとも下がるとも言えません。", " The range includes zero, so not even the direction can be told.")}
                </p>
              );
            })()}
            <div className="mt-4"><Scatter points={pairs.map((p) => ({ key: p.month, text: `${year(p.month)} ${signed(p.x, 1)} / ${signed(p.y, digits)}`, x: p.x, y: p.y }))} line={{ slope: link.slope, intercept: link.intercept, r2: link.r ** 2, n: link.n }} x={`${t(chosen.name, chosen.nameEn)} ${change}`} y={`${what}${state.measure === "revenue" ? t("（%）", " (%)") : t("（ポイント）", " (points)")}`} label={t(`${name}と${chosen.name}の散布図、${link.n}年分`, `Scatter of ${name} and ${chosen.nameEn}, ${link.n} years`)} /></div>
          </>
        ) : <p className="mt-3 text-sm text-muted-foreground">{t("両方の数字がそろう年度が足りません。", "Too few years have both figures.")}</p>}
        {topics.map((x) => { const [m, c] = x.shares[state.industry]!; return <p key={x.id} className="mt-3 text-sm leading-6">{t(`この業界では、${c}社のうち${m}社が、有価証券報告書の「事業等のリスク」に「${x.term}」を書いています。`, `In this industry, ${m} of ${c} companies write “${x.term}” in the business risks section of their annual report.`)} <Link href={`/indicators/industries/#${x.id}`} className="link-ink">{t("会社と原文を見る", "See the companies")}</Link></p>; })}
        <p className="mt-3 text-xs leading-5 text-muted-foreground">{t(`指標は${n}件あり、次々に試すと、関係がなくても強くそろって見えるものが必ずいくつか出ます。ほかの要因は一定と考えた計算です。`, `With ${n} indicators to try, some will look strongly related by chance alone. Everything else is assumed unchanged.`)}</p>
      </section>

      <section>
        <h2 className="font-serif text-lg font-semibold">{t("いまの経済と動きが近かった年度", "Past years most like the present")}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t(`${n}件の指標の前年からの変化を、公表済みの月までそろえて比べ、いちばん近い2つの年度です。`, `The two years whose changes in ${n} indicators, up to the same time of year, are closest to now.`)}</p>
        <ul className="mt-3 max-w-xl text-sm">{read.similar.map(({ month }) => { const y = row.years.find((r) => r.month === month)!; return <li key={month} className="flex justify-between gap-3 border-b border-border py-2"><span>{year(month)}</span><span className="figures">{t(`${name}の実績 `, "Actual ")}{show(y.value)}</span></li>; })}</ul>
      </section>
    </div>
  );
}

/** Actual years as a line, past estimates as open dots, the year ahead as a dot with the usual miss around it. One axis. */
function Chart({ years, o, usual, target, show, year, label, t }: { years: YearValue[]; o: Outlook; usual: number; target: string; show: (v: number) => string; year: (m: string) => string; label: string; t: (ja: string, en: string) => string }) {
  const frame = useRef<HTMLElement>(null);
  const [W, setWidth] = useState(720);
  const [on, setOn] = useState<string | null>(null);
  useEffect(() => {
    if (!frame.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry!.contentRect.width))));
    watch.observe(frame.current);
    return () => watch.disconnect();
  }, []);
  const H = 230;
  const months = [...years.map((y) => y.month), target];
  const values = [...years.map((y) => y.value), ...(o.helped ? o.tests.map((r) => r.estimate) : []), o.next - usual, o.next + usual, 0];
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (m: string) => 44 + (months.indexOf(m) / (months.length - 1)) * (W - 62);
  const y = (v: number) => 12 + (1 - (v - low) / (high - low || 1)) * (H - 44);
  const said = (m: string) => o.tests.find((r) => r.month === m);
  const now = on === target ? `${year(target)} ${t("見積もり", "estimate")} ${show(o.next)}（${show(o.next - usual)}〜${show(o.next + usual)}）`
    : on ? `${year(on)} ${t("実績", "actual")} ${show(years.find((r) => r.month === on)!.value)}${o.helped && said(on) ? ` / ${t("見積もり", "estimate")} ${show(said(on)!.estimate)}` : ""}` : "";
  const digits = high - low < 10 ? 1 : 0;
  return (
    <figure ref={frame}>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-foreground" aria-hidden />{t("実績", "Actual")}</span>
        {o.helped && <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2" style={{ borderColor: "var(--chart-revenue)" }} aria-hidden />{t("当時の見積もり", "Estimate at the time")}</span>}
        <span className="inline-flex items-center gap-1.5"><span className="h-3.5 w-2 rounded-sm opacity-30" style={{ background: "var(--chart-revenue)" }} aria-hidden />{t("次の年度の見積もりと、外れの平均の幅", "Next year’s estimate ± usual miss")}</span>
      </figcaption>
      <p className="figures mt-1 min-h-5 text-xs" aria-live="polite">{now}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full touch-pan-y" role="img" aria-label={`${label} ${year(years[0]!.month)} ${show(years[0]!.value)} – ${year(years.at(-1)!.month)} ${show(years.at(-1)!.value)}, ${year(target)} ${show(o.next)}`}
        onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); const at = Math.round((((e.clientX - box.left) / box.width) * W - 44) / ((W - 62) / (months.length - 1))); setOn(months[Math.max(0, Math.min(months.length - 1, at))]!); }} onPointerLeave={() => setOn(null)}>
        {[low, (low + high) / 2, high].map((v) => <g key={v}><line x1={44} x2={W - 8} y1={y(v)} y2={y(v)} stroke="var(--border)" /><text x={38} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{v.toFixed(digits)}</text></g>)}
        <line x1={44} x2={W - 8} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" />
        {months.map((m, i) => (i % 2 === 1 || W > 560) && <text key={m} x={x(m)} y={H - 8} textAnchor={m === target ? "end" : "middle"} dx={m === target ? 10 : 0} className="fill-muted-foreground text-[11px]">{m.slice(0, 4)}</text>)}
        {on && <line x1={x(on)} x2={x(on)} y1={8} y2={H - 28} stroke="var(--muted-foreground)" strokeDasharray="3 3" />}
        <rect x={x(target) - 6} width={12} y={y(o.next + usual)} height={y(o.next - usual) - y(o.next + usual)} rx={3} fill="var(--chart-revenue)" opacity="0.3" />
        <path d={years.map((r, i) => `${i === 0 ? "M" : "L"}${x(r.month).toFixed(1)},${y(r.value).toFixed(1)}`).join("")} fill="none" stroke="var(--foreground)" strokeWidth="2" strokeLinejoin="round" />
        {years.map((r) => <circle key={r.month} cx={x(r.month)} cy={y(r.value)} r={4} fill="var(--foreground)" stroke="var(--background)" strokeWidth="2" />)}
        {o.helped && o.tests.map((r) => <circle key={r.month} cx={x(r.month)} cy={y(r.estimate)} r={4.5} fill="var(--background)" stroke="var(--chart-revenue)" strokeWidth="2" />)}
        <circle cx={x(target)} cy={y(o.next)} r={5} fill="var(--chart-revenue)" stroke="var(--background)" strokeWidth="2" />
      </svg>
    </figure>
  );
}
