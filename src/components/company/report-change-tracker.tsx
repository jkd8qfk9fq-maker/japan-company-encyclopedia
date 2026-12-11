"use client";

import { useState } from "react";
import type { PeriodComparison, PeriodChangeRow } from "@/lib/period-change";
import { formatYen } from "@/lib/utils/format";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { StackedRows } from "./stacked-rows";

/**
 * The change-point switch of the performance chapter (JCE-205): the reader picks one earlier year of the
 * printed five-year series and sees it beside the latest — the two printed values, their difference and the
 * change between them, all computed in src/lib/period-change.ts under the summary's comparability rule.
 * Client only for the year selection; every figure arrives computed from the server, and nothing here is
 * stored. The default is three periods back where the series reaches that far — the "what changed since
 * three years ago" the switch exists for — and the oldest year where it does not.
 */

const percent = (v: number) => `${(v * 100).toFixed(1).replace("-", "−")}%`;
const signedPercentChange = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}%`;
const signedPoints = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}`;
const signedYen = (v: number) => (v > 0 ? `+${formatYen(v)}` : formatYen(v));
const signedPeople = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("ja-JP")}`;

function valueText(row: PeriodChangeRow, value: number | null): string {
  if (value === null) return "—";
  if (row.kind === "ratio") return percent(value);
  if (row.kind === "people") return value.toLocaleString("ja-JP");
  return formatYen(value);
}

function diffText(row: PeriodChangeRow): string {
  if (row.diff === null) return "—";
  if (row.kind === "ratio") return signedPoints(row.diff);
  if (row.kind === "people") return signedPeople(row.diff);
  return signedYen(row.diff);
}

export function ReportChangeTracker({ options }: { options: PeriodComparison[] }) {
  const fallback = options.find((o) => o.periodsBack === 3) ?? options.at(-1)!;
  const [selected, setSelected] = useState(fallback.basePeriodEnd);
  const current = options.find((o) => o.basePeriodEnd === selected) ?? fallback;

  return (
    <div className="mt-6 rounded-xl border border-border bg-card p-4 md:p-6">
      <h3 className="font-serif text-base font-semibold">
        <T m={{ ja: "比べる年を変える（変化点）", en: "Change the comparison year (change points)" }} />
      </h3>
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "選んだ期と最新期を並べます。金額は印字値、比率・差・変化率は計算値です。", en: "The selected year is placed beside the latest year. Amounts are printed values; ratios, differences and change rates are computed values." }} />
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="比べる年">
        {options.map((o) => (
          <button
            key={o.basePeriodEnd}
            type="button"
            aria-pressed={o.basePeriodEnd === current.basePeriodEnd}
            onClick={() => setSelected(o.basePeriodEnd)}
            className={`inline-flex min-h-11 items-center rounded-full border px-3 py-1.5 text-sm whitespace-nowrap ${o.basePeriodEnd === current.basePeriodEnd ? "border-transparent bg-navy font-medium text-white" : "border-border hover:bg-muted"}`}
          >
            <F s={o.baseFiscalYear} />
            <span className="ml-1.5 text-xs opacity-75">
              <span data-l="ja">{o.periodsBack}期前</span>
              <span data-l="en">{o.periodsBack} {o.periodsBack === 1 ? "period" : "periods"} ago</span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-4 hidden overflow-x-auto md:block print:block">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">
            <T m={{ ja: "選んだ期と最新期の比較（差と変化率は計算値）", en: "Comparison of the selected year and the latest year (differences and change rates are computed values)" }} />
          </caption>
          <thead>
            <tr className="border-b border-foreground/40 text-left">
              <th scope="col" className="sticky left-0 bg-card py-2 pr-3 font-medium whitespace-nowrap"><T m={{ ja: "項目", en: "Item" }} /></th>
              <th scope="col" className="figures py-2 pr-3 text-right font-medium whitespace-nowrap"><F s={current.baseFiscalYear} /></th>
              <th scope="col" className="figures py-2 pr-3 text-right font-medium whitespace-nowrap"><F s={current.latestFiscalYear} /></th>
              <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap"><T m={{ ja: "差（計算値）", en: "Difference (computed)" }} /></th>
              <th scope="col" className="py-2 text-right font-medium whitespace-nowrap"><T m={{ ja: "変化率（計算値）", en: "Change rate (computed)" }} /></th>
            </tr>
          </thead>
          <tbody>
            {current.rows.map((row) => (
              <tr key={row.key} className="border-b border-border/70">
                <th scope="row" className="sticky left-0 bg-card py-1.5 pr-3 text-left font-normal whitespace-nowrap"><L s={row.label} /></th>
                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">{valueText(row, row.baseValue)}</td>
                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">{valueText(row, row.latestValue)}</td>
                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">
                  {diffText(row)}
                  {row.kind === "ratio" && row.diff !== null && <span className="text-xs text-muted-foreground"> <T m={{ ja: "ポイント", en: "pts" }} /></span>}
                  {row.kind === "people" && row.diff !== null && <span className="text-xs text-muted-foreground"> <T m={{ ja: "人", en: "" }} /></span>}
                </td>
                <td className="figures py-1.5 text-right whitespace-nowrap">{row.changeRate === null ? "—" : signedPercentChange(row.changeRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <StackedRows
        layout="triple"
        className="mt-2"
        rows={current.rows.map((row) => ({
          key: row.key,
          title: <L s={row.label} />,
          cells: [
            { label: <F s={current.baseFiscalYear} />, value: valueText(row, row.baseValue) },
            {
              label: (
                <>
                  <F s={current.latestFiscalYear} />
                  <T m={{ ja: "（最新）", en: " (latest)" }} />
                </>
              ),
              value: valueText(row, row.latestValue),
              strong: true,
            },
            {
              label: <T m={{ ja: "差・変化率（計算値）", en: "Difference / change (computed)" }} />,
              value: (
                <>
                  {diffText(row)}
                  {row.kind === "ratio" && row.diff !== null && <span className="text-xs text-muted-foreground"> <T m={{ ja: "ポイント", en: "pts" }} /></span>}
                  {row.kind === "people" && row.diff !== null && <span className="text-xs text-muted-foreground"> <T m={{ ja: "人", en: "" }} /></span>}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {row.changeRate === null ? "—" : signedPercentChange(row.changeRate)}
                  </span>
                </>
              ),
              strong: true,
            },
          ],
        }))}
      />
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "「—」は、印字値がないか、会計基準や売上の範囲が最新期と異なるため差を計算していない項目です。比率の差はポイントで示します。", en: "\"—\" marks an item with no printed value, or whose difference is not computed because the accounting standard or revenue scope differs from the latest year. Differences of ratios are shown in points." }} />
      </p>
    </div>
  );
}
