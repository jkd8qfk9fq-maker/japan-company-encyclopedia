import { SourceList } from "@/components/sources/source-list";
import type { CompanyMetrics as Metrics } from "@/lib/company-metrics";
import type { Source } from "@/types/source";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import type { AnnotationPlacement } from "@/components/annotations/page-annotations";
import type { ReactNode } from "react";

/**
 * 比較の目安 (JCE-038): the figures readers line companies up by. Ratios are computed from printed figures and say
 * so, with their formula; 平均年間給与 and 平均勤続年数 are the filing company's own (提出会社), as the filing prints
 * them. A figure the entry does not have is left out, not shown as a dash.
 */
/**
 * The formula notes, the 計算値 definition and the source reference, for the
 * page-bottom 注釈・出典 when collected there. The fiscal year beside each
 * value stays in the body in both placements.
 */
export function companyMetricsAnnotations(metrics: Metrics, sources: Source[]): ReactNode[] {
  const w = metrics.workforce;
  const s = metrics.shareFacts;
  const sourceIds = [
    ...new Set([
      ...(metrics.netProfitMargin?.sourceIds ?? []),
      ...(metrics.overseasSalesRatio?.sourceIds ?? []),
      ...(metrics.operatingMargin?.sourceIds ?? []),
      ...(metrics.equityRatio?.sourceIds ?? []),
      ...(metrics.rdRatio?.sourceIds ?? []),
      ...(w?.sourceIds ?? []),
      ...(s?.sourceIds ?? []),
    ]),
  ];
  const ratioNotes = [
    { key: "operating-margin", title: "営業利益率", en: "Operating margin", ratio: metrics.operatingMargin },
    { key: "equity-ratio", title: "自己資本比率", en: "Equity ratio", ratio: metrics.equityRatio },
    { key: "rd-ratio", title: "研究開発費率", en: "R&D ratio", ratio: metrics.rdRatio },
  ];
  return [
    ...(metrics.netProfitMargin
      ? [
          <span key="net-margin">
            <span data-l="ja">純利益率（計算値）：{metrics.netProfitMargin.formula}（{metrics.netProfitMargin.fiscalYear}）</span>
            <span data-l="en">Net margin (computed): {metrics.netProfitMargin.formula} ({metrics.netProfitMargin.fiscalYear})</span>
          </span>,
        ]
      : []),
    ...(metrics.overseasSalesRatio
      ? [
          <span key="overseas-ratio">
            <span data-l="ja">海外売上高比率（計算値）：{metrics.overseasSalesRatio.formula}（{metrics.overseasSalesRatio.fiscalYear}）</span>
            <span data-l="en">Overseas revenue ratio (computed): {metrics.overseasSalesRatio.formula} ({metrics.overseasSalesRatio.fiscalYear})</span>
          </span>,
        ]
      : []),
    ...ratioNotes.flatMap(({ key, title, en, ratio }) =>
      ratio
        ? [
            <span key={key}>
              <span data-l="ja">{title}（計算値）：{ratio.formula}（{ratio.fiscalYear}）</span>
              <span data-l="en">{en} (computed): {ratio.formula} ({ratio.fiscalYear})</span>
            </span>,
          ]
        : [],
    ),
    <span key="definition">
      <span data-l="ja">「計算値」は有価証券報告書に印字された数値から当サイトが計算したものです。
      {w && <T m={{ ja: "給与・平均年齢・勤続年数と人的資本開示の各比率は提出会社（グループ全体ではない）の値です。男女の賃金の差異は男性の平均賃金を100とした女性の平均賃金の割合です。", en: "Salary, average age, years of service and the human-capital ratios are for the filing company alone, not the whole group. The gender wage gap is women's average wage with men's set to 100." }} />}
      {s && <T m={{ ja: "1株当たり配当額と発行済株式総数は有価証券報告書に印字された値で、いまの株価・時価総額・配当利回りは扱いません。", en: "Dividend per share and total shares issued are values printed in the annual securities report. Current share price, market capitalization and dividend yield are not covered." }} />}</span><span data-l="en">&quot;Computed&quot; means calculated by this site from values printed in the annual securities report. {w && <T m={{ ja: "給与・平均年齢・勤続年数と人的資本開示の各比率は提出会社（グループ全体ではない）の値です。男女の賃金の差異は男性の平均賃金を100とした女性の平均賃金の割合です。", en: "Salary, average age, years of service and the human-capital ratios are for the filing company alone, not the whole group. The gender wage gap is women's average wage with men's set to 100." }} />}{s && <T m={{ ja: "1株当たり配当額と発行済株式総数は有価証券報告書に印字された値で、いまの株価・時価総額・配当利回りは扱いません。", en: "Dividend per share and total shares issued are values printed in the annual securities report. Current share price, market capitalization and dividend yield are not covered." }} />}</span>
    </span>,
    ...(sourceIds.length > 0
      ? [<SourceList key="sources" sources={sources} sourceIds={sourceIds} variant="refs" />]
      : []),
  ];
}

