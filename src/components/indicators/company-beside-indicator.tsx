"use client";

// A Client Component: the company and the indicator are the reader's choice, and the arithmetic runs here; nothing chosen is sent (JCE-442).

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { load, Scatter, signed, type CompareSeries } from "@/components/indicators/panel";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { useEnglish } from "@/hooks/use-english";
import { regionOf } from "@/lib/business-cycles";
import type { CompareLightIndex } from "@/lib/compare";
import { companyYearShardOf, LAGS, MEASURES, MIN_YEAR_PAIRS, readPairs, yearPairs, type CompanyYears, type Measure } from "@/lib/company-years";
import { displayCompanyName } from "@/lib/company-name";
import { isDifference } from "@/lib/series-math";
import { saveTable } from "@/lib/tool-csv";

type State = { company: string; indicator: string; measure: Measure; lag: number };
const START: State = { company: "honda", indicator: "usd-jpy", measure: "revenue", lag: 0 };
const field = "min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const button = "min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground";

function decode(hash: string, known: Set<string>): State | null {
  if (!hash.startsWith("#c=")) return null;
  const [company, indicator, measure, lag] = decodeURIComponent(hash.slice(3)).split(",");
  if (!company || !/^[a-z0-9-]+$/.test(company)) return null;
  return {
    company, indicator: indicator && known.has(indicator) ? indicator : "",
    measure: MEASURES.includes(measure as Measure) ? (measure as Measure) : "revenue", lag: LAGS.includes(Number(lag) as (typeof LAGS)[number]) ? Number(lag) : 0,
  };
}

