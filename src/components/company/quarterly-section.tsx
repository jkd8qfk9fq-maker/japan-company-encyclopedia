import { SourceList } from "@/components/sources/source-list";
import type { QuarterlyPoint, QuarterlyView, TrailingYear } from "@/lib/quarterly";
import { formatChange, formatYen } from "@/lib/utils/format";
import type { Source } from "@/types/source";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import type { AnnotationPlacement } from "@/components/annotations/page-annotations";
import type { ReactNode } from "react";

const change = (v: number | null) => (v === null ? null : formatChange(v));
const TRAILING_NOTE = {
  ja: "直近12か月は計算値：前期の通期 − 前期の同じ時点の累計 ＋ 今期の累計。年間に引き伸ばした値や予想ではありません。会計基準・売上の項目・連結の範囲がそろわない会社には表示しません。",
  en: "The latest 12 months are computed: previous full year − cumulative total at the same point last year + cumulative total this year. They are neither annualised nor a forecast, and are not shown where the accounting standard, revenue line or scope of consolidation differs.",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthOf = (iso: string) => ({ ja: `${iso.slice(0, 4)}年${Number(iso.slice(5, 7))}月`, en: `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` });
const SOURCE_NOTE = {
  "edinet-db": { ja: "決算短信（EDINET DB）", en: "Earnings release (EDINET DB)" },
  hanki: { ja: "半期報告書", en: "Half-year report" },
  yuho: { ja: "有価証券報告書", en: "Annual securities report" },
} as const;

/**
 * 四半期の動き (JCE-049), free: the year in progress quarter by quarter, cumulative, against the same point a year
 * earlier. Pairs of bars on one scale per line — last year in grey, this year in ink — so the gap is read from the
 * lengths, and the number says the same. Server-rendered, no script.
 *
 * EDINET DB's terms ask a public service to show its attribution and its disclaimer wherever its data is shown; both
 * are printed under the table whenever a figure here came from it. The disclaimer is kept compact (JCE-156: the
 * site's notes are collected in one place) and the full text lives in /about#notes, linked from here.
 */
/**
 * The 前年同期比 formula note and the source reference, for the page-bottom
 * 注釈・出典 when collected there. The EDINET DB attribution and disclaimer
 * box is not part of this: its terms ask for it wherever the data is shown
 * (JCE-049), so it stays under the table in both placements.
 */
export function quarterlySectionAnnotations(view: QuarterlyView, sources: Source[], trailing: TrailingYear | null): ReactNode[] {
  const sourceIds = [...new Set(view.points.flatMap((p) => p.sourceIds))];
  return [
    <T key="formula" m={{ ja: "前年同期比は計算値：今期の累計 ÷ 前期の同じ時点の累計 − 1（前期が0以下のときは付けません）。＋は増加、▲は減少で、良し悪しではありません。純利益は親会社株主（所有者）に帰属する純利益。通期の行は前期の有価証券報告書の数値です。", en: "Year-on-year change is computed: current cumulative total ÷ cumulative total at the same point in the previous fiscal year − 1 (not shown when the previous fiscal year is 0 or less). + is an increase and ▲ a decrease, not good or bad. Net income is net income attributable to owners of the parent. Full-year rows use figures from the previous fiscal year's annual securities report." }} />,
    ...(trailing ? [<T key="trailing" m={TRAILING_NOTE} />] : []),
    <SourceList key="sources" sources={sources} sourceIds={sourceIds} variant="refs" />,
  ];
}

export function QuarterlySection({
  view,
  trailing,
  sources,
  annotations = "inline",
}: {
  view: QuarterlyView;
  trailing: TrailingYear | null;
  sources: Source[];
  annotations?: AnnotationPlacement;
}) {
  const max = Math.max(1, ...view.points.flatMap((p) => [p.revenue ?? 0, p.priorRevenue ?? 0]));
  const sourceIds = [...new Set(view.points.flatMap((p) => p.sourceIds))];
  return (
    <div className="mb-12">
      <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "四半期の動き（累計）", en: "Quarterly trends (cumulative)" }} /></h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        <span data-l="ja"><F s={view.fiscalYear} />の期首からの累計。濃い棒が今期、薄い棒が前期（{view.priorFiscalYear}）の同じ時点です。
      </span><span data-l="en">Cumulative total from the start of <F s={view.fiscalYear} />. The dark bar is the current fiscal year; the light bar is the same point in the previous fiscal year (<F s={view.priorFiscalYear} />).</span></p>

      <ul className="mt-4 space-y-3" aria-label={`${view.fiscalYear}の売上の累計`}>
        {view.points.map((p) => (
          <Bars key={p.key} point={p} max={max} />
        ))}
      </ul>

      {/* One row per period rather than a table: six columns of 兆・億 figures do not fit a phone. */}
      <dl className="mt-6 divide-y divide-border border-y border-foreground/80 text-sm">
        {view.points.map((p) => (
          <div key={p.key} className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1 py-3 sm:grid-cols-[6rem_1fr_1fr]">
            <dt className="row-span-2 sm:row-span-1">
              <L s={p.label} />
              <span className="mt-0.5 block text-[0.6875rem] text-muted-foreground"><T m={SOURCE_NOTE[(p.source ?? p.priorSource)!]} /></span>
            </dt>
            {/* A missing current figure in this view always means 未発表 (JCE-207): the quarter is not out yet, or —
                on the 通期 row — the annual securities report for the year in progress is not yet filed. The Q3 row
                already said so; the 通期 row showed "—" for the same thing. Net income keeps "—" only where the
                period itself is published but prints no net income line — "not printed" is not "not yet out". */}
            <Figure name="売上" now={p.revenue} prior={p.priorRevenue} delta={p.revenueChange} pending />
            <Figure name="純利益" now={p.netIncome} prior={p.priorNetIncome} delta={p.netIncomeChange} pending={p.key === "fy" || p.revenue === null} />
          </div>
        ))}
      </dl>
      {trailing && (
        <div className="mt-4 rounded-md border border-border bg-card p-4">
          <h4 className="text-xs font-semibold text-muted-foreground">
            <T m={{ ja: `直近12か月（${monthOf(trailing.end).ja}まで・計算値）`, en: `Latest 12 months (to ${monthOf(trailing.end).en}, computed)` }} />
          </h4>
          <dl className="mt-2 grid grid-cols-2 gap-3">
            {[[trailing.revenueLabel, trailing.revenue] as const, ...(trailing.netIncome === null ? [] : [["純利益", trailing.netIncome] as const])].map(([name, value]) => (
              <div key={name}>
                <dt className="text-xs text-muted-foreground"><L s={name} /></dt>
                <dd className="figures mt-0.5 font-serif text-lg font-semibold"><F s={formatYen(value)} /></dd>
              </div>
            ))}
          </dl>
          {annotations === "inline" && <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={TRAILING_NOTE} /></p>}
        </div>
      )}
      {annotations === "inline" && (
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "前年同期比は計算値：今期の累計 ÷ 前期の同じ時点の累計 − 1（前期が0以下のときは付けません）。＋は増加、▲は減少で、良し悪しではありません。純利益は親会社株主（所有者）に帰属する純利益。通期の行は前期の有価証券報告書の数値です。", en: "Year-on-year change is computed: current cumulative total ÷ cumulative total at the same point in the previous fiscal year − 1 (not shown when the previous fiscal year is 0 or less). + is an increase and ▲ a decrease, not good or bad. Net income is net income attributable to owners of the parent. Full-year rows use figures from the previous fiscal year's annual securities report." }} />
      </p>
      )}
      {view.usesEdinetDb && (
        <div className="mt-3 rounded-md border border-border bg-card p-3 text-xs leading-5 text-muted-foreground">
          <p>
            <span data-l="ja">第1・第3四半期の数値は、会社が発表した決算短信を
            <a href="https://edinetdb.jp/" className="mx-0.5 font-medium text-foreground underline underline-offset-2" rel="noopener">
              Powered by EDINET DB
            </a>
            が構造化したデータです（百万円未満は切り捨て）。中間期は半期報告書、通期は有価証券報告書（いずれも EDINET）から。
          </span><span data-l="en">Q1 and Q3 figures are data structured by <a href="https://edinetdb.jp/" className="mx-0.5 font-medium text-foreground underline underline-offset-2" rel="noopener">
              Powered by EDINET DB
            </a> from the earnings releases published by each company (amounts under ¥1 million are rounded down). Interim figures come from semiannual reports, and full-year figures from annual securities reports (both on EDINET).</span></p>
          <p className="mt-1">
            <span data-l="ja">EDINET DB のデータは公開資料を機械的に処理した情報で、投資助言ではありません。誤差が生じることがあるため、重要な判断には決算短信の原本をご確認ください。詳しくは
            <a href="/about#notes" className="mx-0.5 font-medium text-foreground underline underline-offset-2">「データと表示についての注意」</a>
            にまとめています。</span><span data-l="en">EDINET DB data is machine-processed from public documents and is not investment advice. Errors may arise, so for important decisions please check the original earnings release. The full notes are collected in
            <a href="/about#notes" className="mx-0.5 font-medium text-foreground underline underline-offset-2">“Notes on data and presentation”</a>.</span>
          </p>
        </div>
      )}
      {annotations === "inline" && (
        <SourceList sources={sources} sourceIds={sourceIds} variant="refs" className="mt-2" />
      )}
    </div>
  );
}

