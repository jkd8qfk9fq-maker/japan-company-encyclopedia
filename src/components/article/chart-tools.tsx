"use client";

// A Client Component: the files are made, and the notebook written, in this browser (JCE-444).

import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { FigureImage } from "@/components/tools/figure-image";
import { useEnglish } from "@/hooks/use-english";
import { FIGURE_SIZES } from "@/lib/figure-image";
import { saveTable } from "@/lib/tool-csv";

const HOST = "kigyo-hyakka.com";

/**
 * 「この図のデータを使う」 under a chart or table of an article: its rows as printed, a picture when it has bars, and a
 * place in the notebook. `note` is the chart's own (period, scope, formula); it goes with every copy.
 */
export function ChartTools({ title, path, note, columns, rows, bars }: { title: string; path: string; note: string; columns: string[]; rows: string[][]; /** One number a row, null where none is drawn. */ bars?: (number | null)[] }) {
  const { t, f, label } = useEnglish();
  const source = t("日本企業百科事典の記事。元の数値の出典は記事の末尾", "An article of 日本企業百科事典; the figures’ sources are at its end");
  const name = `${path.split("/").filter(Boolean).at(-1)}-${rows.length}`;
  const table = () => [[title], [t("注記", "Note"), note], [t("記事", "Article"), `https://${HOST}${path}/`], columns, ...rows];
  const button = "min-h-11 rounded-full border border-current/25 px-4 text-xs hover:border-current";
  const drawn = bars?.some((v) => v !== null) ? rows.map((r, i) => ({ label: label(r[0]!), value: bars[i]!, text: f(r[1] ?? "") })) : [];
  return (
    <details className="mt-3 text-sm print:hidden">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs underline decoration-current/30 underline-offset-4">{t("この図のデータを使う", "Use this data")}</summary>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" className={button} onClick={() => saveTable(name, "csv", table())}>CSV</button>
        <button type="button" className={button} onClick={() => saveTable(name, "xlsx", table())}>Excel</button>
        <SaveToNotebook className={`${button} inline-flex items-center gap-2`} make={() => ({ kind: "view", title, href: `${path}/`, detail: [...rows.slice(0, 10).map((r) => r.filter(Boolean).join(" ")), note].join("\n"), source })} />
      </div>
      {drawn.length > 0 && <FigureImage name={name} make={(size) => ({ title, subtitle: drawn.length > FIGURE_SIZES[size].rows ? t(`${drawn.length}件のうち、上から${FIGURE_SIZES[size].rows}件`, `The first ${FIGURE_SIZES[size].rows} of ${drawn.length}`) : t(`${drawn.length}件`, `${drawn.length} rows`), bars: drawn.slice(0, FIGURE_SIZES[size].rows), notes: [note, source], site: `${t("日本企業百科事典", "Encyclopedia of Japanese Companies")} ${HOST}${path}/` })} />}
    </details>
  );
}