/** `linked`: the indicators each industry's own page already shows (industry-indicators.json), offered first. */
export function CompanyBesideIndicator({ series: packed, linked }: { series: CompareSeries[]; linked: Record<string, string[]> }) {
  const l = useEnglish();
  const { en, t, company: companyEn, label } = l;
  const series = useMemo(() => new Map(packed.map((s) => [s.id, load(s)])), [packed]);
  const [state, setState] = useState<State | null>(null);
  const [light, setLight] = useState<CompareLightIndex | null>(null);
  const [shards, setShards] = useState<Record<number, CompanyYears[]>>({});
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    // The address is known only in the browser; a promise callback, as in the compare tool.
    void Promise.resolve(decode(window.location.hash, new Set(packed.map((s) => s.id))) ?? START).then(setState);
    fetch("/compare-index.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(setLight, () => setFailed(true));
  }, [packed]);

  const shard = state ? companyYearShardOf(state.company) : null;
  useEffect(() => {
    if (shard === null || shards[shard]) return;
    let live = true;
    fetch(`/company-years/${shard}.json`).then((r) => (r.ok ? (r.json() as Promise<CompanyYears[]>) : Promise.reject(new Error(String(r.status))))).then(
      (rows) => live && setShards((s) => ({ ...s, [shard]: rows })),
      () => live && setFailed(true),
    );
    return () => { live = false; };
  }, [shard, shards]);

  if (failed) return <p className="text-sm text-muted-foreground">{t("データを読み込めませんでした。通信状態を確かめて、もう一度開いてください。", "The data could not be loaded. Check your connection and open the page again.")}</p>;
  if (!state || !light || shard === null || !shards[shard]) return <p className="text-sm text-muted-foreground">{t("読み込んでいます…", "Loading…")}</p>;

  const row = shards[shard].find((c) => c.id === state.company);
  const offered = (row?.industry && linked[row.industry]) || [];
  const s = series.get(state.indicator || offered[0] || START.indicator)!;
  const set = (part: Partial<State>) => {
    const next = { ...state, indicator: s.id, ...part };
    setState(next);
    window.history.replaceState(window.history.state, "", `#c=${[next.company, next.indicator, next.measure, next.lag].join(",")}`);
  };
  const nameOf = (id: string, name: string) => companyEn(id, displayCompanyName(name));
  const q = query.trim();
  const matches = q === "" ? [] : light.rows.filter((r) => r.id !== state.company && (r.name.includes(q) || (en && companyEn(r.id, "").toLowerCase().includes(q.toLowerCase())))).slice(0, 8);

  const measureText: Record<Measure, string> = {
    revenue: t(`${row?.revenueLabel ?? "売上高"}の前期比（%）`, `${row ? label(row.revenueLabel) : "Revenue"}, change on the year before (%)`),
    "profit-margin": t(`${row?.profitLabel ?? "利益"}の利益率の前年差（ポイント）`, `${row?.profitLabel ? label(row.profitLabel) : "Profit"} as a share of revenue, change (points)`),
    "net-margin": t("純利益率の前年差（ポイント）", "Net margin, change (points)"),
  };
  const lagText = (n: number) => (n === 0 ? t("会社の事業年度と同じ12か月", "The same twelve months as the fiscal year") : t(`${n}か月前までの12か月`, `The twelve months ending ${n} months earlier`));
  const change = isDifference(s) ? t(`前の12か月との差（${s.unit}）`, `difference from the twelve months before (${s.unitEn})`) : t("前の12か月比（%）", "change on the twelve months before (%)");
  const rows = row ? yearPairs(row, s, state.measure, state.lag) : [];
  const reading = readPairs(rows);
  const monthText = (end: string) => t(`${end.slice(0, 4)}年${Number(end.slice(5))}月期`, `FY to ${end}`);
  const href = `/indicators/company/#c=${[state.company, s.id, state.measure, state.lag].join(",")}`;
  const measures = MEASURES.filter((m) => row && (m === "revenue" || (row.margins && (m === "net-margin" || row.profitLabel !== null))));
  const skipped = row ? row.years.length - 1 - rows.length : 0;
  const download = (format: "csv" | "xlsx") => saveTable(`${state.company}-${s.id}`, format, [
    [t("日本企業百科事典 会社の業績と経済指標", "Japan Company Encyclopedia, results beside an indicator"), row!.name],
    [t("出典", "Source"), t("有価証券報告書（EDINET）", "Annual securities reports (EDINET)"), t(s.source, s.sourceEn)],
    [t("指標の期間", "Indicator period"), lagText(state.lag)],
    [t("決算期", "Fiscal year"), `${t(s.name, s.nameEn)} ${change}`, measureText[state.measure]],
    ...rows.map((r) => [r.end, r.indicator, r.company]),
  ]);

  return (
    <div className="space-y-8">
      <section aria-label={t("条件", "Choices")} className="space-y-4">
        <div>
          <label className="block text-sm"><span className="font-medium">{t("会社", "Company")}</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={row ? nameOf(row.id, row.name) : t("会社名で探す", "Search by company name")} className={`${field} mt-1`} />
          </label>
          {matches.length > 0 && <ul className="mt-1 divide-y divide-border rounded-md border border-border">{matches.map((r) => <li key={r.id}><button type="button" className="min-h-11 w-full px-3 text-left text-sm hover:bg-muted" onClick={() => { set({ company: r.id, indicator: "", measure: "revenue" }); setQuery(""); }}>{nameOf(r.id, r.name)}</button></li>)}</ul>}
          {q !== "" && matches.length === 0 && <p className="mt-1 text-sm text-muted-foreground">{t("該当する会社がありません。", "No company matches.")}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm"><span className="font-medium">{t("経済指標", "Indicator")}</span>
            <select className={`${field} mt-1`} value={s.id} onChange={(e) => set({ indicator: e.target.value })}>
              {offered.length > 0 && <optgroup label={t("この会社の業界のページに載せている指標", "Shown on this company’s industry page")}>{offered.map((id) => <option key={`o-${id}`} value={id}>{t(series.get(id)!.name, series.get(id)!.nameEn)}</option>)}</optgroup>}
              {([["japan", "日本・為替", "Japan and the exchange rate"], ["us", "米国・原油", "United States and crude oil"], ["world", "欧州・中国・G7", "Euro area, China, G7"]] as const).map(([region, ja, enName]) => <optgroup key={region} label={t(ja, enName)}>{[...series.values()].filter((x) => regionOf(x.id) === region && !offered.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{t(x.name, x.nameEn)}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="block text-sm"><span className="font-medium">{t("会社の数字", "Company figure")}</span><select className={`${field} mt-1`} value={state.measure} onChange={(e) => set({ measure: e.target.value as Measure })}>{measures.map((m) => <option key={m} value={m}>{measureText[m]}</option>)}</select></label>
          <label className="block text-sm"><span className="font-medium">{t("指標の期間", "Indicator period")}</span><select className={`${field} mt-1`} value={state.lag} onChange={(e) => set({ lag: Number(e.target.value) })}>{LAGS.map((n) => <option key={n} value={n}>{lagText(n)}</option>)}</select></label>
        </div>
      </section>

      {!row ? <p className="text-sm leading-6 text-muted-foreground">{t("この会社は、比べられる年が5年に満たないため、ここでは扱えません。", "This company has fewer than five years on file, too few to compare here.")}</p> : (
        <section>
          <h2 className="font-serif text-lg font-semibold"><Link href={`/companies/${row.id}`} className="link-ink">{nameOf(row.id, row.name)}</Link>{t(" × ", " × ")}<Link href={`/indicators/${s.id}`} className="link-ink">{t(s.name, s.nameEn)}</Link></h2>
          {rows.length === 0 ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("両方の数字がそろう年がありません。四半期の指標は、決算月が3・6・9・12月の会社だけで計算できます。", "There is no year with both figures. A quarterly indicator can be used only where the fiscal year ends in March, June, September or December.")}</p> : (
            <>
              {reading ? (
                <>
                  <p className="mt-3 text-sm leading-7"><span className="figures font-serif text-2xl font-semibold">{signed(reading.correlation.r)}</span> <span className="text-muted-foreground">{t("相関係数（−1〜+1）", "correlation coefficient (−1 to +1)")}</span></p>
                  <dl className="mt-2 grid gap-x-6 text-sm sm:grid-cols-2">
                    {[
                      [t("対象期間", "Period"), `${monthText(rows[0]!.end)}–${monthText(rows.at(-1)!.end)}`],
                      [t("観測数", "Observations"), t(`${rows.length}年分`, `${rows.length} years`)],
                      [t("おおよその95%区間", "Approximate 95% interval"), reading.correlation.low === null ? t("観測数が足りず計算しません", "not computed: too few") : `${signed(reading.correlation.low)} – ${signed(reading.correlation.high!)}`],
                      [t("決定係数", "R²"), `${(reading.line.r2 * 100).toFixed(0)}%`],
                    ].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-border py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="figures text-right">{v}</dd></div>)}
                  </dl>
                  {reading.correlation.low !== null && reading.correlation.low <= 0 && reading.correlation.high! >= 0 && <p className="mt-2 text-sm leading-6">{t("区間が0をまたいでいます。この年数だけでは、関係があるとも無いとも言えません。", "The interval includes zero: this many years cannot say whether the two are related.")}</p>}
                  <div className="mt-5"><Scatter points={rows.map((r) => ({ key: r.end, text: `${monthText(r.end)} ${signed(r.indicator, 1)} / ${signed(r.company, 1)}`, x: r.indicator, y: r.company }))} line={reading.line} x={change} y={measureText[state.measure]} label={t(`${row.name}と${s.name}の散布図、${rows.length}年分`, `Scatter of ${row.name} and ${s.nameEn}, ${rows.length} years`)} /></div>
                </>
              ) : <p className="mt-3 text-sm leading-6 text-muted-foreground">{t(`両方の数字がそろう年が${rows.length}年しかない（${MIN_YEAR_PAIRS}年未満）ため、相関は計算しません。年ごとの数字だけを並べます。`, `Only ${rows.length} years have both figures (fewer than ${MIN_YEAR_PAIRS}), so no correlation is computed; the yearly figures are below.`)}</p>}
              <table className="mt-6 w-full max-w-xl text-sm">
                <thead><tr className="border-b border-foreground/40 text-left align-bottom text-xs"><th scope="col" className="py-2 pr-2 font-medium">{t("決算期", "Fiscal year")}</th><th scope="col" className="py-2 pr-2 text-right font-medium">{t(s.name, s.nameEn)}<span className="block font-normal text-muted-foreground">{change}</span></th><th scope="col" className="py-2 text-right font-medium">{measureText[state.measure]}</th></tr></thead>
                <tbody>{[...rows].reverse().map((r) => <tr key={r.end} className="border-b border-border/70"><td className="figures py-1.5 pr-2 whitespace-nowrap">{monthText(r.end)}</td><td className="figures py-1.5 pr-2 text-right">{signed(r.indicator, isDifference(s) ? 2 : 1)}</td><td className="figures py-1.5 text-right">{signed(r.company, 1)}</td></tr>)}</tbody>
              </table>
              {skipped > 0 && <p className="mt-2 text-xs leading-5 text-muted-foreground">{t(`ほかに${skipped}年は、会計基準・集計範囲・決算期の変更か、どちらかの数字がないため、比べられず入れていません。`, `Another ${skipped} years are left out: the accounting standard, scope or fiscal year-end changed, or a figure is missing.`)}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" className={button} onClick={() => download("csv")}>CSV</button>
                <button type="button" className={button} onClick={() => download("xlsx")}>Excel</button>
                <SaveToNotebook make={() => ({
                  kind: "view", title: t(`${nameOf(row.id, row.name)}と${s.name}`, `${nameOf(row.id, row.name)} and ${s.nameEn}`), href,
                  detail: [`${measureText[state.measure]} × ${change}${t("、", ", ")}${lagText(state.lag)}`, `${monthText(rows[0]!.end)}–${monthText(rows.at(-1)!.end)}${t("、", ", ")}${t(`${rows.length}年分`, `${rows.length} years`)}`, reading ? t(`相関係数 ${signed(reading.correlation.r)}`, `Correlation ${signed(reading.correlation.r)}`) : t("年数が足りず、相関は計算しない", "Too few years for a correlation"), t("相関は因果関係を示しません。", "Correlation does not show cause.")].join("\n"),
                  source: t(`有価証券報告書（EDINET）、${s.source}（${s.updatedAt}取得）`, `Annual securities reports (EDINET); ${s.sourceEn} (retrieved ${s.updatedAt})`),
                })} />
              </div>
            </>
          )}
        </section>
      )}

      <section className="border-t border-border pt-5 text-xs leading-6 text-muted-foreground">
        <p>{t("相関は、2つの数字がそろって動いた度合いです。指標が会社の業績を動かしたという意味でも、今後も続くという意味でもありません。会社の業績には、値上げ・買収・製品の入れ替わりなど、ここにない要因も働きます。", "Correlation is how far two figures moved together. It does not mean the indicator drove the results, nor that it will continue; pricing, acquisitions and new products, none of them shown here, act on results too.")}</p>
        <p>{t("決算の頻度は年1回、指標は月次か四半期です。指標を12か月ごとに平均し、会社の事業年度にそろえています。指標をいくつも試すと、偶然に高い相関が必ず見つかります。", "Results come once a year, indicators monthly or quarterly: the indicator is averaged over twelve months to match the fiscal year. Trying many indicators always turns up a high correlation by chance.")}</p>
        <p>{t("出典：有価証券報告書（EDINET）、", "Sources: annual securities reports (EDINET); ")}{t(s.source, s.sourceEn)}{t(`（${s.updatedAt}取得）。計算は日本企業百科事典。`, ` (retrieved ${s.updatedAt}). Calculations by 日本企業百科事典.`)}</p>
      </section>
    </div>
  );
}
