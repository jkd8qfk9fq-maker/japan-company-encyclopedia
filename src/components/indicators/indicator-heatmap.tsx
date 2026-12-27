"use client";

// A Client Component: the coefficients are computed in the browser from the series the page holds (JCE-442).

import { useMemo, useState } from "react";
import { signed, type LoadedSeries } from "@/components/indicators/panel";
import { useEnglish } from "@/hooks/use-english";
import { MIN_PAIRS, pairsOf, pearson, toQuarters, transform } from "@/lib/series-math";

const SETS = [
  { ja: "日本の景気", en: "Japan’s economy", ids: ["japan-real-gdp", "japan-business-conditions-coincident", "japan-machinery-orders", "japan-private-consumption", "japan-real-wages", "japan-job-offers-ratio", "boj-tankan-di"] },
  { ja: "物価・金利・為替", en: "Prices, rates and the yen", ids: ["japan-cpi", "japan-cgpi", "japan-import-prices", "usd-jpy", "us-wti-crude-oil", "japan-government-bond-10y", "japan-new-loan-rate"] },
  { ja: "米国と世界", en: "United States and the world", ids: ["us-real-gdp", "us-unemployment-rate", "us-retail-sales", "us-yield-curve", "eurozone-real-gdp", "oecd-leading-china", "japan-exports"] },
];

/** Every pair of seven, year on year and by quarter, so a monthly and a quarterly series can stand in one table. */
export function IndicatorHeatmap({ series, onChoose }: { series: Map<string, LoadedSeries>; onChoose: (a: string, b: string) => void }) {
  const { t } = useEnglish();
  const [picked, setPicked] = useState(0);
  const rows = useMemo(() => {
    const list = SETS[picked]!.ids.map((id) => {
      const s = series.get(id)!;
      const points = s.frequency === "monthly" ? toQuarters(s.points) : s.points;
      return { s, points: transform({ ...s, frequency: "quarterly", points }, "yoy") };
    });
    return list.map((a) => ({ s: a.s, cells: list.map((b) => {
      const pairs = pairsOf(a.points, b.points);
      return { id: b.s.id, n: pairs.length, r: a === b || pairs.length < MIN_PAIRS.quarterly ? null : pearson(pairs.map((p) => p.a), pairs.map((p) => p.b)) };
    }) }));
  }, [series, picked]);
  return (
    <section>
      <h2 className="font-serif text-lg font-semibold">{t("指標どうしの相関の一覧", "Correlations among indicators")}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("収録している全期間の前年同期比（率やDIは差）を四半期にそろえて計算しています。数字を押すと、その2つを上で詳しく見られます。", "Year-on-year changes (differences for rates and DIs) over the full period, by quarter. Select a figure to open that pair above.")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {SETS.map((x, i) => <button key={x.en} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)} className="min-h-11 rounded-full border border-border px-4 text-sm aria-pressed:border-foreground aria-pressed:font-semibold">{t(x.ja, x.en)}</button>)}
      </div>
      <table className="mt-4 w-full max-w-2xl table-fixed border-separate border-spacing-0.5 text-xs">
        <thead><tr><th scope="col" className="w-[34%]"><span className="sr-only">{t("指標", "Indicator")}</span></th>{rows.map((r, i) => <th key={r.s.id} scope="col" className="figures pb-1 text-center font-medium" title={t(r.s.name, r.s.nameEn)}>{i + 1}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.s.id}>
              <th scope="row" className="pr-1 text-left leading-4 font-normal">{i + 1} {t(r.s.name, r.s.nameEn)}</th>
              {r.cells.map((c) => (
                <td key={c.id} className="h-11 p-0">
                  {c.r === null ? <span className="flex h-full items-center justify-center text-muted-foreground">{c.id === r.s.id ? "" : "—"}</span> : (
                    <button type="button" onClick={() => onChoose(r.s.id, c.id)} aria-label={t(`${r.s.name}と${series.get(c.id)!.name} ${signed(c.r)}（観測数${c.n}）`, `${r.s.nameEn} and ${series.get(c.id)!.nameEn} ${signed(c.r)} (n=${c.n})`)}
                      className="figures h-full w-full rounded-sm text-[11px] text-foreground" style={{ backgroundColor: `color-mix(in oklab, var(${c.r > 0 ? "--chart-revenue" : "--muted-foreground"}) ${Math.round(Math.abs(c.r) * 55)}%, transparent)` }}>{signed(c.r, 1)}</button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("色が濃いほど0から離れています（色つきはプラス、灰色はマイナス。符号は数字でも示しています）。多くの組を一度に見れば、偶然に高い値も必ず混ざります。", "The stronger the shade, the further from 0 (colour for plus, grey for minus; the sign is printed too). Looking at many pairs at once always turns up some high values by chance.")}</p>
    </section>
  );
}
