"use client";

// A Client Component: the reader picks the view and the span, and saves the values (JCE-442).

import { useMemo, useState } from "react";
import { HOW, load, Panel, periodOf, axisOf, unitText, type CompareSeries } from "@/components/indicators/panel";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { FigureImage } from "@/components/tools/figure-image";
import { useEnglish } from "@/hooks/use-english";
import { cyclesFor, regionOf } from "@/lib/business-cycles";
import { transform, TRANSFORMS, type Transform } from "@/lib/series-math";
import { saveTable } from "@/lib/tool-csv";

const field = "min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const button = "min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground";

export function IndicatorHistory({ series }: { series: CompareSeries }) {
  const l = useEnglish();
  const { t } = l;
  const s = useMemo(() => load(series), [series]);
  const [how, setHow] = useState<Transform>("level");
  const [years, setYears] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const last = s.points.at(-1)!.date;
  const from = years > 0 ? `${Number(last.slice(0, 4)) - years}${last.slice(4)}` : "";
  const inside = how === "index" || how === "zscore";
  const points = transform({ ...s, points: inside ? s.points.filter((p) => p.date > from) : s.points }, how).filter((p) => p.date > from);
  const dates = axisOf([points], s.frequency);
  const period = periodOf(s.frequency, t);
  const [name, unit, view] = [t(s.name, s.nameEn), unitText(s, how, l), t(HOW[how][0], HOW[how][1])];
  const cycles = cyclesFor(s.id);
  const download = (format: "csv" | "xlsx") => saveTable(s.id, format, [
    [t("日本企業百科事典 経済指標", "Japan Company Encyclopedia, economic indicators"), name],
    [t("出典", "Source"), t(s.source, s.sourceEn)],
    [t("取得日", "Retrieved"), s.updatedAt],
    [t("期間の初日", "Period start"), `${view} (${unit})`],
    ...points.map((p) => [p.date, p.value]),
  ]);
  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-medium">{t("見方", "View as")}</span><select className={`${field} mt-1`} value={how} onChange={(e) => setHow(e.target.value as Transform)}>{TRANSFORMS.map((k) => <option key={k} value={k}>{t(HOW[k][0], HOW[k][1])}</option>)}</select></label>
        <label className="block text-sm"><span className="font-medium">{t("期間", "Period")}</span><select className={`${field} mt-1`} value={years} onChange={(e) => setYears(Number(e.target.value))}>{[0, 5, 10, 15, 20].map((n) => <option key={n} value={n}>{n === 0 ? t(`すべて（${period(s.points[0]!.date)}から）`, `All (from ${period(s.points[0]!.date)})`) : t(`直近${n}年`, `Last ${n} years`)}</option>)}</select></label>
      </div>
      {points.length > 1 ? <Panel points={points} dates={dates} hover={hover} onHover={setHover} name={name} unit={unit} period={period} cycles={cycles} height={230} /> : <p className="text-sm text-muted-foreground">{t("この見方では計算できません（率やマイナスのある指標は、100を基準にした指数にできません）。", "Cannot be shown this way (a rate, or a series with negative values, has no index on a base of 100).")}</p>}
      {cycles.length > 0 && <p className="text-xs leading-5 text-muted-foreground">{regionOf(s.id) === "us" ? t("灰色の帯は米国の景気後退期（NBERの日付、FRED収録）。", "Grey bands are U.S. recessions (NBER dates, via FRED).") : t("灰色の帯は日本の景気後退期（内閣府の景気基準日付）。", "Grey bands are Japan’s recessions (Cabinet Office reference dates).")}{t("山と谷は何年もあとに決まるため、最近の期間には帯がないことがあります。", " Turning points are set years later, so a recent one may have no band yet.")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={() => download("csv")}>CSV</button>
        <button type="button" className={button} onClick={() => download("xlsx")}>Excel</button>
        <SaveToNotebook make={() => ({ kind: "view", title: name, href: `/indicators/${s.id}/`, detail: [`${view}${t("、", ", ")}${unit}`, points.length > 0 ? `${period(points[0]!.date)}–${period(points.at(-1)!.date)}` : "", points.length > 0 ? t(`最新 ${points.at(-1)!.value.toLocaleString("ja-JP", { maximumFractionDigits: 2 })}`, `Latest ${points.at(-1)!.value.toLocaleString("ja-JP", { maximumFractionDigits: 2 })}`) : ""].filter(Boolean).join("\n"), source: t(`${s.source}（${s.updatedAt}取得）`, `${s.sourceEn} (retrieved ${s.updatedAt})`) })} />
      </div>
      {points.length > 1 && <FigureImage name={s.id} make={() => ({ title: name, subtitle: `${view}${t("、", ", ")}${period(dates[0]!)}–${period(dates.at(-1)!)}`, lines: [{ name, unit, points }], notes: [t(`出典：${s.source}`, `Source: ${s.sourceEn}`)], site: t(`日本企業百科事典 kigyo-hyakka.com/indicators/${s.id}/`, `Encyclopedia of Japanese Companies, kigyo-hyakka.com/indicators/${s.id}/`) })} />}
    </div>
  );
}