export function CompanyMetrics({
  metrics,
  sources,
  annotations = "inline",
}: {
  metrics: Metrics;
  sources: Source[];
  annotations?: AnnotationPlacement;
}) {
  const w = metrics.workforce;
  const s = metrics.shareFacts;
  const tenure =
    w && w.averageTenureYears !== null
      ? w.averageTenureMonths !== null
        ? `${w.averageTenureYears}年${w.averageTenureMonths}か月`
        : `${w.averageTenureYears}年`
      : null;

  const items = [
    metrics.netProfitMargin && {
      label: <T m={{ ja: "純利益率（計算値）", en: "Net margin (computed)" }} />,
      value: `${metrics.netProfitMargin.percent.toFixed(1)}%`,
      note:
        annotations === "collected"
          ? metrics.netProfitMargin.fiscalYear
          : `${metrics.netProfitMargin.formula}（${metrics.netProfitMargin.fiscalYear}）`,
    },
    metrics.overseasSalesRatio && {
      label: <T m={{ ja: "海外売上高比率（計算値）", en: "Overseas revenue ratio (computed)" }} />,
      value: `${metrics.overseasSalesRatio.percent.toFixed(1)}%`,
      note:
        annotations === "collected"
          ? metrics.overseasSalesRatio.fiscalYear
          : `${metrics.overseasSalesRatio.formula}（${metrics.overseasSalesRatio.fiscalYear}）`,
    },
    metrics.operatingMargin && {
      label: <T m={{ ja: "営業利益率（計算値）", en: "Operating margin (computed)" }} />,
      value: `${metrics.operatingMargin.percent.toFixed(1)}%`,
      note:
        annotations === "collected"
          ? metrics.operatingMargin.fiscalYear
          : `${metrics.operatingMargin.formula}（${metrics.operatingMargin.fiscalYear}）`,
    },
    metrics.equityRatio && {
      label: <T m={{ ja: "自己資本比率（計算値）", en: "Equity ratio (computed)" }} />,
      value: `${metrics.equityRatio.percent.toFixed(1)}%`,
      note:
        annotations === "collected"
          ? metrics.equityRatio.fiscalYear
          : `${metrics.equityRatio.formula}（${metrics.equityRatio.fiscalYear}）`,
    },
    metrics.rdRatio && {
      label: <T m={{ ja: "研究開発費率（計算値）", en: "R&D ratio (computed)" }} />,
      value: `${metrics.rdRatio.percent.toFixed(1)}%`,
      note:
        annotations === "collected"
          ? metrics.rdRatio.fiscalYear
          : `${metrics.rdRatio.formula}（${metrics.rdRatio.fiscalYear}）`,
    },
    w && w.averageAnnualSalary !== null && {
      label: <T m={{ ja: "平均年間給与（提出会社）", en: "Average annual salary (filing company)" }} />,
      value: `${Math.round(w.averageAnnualSalary / 10_000).toLocaleString("ja-JP")}万円`,
      note: `${w.fiscalYear}${w.employees !== null ? `・提出会社の従業員${w.employees.toLocaleString("ja-JP")}人` : ""}`,
    },
    w && w.averageAgeYears != null && {
      label: <T m={{ ja: "平均年齢（提出会社）", en: "Average age (filing company)" }} />,
      value: w.averageAgeMonths != null ? `${w.averageAgeYears}歳${w.averageAgeMonths}か月` : `${w.averageAgeYears}歳`,
      note: w.fiscalYear,
    },
    tenure && { label: <T m={{ ja: "平均勤続年数（提出会社）", en: "Average years of service (filing company)" }} />, value: tenure, note: w!.fiscalYear },
    w && w.femaleManagerRatio != null && {
      label: <T m={{ ja: "管理職に占める女性労働者の割合（提出会社）", en: "Women in managerial positions (filing company)" }} />,
      value: `${Math.round(w.femaleManagerRatio * 1000) / 10}%`,
      note: w.fiscalYear,
    },
    w && w.maleChildcareLeaveRatio != null && {
      label: <T m={{ ja: "男性労働者の育児休業取得率（提出会社）", en: "Male employees taking childcare leave (filing company)" }} />,
      value: `${Math.round(w.maleChildcareLeaveRatio * 1000) / 10}%`,
      note: w.fiscalYear,
    },
    w && w.genderWageGapRatio != null && {
      label: <T m={{ ja: "労働者の男女の賃金の差異（提出会社・全労働者）", en: "Gender wage gap, all employees (filing company)" }} />,
      value: `${Math.round(w.genderWageGapRatio * 1000) / 10}%`,
      note: w.fiscalYear,
    },
    s && s.dividendPerShare !== null && {
      label: <T m={{ ja: "1株当たり配当額（提出会社）", en: "Dividend per share (filing company)" }} />,
      value: `${s.dividendPerShare.toLocaleString("ja-JP", { maximumFractionDigits: 2 })}円`,
      note: `${s.fiscalYear}・有価証券報告書の印字`,
    },
    s && s.issuedShares !== null && {
      label: <T m={{ ja: "発行済株式総数（提出会社）", en: "Total shares issued (filing company)" }} />,
      value: `${s.issuedShares.toLocaleString("ja-JP")}株`,
      note: `${s.fiscalYear}末・有価証券報告書の印字`,
    },
    metrics.topBusinesses.length > 0 && { label: <T m={{ ja: "主な事業", en: "Main businesses" }} />, value: metrics.topBusinesses.join("・"), note: null },
  ].filter(Boolean) as { label: React.ReactNode; value: string; note: React.ReactNode | null }[];
  if (items.length === 0) return null;

  const sourceIds = [
    ...new Set([
      ...(metrics.netProfitMargin?.sourceIds ?? []),
      ...(metrics.overseasSalesRatio?.sourceIds ?? []),
      ...(metrics.operatingMargin?.sourceIds ?? []),
      ...(metrics.equityRatio?.sourceIds ?? []),
      ...(metrics.rdRatio?.sourceIds ?? []),
      ...(w?.sourceIds ?? []),
      ...(s?.sourceIds ?? []),
    ]),
  ];

  return (
    <div className="mb-12">
      <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "比較の目安", en: "Comparison guide" }} /></h3>
      {/* Cells grow to fill their row, so two or four figures leave no empty slot showing the divider colour. */}
      <dl className="mt-3 flex flex-wrap gap-px overflow-hidden rounded-md border border-border bg-border">
        {items.map((item, itemIndex) => (
          <div key={itemIndex} className="min-w-[14rem] flex-1 basis-56 bg-card p-4">
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="figures mt-1 font-serif text-lg font-semibold"><F s={item.value} /></dd>
            {item.note && <dd className="mt-1 text-xs leading-5 text-muted-foreground">{item.note}</dd>}
          </div>
        ))}
      </dl>
      {annotations === "inline" && (
      <>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">「計算値」は有価証券報告書に印字された数値から当サイトが計算したものです。
        {w && <T m={{ ja: "給与・平均年齢・勤続年数と人的資本開示の各比率は提出会社（グループ全体ではない）の値です。男女の賃金の差異は男性の平均賃金を100とした女性の平均賃金の割合です。", en: "Salary, average age, years of service and the human-capital ratios are for the filing company alone, not the whole group. The gender wage gap is women\u0027s average wage with men\u0027s set to 100." }} />}
        {s && <T m={{ ja: "1株当たり配当額と発行済株式総数は有価証券報告書に印字された値で、いまの株価・時価総額・配当利回りは扱いません。", en: "Dividend per share and total shares issued are values printed in the annual securities report. Current share price, market capitalization and dividend yield are not covered." }} />}</span><span data-l="en">&quot;Computed&quot; means calculated by this site from values printed in the annual securities report. {w && <T m={{ ja: "給与・平均年齢・勤続年数と人的資本開示の各比率は提出会社（グループ全体ではない）の値です。男女の賃金の差異は男性の平均賃金を100とした女性の平均賃金の割合です。", en: "Salary, average age, years of service and the human-capital ratios are for the filing company alone, not the whole group. The gender wage gap is women\u0027s average wage with men\u0027s set to 100." }} />}{s && <T m={{ ja: "1株当たり配当額と発行済株式総数は有価証券報告書に印字された値で、いまの株価・時価総額・配当利回りは扱いません。", en: "Dividend per share and total shares issued are values printed in the annual securities report. Current share price, market capitalization and dividend yield are not covered." }} />}</span>
      </p>
      {sourceIds.length > 0 && <SourceList sources={sources} sourceIds={sourceIds} variant="refs" />}
      </>
      )}
    </div>
  );
}