function Figure({ name, now, prior, delta, pending }: { name: string; now: number | null; prior: number | null; delta: number | null; pending: boolean }) {
  return (
    <dd className="figures min-w-0">
      <span className="text-xs text-muted-foreground"><L s={name} /> </span>
      <span className="font-medium">{now !== null ? <F s={formatYen(now)} /> : pending ? <T m={{ ja: "未発表", en: "Not yet out" }} /> : "—"}</span>
      {delta !== null && <span className="ml-1.5 text-xs">{change(delta)}</span>}
      {prior !== null && <span className="block text-xs text-muted-foreground"><span data-l="ja">前期 <F s={formatYen(prior)} /></span><span data-l="en">Previous FY <F s={formatYen(prior)} /></span></span>}
    </dd>
  );
}

function Bars({ point, max }: { point: QuarterlyPoint; max: number }) {
  const width = (v: number | null) => (v === null || v <= 0 ? 0 : Math.max(1, (v / max) * 100));
  // The figure has its own column: beside the bar in one flex row it squeezed the longest bars, and a full year drew
  // shorter than its own third quarter (JCE-357).
  return (
    <li className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-xs sm:grid-cols-[6rem_1fr]">
      <span className="text-muted-foreground"><L s={point.label} /></span>
      <span className="space-y-1">
        <span className="grid grid-cols-[1fr_7rem] items-center gap-2">
          <span className="block h-2.5 rounded-r-[3px] bg-foreground/25" style={{ width: `${width(point.priorRevenue)}%` }} aria-hidden />
          {point.priorRevenue !== null && <span className="figures shrink-0 text-muted-foreground"><F s={formatYen(point.priorRevenue)} /></span>}
        </span>
        <span className="grid grid-cols-[1fr_7rem] items-center gap-2">
          <span className="block h-2.5 rounded-r-[3px] bg-foreground" style={{ width: `${width(point.revenue)}%` }} aria-hidden />
          <span className="figures shrink-0 font-medium">{point.revenue !== null ? <F s={formatYen(point.revenue)} /> : point.key === "fy" ? "" : <T m={{ ja: "未発表", en: "Not yet out" }} />}</span>
        </span>
      </span>
    </li>
  );
}
