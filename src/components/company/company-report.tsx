import Link from "next/link";
import { ArrowLeft, BarChart3, Coins, Globe, ListOrdered, Users, Wallet, type LucideIcon } from "lucide-react";
import { RichText } from "@/components/rich-text/rich-text";
import { PredictionPanel } from "@/components/engagement/prediction-panel";
import { predictionDataFor } from "@/lib/predictions";
import { peerTable, reportMetrics, type MetricGroup, type ReportMetric } from "@/lib/report-metrics";
import { overseasCoverage, skillPerspectives, SKILL_PERSPECTIVE_NOTE } from "@/lib/skill-perspectives";
import { segmentChange } from "@/lib/segment-change";
import { employeesLabel } from "@/lib/company-metrics";
import { periodComparisons } from "@/lib/period-change";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { companyAnalysis } from "@/lib/company-analysis";
import { CALCULATION_VERSION, resultId } from "@/lib/result-id";
import { financialSummary, type SummaryKey } from "@/lib/financial-summary";
import { meaningSummary } from "@/lib/meaning-layer";
import { MIN_RADAR_AXES, radarAxes } from "@/lib/perspective-radar";
import { formatAnalysisValue } from "@/lib/analysis-format";
import { formatDateJa, formatYen } from "@/lib/utils/format";
import type { Company, FinancialRecord } from "@/types/company";
import type { Revision } from "@/types/revision";
import { MeaningGate, ReportChapterGate, ReportFullOnly } from "./analysis-gate";
import { CompanyAnalysisSection, MeaningBlock, MeaningEntrance } from "./company-analysis";
import { DataProvenance } from "./data-provenance";
import { ReportPrintButton } from "./report-print-button";
import { ShindanContextSummary, ShindanFocusMark } from "./shindan-context";
import { PositioningMap } from "./positioning-map";
import { ValuationLab } from "./valuation-lab";
import { valuationBasis } from "@/lib/valuation-basis";
import { NO_VALUATION, reportAvailability } from "@/lib/report-availability";
import { FilingChanges } from "./filing-changes";
import { ReportChangeTracker } from "./report-change-tracker";
import { StackedRows, StackedOkuNote, formatOku, shortFiscalYear } from "./stacked-rows";
import { Donut, PerspectiveRadar, PositionBar, TrendChart } from "./report-charts";
import styles from "./company-report.module.css";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { CompanyName, L } from "@/components/i18n/label";

/**
 * The premium company report (JCE-073): one printable summary of a company, modelled on the first page of a
 * credit report with the rating replaced by verified facts — the company's own description, five periods of
 * printed figures, what the latest revenue is made of, and the computed layer (計算値) with the company's
 * position in its industry. Every figure traces to the sources listed at the end. Nothing here is a rating
 * or advice (invariant 4); the free company page keeps all of the underlying facts.
 *
 * JCE-114 (operator: 「見にくい。目次と、指標とチャートで理解でき、数字は PDF で印刷できる、畳んだ形に」): the report is
 * laid out as numbered chapters with a table of contents — headline cards and the summary sentences first, then each
 * chapter as a chart with its full table folded beneath it (「数字の表」). The folds open for printing
 * (report-print-button.tsx), so the PDF carries every table the screen hides. What the mockup showed beside the
 * figures that this site may not show — 時価総額・PER・PBR・配当利回り, a photograph of the company — is left out
 * (invariant 4; no photographs on company pages).
 */

const byPeriod = (records: FinancialRecord[]): FinancialRecord[] => [...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));

const percent = (v: number) => `${(v * 100).toFixed(1).replace("-", "−")}%`;
const percentChange = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}%`;
const times = (v: number) => `${v.toFixed(2).replace("-", "−")}倍`;

function formatValue(metric: Pick<ReportMetric, "unit">, value: number): string {
  switch (metric.unit) {
    case "percent":
      return percent(value);
    case "percent-change":
      return percentChange(value);
    case "points":
      return `${(value * 100).toFixed(1).replace("-", "−")}pt`;
    case "times":
      return times(value);
    case "yen-per-person":
    case "yen":
      return formatYen(value);
    case "days":
      return `${value.toFixed(1)}日`;
  }
}

/** The order and headings of the position chapter's lists. */
const METRIC_GROUPS: { id: MetricGroup; title: { ja: string; en: string } }[] = [
  { id: "basic", title: { ja: "5期の数字から", en: "From the five-year figures" } },
  { id: "returns", title: { ja: "利益と資本", en: "Profit and capital" } },
  { id: "cash", title: { ja: "お金の出入りと投資", en: "Cash flow and investment" } },
  { id: "safety", title: { ja: "支払いと負債", en: "Obligations and liabilities" } },
  { id: "turnover", title: { ja: "回転日数", en: "Turnover days" } },
  { id: "growth", title: { ja: "長い期間の伸びとばらつき", en: "Growth and spread over the years" } },
];

type Line = { label: React.ReactNode; pick: (r: FinancialRecord) => number | null; format: (v: number) => string; shown: boolean; unit: "oku" | "people" };

function printedLines(records: FinancialRecord[]): Line[] {
  const latest = records.at(-1)!;
  const any = (pick: (r: FinancialRecord) => number | null) => records.some((r) => pick(r) !== null);
  const yen = (v: number) => formatYen(v);
  const lines: Line[] = [
    { label: latest.revenueLabel, pick: (r) => r.revenue, format: yen, shown: any((r) => r.revenue) , unit: "oku" },
    { label: latest.profitLabel ?? "利益", pick: (r) => r.profit, format: yen, shown: any((r) => r.profit) , unit: "oku" },
    { label: latest.netIncomeLabel, pick: (r) => r.netIncome, format: yen, shown: any((r) => r.netIncome) , unit: "oku" },
    { label: latest.totalAssetsLabel ?? "総資産", pick: (r) => r.totalAssets, format: yen, shown: any((r) => r.totalAssets) , unit: "oku" },
    { label: latest.netAssetsLabel ?? "純資産", pick: (r) => r.netAssets, format: yen, shown: any((r) => r.netAssets) , unit: "oku" },
    { label: <T m={employeesLabel(latest)} />, pick: (r) => r.employees, format: (v) => `${v.toLocaleString("ja-JP")}人`, shown: any((r) => r.employees), unit: "people" },
  ];
  return lines.filter((l) => l.shown);
}

function Composition({ title, parts, fiscalYear }: { title: React.ReactNode; parts: { name: string; amount: number }[]; fiscalYear: string }) {
  const total = parts.reduce((acc, p) => acc + p.amount, 0);
  if (parts.length < 2 || total <= 0) return null;
  const sorted = [...parts].sort((a, b) => b.amount - a.amount);
  return (
    <div>
      <h3 className="font-serif text-base font-semibold">
        {title}（<F s={fiscalYear} />）
      </h3>
      <StackedRows
        className="mt-1"
        rows={sorted.map((p) => ({
          key: p.name,
          title: <L s={p.name} />,
          cells: [
            { label: <T m={{ ja: "金額（印字値）", en: "Amount (printed)" }} />, value: <F s={formatYen(p.amount)} />, strong: true },
            { label: <T m={{ ja: "割合（計算値）", en: "Share (computed)" }} />, value: `${((p.amount / total) * 100).toFixed(1)}%` },
          ],
        }))}
      />
      <table className="mt-3 hidden w-full border-collapse text-sm md:table print:table">
        <tbody>
          {sorted.map((p) => (
            <tr key={p.name} className="border-b border-border/70">
              <td className="py-1.5 pr-3"><L s={p.name} /></td>
              <td className="figures py-1.5 pr-3 text-right whitespace-nowrap"><F s={formatYen(p.amount)} /></td>
              <td className="figures py-1.5 text-right whitespace-nowrap text-muted-foreground">{((p.amount / total) * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A full table folded under its chart: closed on screen, opened by the print path so the PDF holds it.
 * On the print page (JCE-135) the fold is rendered open from the start (`defaultOpen`). */
function Fold({ label, defaultOpen = false, children }: { label: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode }) {
  return (
    <details open={defaultOpen || undefined} className="group mt-4 rounded-lg border border-border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {label}
        <span className="text-xs text-muted-foreground print:hidden">
          <span className="group-open:hidden"><T m={{ ja: "開く ＋", en: "Open +" }} /></span>
          <span className="hidden group-open:inline"><T m={{ ja: "閉じる －", en: "Close −" }} /></span>
        </span>
      </summary>
      <div className="border-t border-border px-4 pt-2 pb-4">{children}</div>
    </details>
  );
}

function Chapter({ id, number, title, lead, children }: { id: string; number: number; title: React.ReactNode; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <h2 id={`${id}-title`} className="flex items-baseline gap-3 border-b border-border pb-3 font-serif text-xl font-semibold md:text-2xl">
        <span className="figures text-seal">{number}.</span>
        {title}
      </h2>
      {lead && <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{lead}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

const CARD_ICONS: Partial<Record<SummaryKey, LucideIcon>> = { revenue: BarChart3, profit: Coins, netIncome: Wallet, employees: Users };

function KpiCard({ icon: Icon, label, value, note }: { icon: LucideIcon; label: React.ReactNode; value: string; note: React.ReactNode | null }) {
  return (
    <li className="rounded-xl border border-border bg-card p-4 shadow-sm md:p-5">
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="size-4 text-ink" aria-hidden />
        {label}
      </p>
      {/* One line at every width (audit part 1, polish 23): a 兆-scale value wrapped mid-figure in the
          two-column phone grid, so the size steps down on the smallest screens instead of breaking. */}
      <p className="figures mt-2 text-[1.0625rem] leading-tight font-semibold whitespace-nowrap sm:text-[1.375rem] md:text-[1.625rem]"><F s={value} /></p>
      {note && <p className="figures mt-1 text-xs text-muted-foreground">{note}</p>}
    </li>
  );
}

export function CompanyReport({
  company,
  companies,
  revisions,
  auditMatters,
  printView = false,
}: {
  company: Company;
  companies: Company[];
  revisions: Revision[];
  /** 監査上の主要な検討事項 as printed; empty when the report says there is none, null when it was not read. */
  auditMatters: string[] | null;
  /**
   * The print page (JCE-135): the same report laid out as the sheet itself — light theme, no table of
   * contents or chapter nav, and every fold open from the start, so a browser whose print path is
   * unreliable still shows (and prints) the whole document. The gates are the same components with
   * the same rules, so what is locked on the report is locked here too.
   */
  printView?: boolean;
}) {
  const allRecords = byPeriod(company.financials);
  // JCE-283: the report's 5期の数字 and trend chart stay the latest five
  // printed years; the change-point switch below may pick older years too.
  const records = allRecords.slice(-5);
  const latest = records.at(-1);
  const lines = records.length > 0 ? printedLines(records) : [];
  const layer = reportMetrics(company, companies);
  // JCE-307: the skill perspectives — the diagnosis skill chips' figures for this one company.
  // Single-company values only: the industry position of the same figures is the position
  // chapter's (and its peer table's) work, so nothing here ranks or repeats a distribution.
  const perspectives = skillPerspectives(company);
  const overseasStated = overseasCoverage(companies);
  const primary = company.industries.find((i) => i.primary) ?? company.industries[0];
  const industryName = primary ? INDUSTRY_LABELS[primary.industryId].name : null;
  const summary = financialSummary(company.financials);
  const analysis = companyAnalysis(company, companies);
  const reportId = resultId(company, layer, analysis);
  const meaning = meaningSummary(analysis.perspectives.flatMap((p) => p.groups));
  const valuation = valuationBasis(company);
  const availability = reportAvailability(company, layer, valuation, auditMatters !== null);
  const unavailable = availability.filter((a) => a.missing);
  const axes = radarAxes(analysis);
  const positionedAxes = axes.filter((a) => a.percentile !== null).length;

  const businessNames = new Map<string, string>();
  const collect = (bs: Company["businesses"]) => bs.forEach((b) => {
    businessNames.set(b.id, b.shortName ?? b.name);
    if (b.children) collect(b.children);
  });
  collect(company.businesses);

  const usedSourceIds = [
    ...new Set([
      ...allRecords.flatMap((r) => r.sourceIds),
      ...(company.segmentRevenue?.sourceIds ?? []),
      ...(company.regionalRevenue?.sourceIds ?? []),
      ...layer.metrics.flatMap((m) => m.sourceIds),
      ...perspectives.flatMap((row) => row.ratio.sourceIds),
    ]),
  ];
  const usedSources = usedSourceIds.map((id) => company.sources.find((s) => s.id === id)).filter((s) => s !== undefined);

  // The headline cards: the printed lines with their 前期比 (computed under the free summary's comparability rule),
  // then 海外売上高比率 — one of the three ratios the site shows — where the filing prints regions, else employees.
  const overseas = layer.metrics.find((m) => m.key === "overseas-ratio");
  const cardItems = (summary?.items ?? []).filter((i) => i.key === "revenue" || i.key === "profit" || i.key === "netIncome");
  const employees = summary?.items.find((i) => i.key === "employees");
  const change = (v: number | null) => (v === null ? null : `前期比 ${percentChange(v)}`);

  const segmentParts = company.segmentRevenue?.items.map((i) => ({ name: businessNames.get(i.businessId) ?? i.businessId, amount: i.amount })) ?? [];
  // JCE-205: the segment note's two years side by side, and the change-point switch over the printed
  // series — both computed from registered figures only, both absent whole where their conditions fail.
  const segChange = segmentChange(company);
  const changeOptions = periodComparisons(allRecords);
  const regionParts = company.regionalRevenue?.items.map((i) => ({ name: i.region, amount: i.amount })) ?? [];
  const positioned = layer.metrics.filter((m) => m.industry);
  // Stage 2 candidate 1 (JCE-310): named companies of the same primary
  // industry whose latest revenue is closest, beside the same computed metrics. Absent whole where
  // the selection or the all-values columns do not hold.
  const peers = peerTable(company, companies);

  const chapters = [
    { id: "overview", title: <T m={{ ja: "企業概要と要点", en: "Company overview and key points" }} />, shown: true },
    { id: "performance", title: <T m={{ ja: "業績の推移", en: "Performance trends" }} />, shown: records.length > 0 },
    { id: "structure", title: <T m={{ ja: "事業と地域の構成", en: "Business and regional breakdown" }} />, shown: Boolean(company.segmentRevenue || company.regionalRevenue) },
    { id: "position", title: <T m={{ ja: "業界の中での位置", en: "Position within the industry" }} />, shown: layer.metrics.length > 0 },
    { id: "map", title: <T m={{ ja: "業界のポジショニングマップ", en: "Industry positioning map" }} />, shown: Boolean(primary) },
    { id: "skill-perspectives", title: <T m={{ ja: "資格・語学の観点から読む", en: "Reading through skill and language perspectives" }} />, shown: perspectives.length > 0 },
    { id: "analysis", title: <T m={{ ja: "5観点の分析", en: "Five-perspective analysis" }} />, shown: analysis.perspectives.length > 0 },
    { id: "valuation", title: <T m={{ ja: "事業価値の試算", en: "Estimating the value of the business" }} />, shown: true },
    { id: "risks", title: <T m={{ ja: "リスクと監査", en: "Risks and audit" }} />, shown: true },
    { id: "check", title: <T m={{ ja: "予測と答え合わせ", en: "Forecasts and results check" }} />, shown: true },
    { id: "sources", title: <T m={{ ja: "出典とデータの来歴", en: "Sources and data provenance" }} />, shown: true },
  ]
    .filter((c) => c.shown)
    .map((c, i) => ({ ...c, number: i + 1 }));
  const ch = (id: string) => chapters.find((c) => c.id === id)!;
  const printHref = `/companies/${company.id}/report/print`;

  const toc = (
    <ol className="space-y-0.5 text-sm">
      {chapters.map((c) => (
        <li key={c.id}>
          <a href={`#${c.id}`} className="flex gap-2 rounded-md px-3 py-2 leading-snug hover:bg-muted">
            <span className="figures text-muted-foreground">{c.number}.</span>
            {c.title}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className={`company-report pb-16 ${styles.report}`}>
      <header className={printView ? "border-b border-border bg-paper text-foreground" : "bg-navy text-white print:bg-transparent print:text-foreground"}>
        <div className="mx-auto max-w-6xl px-5 pt-6 pb-8 md:px-8 md:pt-8 md:pb-12">
          {!printView && (
            /* JCE-171: on a phone the back link and the print actions stack in one column — side by side
               they squeezed each other until both wrapped mid-word (the state the operator's screenshot
               showed). Side by side returns at sm, where the row has room. */
            <div className="flex flex-col gap-3 print:hidden sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <Link href={`/companies/${company.id}`} className="inline-flex items-center gap-1 text-sm text-white/75 hover:text-white hover:underline">
                <span data-l="ja"><ArrowLeft className="size-4" aria-hidden /> <L s={company.name} />のページへ
              </span><span data-l="en">Go to the page for <ArrowLeft className="size-4" aria-hidden /> <L s={company.name} /></span></Link>
              {/* JCE-189: the print actions are part of a full read only — the free preview of the
                  first chapter offers none of them. */}
              <ReportFullOnly>
                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <ReportPrintButton printPageHref={printHref} className="inline-flex items-center gap-2 rounded-md border border-white/60 px-4 py-2 text-sm font-medium whitespace-nowrap text-white hover:bg-white hover:text-navy" />
                  <Link href={printHref} className="text-xs text-white/70 underline underline-offset-2 hover:text-white">
                    <span data-l="ja">印刷が開かない場合は印刷用ページへ</span><span data-l="en">If printing does not open, use the print page</span>
                  </Link>
                </div>
              </ReportFullOnly>
            </div>
          )}
          <p className={`mt-6 text-xs font-semibold tracking-[0.25em] ${printView ? "text-muted-foreground" : "text-[oklch(0.82_0.08_80)] print:text-muted-foreground"}`}><T m={{ ja: "PREMIUM ANALYSIS ／ 企業レポート", en: "PREMIUM ANALYSIS / Company report" }} /></p>
          <h1 className="mt-2 font-serif text-[2rem] leading-tight font-semibold md:text-[3rem]"><CompanyName name={company.name} /></h1>
          <p className={`figures mt-2 text-sm ${printView ? "text-muted-foreground" : "text-white/75 print:text-muted-foreground"}`}>
            <span data-l="ja">{company.officialName} ・ 証券コード {company.code}
            {industryName && <> <span data-l="ja">・ {industryName}</span><span data-l="en">· {industryName}</span></>}</span><span data-l="en">{company.officialName} · Securities code {company.code}{industryName && <> <span data-l="ja">・ {industryName}</span><span data-l="en">· {industryName}</span></>}</span>
          </p>
          {/* JCE-171: on a phone the three facts stack without the separators (wrapped into a pill, the
              "|" hung at the ends of lines); the one-line pill returns at sm. */}
          <p className={`mt-4 flex flex-col items-start gap-1 rounded-2xl border px-4 py-2.5 text-xs sm:inline-flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1 sm:rounded-full sm:py-1.5 ${printView ? "border-border text-muted-foreground" : "border-white/30 text-white/85 print:border-border print:text-muted-foreground"}`}>
            {latest && <span><span data-l="ja">最新期 <F s={latest.fiscalYear} /></span><span data-l="en">Latest fiscal year <F s={latest.fiscalYear} /></span></span>}
            <span aria-hidden className="hidden sm:inline">|</span>
            <span><span data-l="ja">データ時点 <F s={formatDateJa(company.updatedAt)} /></span><span data-l="en">Data as of <F s={formatDateJa(company.updatedAt)} /></span></span>
            <span aria-hidden className="hidden sm:inline">|</span>
            <span><T m={{ ja: "出典：有価証券報告書（EDINET）", en: "Sources: annual securities reports (EDINET)" }} /></span>
            <span aria-hidden className="hidden sm:inline">|</span>
            <span><T m={{ ja: "結果ID", en: "Result ID" }} /> <span className="whitespace-nowrap">{reportId}</span></span>
          </p>
        </div>
      </header>

      {!printView && (
        <nav aria-label="章" className="border-b border-border bg-card print:hidden lg:hidden">
          <ol className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 py-2 text-sm">
            {chapters.map((c) => (
              <li key={c.id} className="shrink-0">
                <a href={`#${c.id}`} className="block rounded-full px-3 py-1.5 whitespace-nowrap hover:bg-muted">
                  <span className="figures text-muted-foreground">{c.number}.</span> {c.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <div className={printView ? "mx-auto max-w-4xl px-5 pt-8 md:px-8 print:px-0" : "mx-auto grid max-w-6xl gap-10 px-5 pt-8 md:px-8 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:pt-10 print:block print:px-0"}>
        {!printView && (
          <aside className="hidden print:hidden lg:block" aria-label="目次">
            <div className="sticky top-24 space-y-4">
              <div className="rounded-xl border border-border bg-card p-2">
                <p className="flex items-center gap-1.5 px-3 pt-2 pb-1 text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                  <span data-l="ja"><ListOrdered className="size-3.5" aria-hidden /> 目次
                </span><span data-l="en"><ListOrdered className="size-3.5" aria-hidden /> contents</span></p>
                {toc}
              </div>
              <ReportFullOnly>
                <div className="rounded-xl border border-border bg-card p-4 text-xs leading-5 text-muted-foreground">
                  <p><T m={{ ja: "このレポートは PDF で保存できます。畳んである数字の表も、すべて開いた状態で印刷されます。", en: "This report can be saved as a PDF. Collapsed number tables are also printed fully expanded." }} /></p>
                  <ReportPrintButton printPageHref={printHref} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted" />
                  <p className="mt-2 text-center">
                    <Link href={printHref} className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                      <T m={{ ja: "印刷が開かない場合は印刷用ページへ", en: "If printing does not open, use the print page" }} />
                    </Link>
                  </p>
                </div>
              </ReportFullOnly>
            </div>
          </aside>
        )}

        <div className="min-w-0 space-y-14">
          <Chapter id="overview" number={ch("overview").number} title={ch("overview").title}>
            {company.description && (
              <div className="prose-ja max-w-3xl">
                <RichText text={company.description} />
              </div>
            )}
            {(cardItems.length > 0 || overseas || employees) && (
              <ul className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
                {cardItems.map((i) => (
                  <KpiCard key={i.key} icon={CARD_ICONS[i.key] ?? BarChart3} label={i.label} value={formatYen(i.value)} note={change(i.change)} />
                ))}
                {overseas ? (
                  <KpiCard icon={Globe} label={<T m={{ ja: "海外売上高比率", en: "Overseas revenue ratio" }} />} value={percent(overseas.value)} note={`計算値（${overseas.fiscalYear}）`} />
                ) : (
                  employees && <KpiCard icon={Users} label={employees.label} value={`${employees.value.toLocaleString("ja-JP")}人`} note={change(employees.change)} />
                )}
              </ul>
            )}
            {summary && (
              <p className="mt-2 text-xs text-muted-foreground">
                <span data-l="ja"><F s={summary.fiscalYear} />の印字値。前期比は計算値（最新期 ÷ 前期 − 1）で、会計基準と売上の範囲が前期と同じ場合だけ示します。
              </span><span data-l="en">Printed values for <F s={summary.fiscalYear} />. Year on year is a computed value (latest fiscal year ÷ prior fiscal year − 1) and is shown only when the accounting standard and revenue scope match the prior fiscal year.</span></p>
            )}
            <details open={printView || undefined} className="mt-6 max-w-3xl rounded-lg border border-border">
              <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2.5 text-sm font-medium">
                <T m={{ ja: `このレポートで出せる分析：${availability.length}種類のうち${availability.length - unavailable.length}`, en: `Analyses available for this company: ${availability.length - unavailable.length} of ${availability.length}` }} />
              </summary>
              <ul className="divide-y divide-border border-t border-border px-4 text-sm">
                {availability.map((a) => (
                  <li key={a.key} className="grid gap-x-4 py-2 leading-6 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
                    <span className="font-medium"><T m={a.name} /></span>
                    {a.missing
                      ? <span className="text-muted-foreground"><T m={{ ja: `算出不可：${a.missing.ja}`, en: `Not available: ${a.missing.en}` }} /></span>
                      : chapters.some((c) => c.id === a.chapter) && <a href={`#${a.chapter}`} className="underline underline-offset-4"><T m={{ ja: `${ch(a.chapter).number}章にあります`, en: `in chapter ${ch(a.chapter).number}` }} /></a>}
                  </li>
                ))}
              </ul>
            </details>
            {meaning.length > 0 && (
              <MeaningGate fallback={<MeaningEntrance sentences={meaning} />}>
                <MeaningBlock sentences={meaning} />
              </MeaningGate>
            )}
          </Chapter>

          {/* JCE-171: these chapters used to sit behind PremiumGate, the ¥390-era gate JCE-075 had opened.
              The report as a whole is premium again, guarded at the page's door by ReportGate, so the
              chapters render directly here; the gate component itself still serves its other pages.
              JCE-189: inside the door's one free preview, each chapter past the first renders through
              ReportChapterGate, which holds the body back behind a notice — the first chapter and the
              forecasts chapter are the preview, everything else stays the plan's. */}
          <div className="space-y-14">
              {records.length > 0 && (
                <Chapter
                  id="performance"
                  number={ch("performance").number}
                  title={ch("performance").title}
                  lead={<T m={{ ja: "棒は有価証券報告書「主要な経営指標等の推移」の印字値、線は利益の行を売上で割った計算値です。", en: "Bars show values printed in the \"Key management indicators\" section of the annual securities report; lines show computed values of each profit line divided by revenue." }} />}
                >
                  <ReportChapterGate>
                  <div className="rounded-xl border border-border bg-card p-4 md:p-6">
                    <TrendChart records={records} />
                  </div>
                  <Fold label={`5期の数字の表（${lines.length}項目・印字値）`} defaultOpen={printView}>
                    <StackedRows
                      layout="periods"
                      rows={lines.map((line, lineIndex) => ({
                        key: String(lineIndex),
                        title: (
                          <>
                            {line.label}
                            {line.unit === "oku" && <T m={{ ja: "（億円）", en: " (¥100M)" }} />}
                          </>
                        ),
                        cells: records.map((r, i) => {
                          const v = line.pick(r);
                          return {
                            label: shortFiscalYear(r.fiscalYear),
                            value: v === null ? "—" : line.unit === "oku" ? formatOku(v) : v.toLocaleString("ja-JP"),
                            strong: i === records.length - 1,
                          };
                        }),
                      }))}
                    />
                    <StackedOkuNote>
                      <T m={{ ja: "金額は印字値を億円に丸めた表示です。正式な印字値と出典は、デスクトップ表示・印刷の表と末尾の出典にあります。", en: "Amounts are printed values rounded to ¥100M. The exact printed values and sources are in the desktop and print table and the sources at the end." }} />
                    </StackedOkuNote>
                    <div className="hidden overflow-x-auto md:block print:block">
                      <table className="w-full border-collapse text-sm">
                        <caption className="sr-only"><T m={{ ja: "5期の数字（有価証券報告書の印字値）", en: "Five fiscal years of figures (printed values from annual securities reports)" }} /></caption>
                        <thead>
                          <tr className="border-b border-foreground/40 text-left">
                            <th scope="col" className="sticky left-0 bg-card py-2 pr-3 font-medium whitespace-nowrap"><T m={{ ja: "項目", en: "Item" }} /></th>
                            {records.map((r) => (
                              <th scope="col" key={r.periodEnd} className="figures py-2 pr-3 text-right font-medium whitespace-nowrap">
                                <F s={r.fiscalYear} />
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {lines.map((line, lineIndex) => (
                            <tr key={lineIndex} className="border-b border-border/70">
                              <th scope="row" className="sticky left-0 bg-card py-1.5 pr-3 text-left font-normal whitespace-nowrap">{line.label}</th>
                              {records.map((r) => {
                                const v = line.pick(r);
                                return (
                                  <td key={r.periodEnd} className="figures py-1.5 pr-3 text-right whitespace-nowrap">
                                    {v === null ? "—" : line.format(v)}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      <T m={{ ja: "金額は有価証券報告書の「主要な経営指標等の推移」に印字されたとおり。項目名は最新期の有報の表記です。", en: "Amounts are as printed in the \"Key management indicators\" section of the annual securities report. Item names follow the latest fiscal year's report." }} />
                    </p>
                  </Fold>
                  {changeOptions.length > 0 && <ReportChangeTracker options={changeOptions} />}
                  </ReportChapterGate>
                </Chapter>
              )}

              {(company.segmentRevenue || company.regionalRevenue) && (
                <Chapter
                  id="structure"
                  number={ch("structure").number}
                  title={ch("structure").title}
                  lead={<T m={{ ja: "有価証券報告書のセグメント情報・地域ごとの情報に印字された金額から、それぞれの割合を計算しています。", en: "Shares are computed from the amounts printed in the segment information and geographic information of the annual securities report." }} />}
                >
                  <ReportChapterGate>
                  <div className="grid gap-4 md:grid-cols-2">
                    {company.segmentRevenue && (
                      <div className="rounded-xl border border-border bg-card p-4 md:p-5">
                        <h3 className="font-serif text-base font-semibold"><span data-l="ja">事業別の<L s={company.segmentRevenue.label} /><span className="figures ml-1 text-sm font-normal text-muted-foreground">（<F s={company.segmentRevenue.fiscalYear} />）</span></span><span data-l="en"><L s={company.segmentRevenue.label} /><span className="figures ml-1 text-sm font-normal text-muted-foreground">（<F s={company.segmentRevenue.fiscalYear} />）</span> by business</span></h3>
                        <div className="mt-4"><Donut title={`事業別の${company.segmentRevenue.label}`} parts={segmentParts} unitLabel={company.segmentRevenue.label} /></div>
                      </div>
                    )}
                    {company.regionalRevenue && (
                      <div className="rounded-xl border border-border bg-card p-4 md:p-5">
                        <h3 className="font-serif text-base font-semibold"><span data-l="ja">地域別の<L s={company.regionalRevenue.label} /><span className="figures ml-1 text-sm font-normal text-muted-foreground">（<F s={company.regionalRevenue.fiscalYear} />）</span></span><span data-l="en"><L s={company.regionalRevenue.label} /><span className="figures ml-1 text-sm font-normal text-muted-foreground">（<F s={company.regionalRevenue.fiscalYear} />）</span> by region</span></h3>
                        <div className="mt-4"><Donut title={`地域別の${company.regionalRevenue.label}`} parts={regionParts} unitLabel={company.regionalRevenue.label} /></div>
                      </div>
                    )}
                  </div>
                  <Fold label={<T m={{ ja: "金額の表（印字値）", en: "Amounts table (printed values)" }} />} defaultOpen={printView}>
                    <div className="grid gap-8 md:grid-cols-2">
                      {company.segmentRevenue && (
                        <Composition title={`事業別の${company.segmentRevenue.label}`} fiscalYear={company.segmentRevenue.fiscalYear} parts={segmentParts} />
                      )}
                      {company.regionalRevenue && (
                        <Composition title={`地域別の${company.regionalRevenue.label}`} fiscalYear={company.regionalRevenue.fiscalYear} parts={regionParts} />
                      )}
                    </div>
                  </Fold>
                  {segChange && (
                    <div className="mt-4 rounded-xl border border-border bg-card p-4 md:p-5">
                      <h3 className="font-serif text-base font-semibold">
                        <span data-l="ja">事業別の構成の変化（前期との比較）</span><span data-l="en">Change in the business mix (against the prior year)</span>
                      </h3>
                      <StackedRows
                        className="mt-1"
                        rows={[
                          ...segChange.rows.map((row) => ({
                            key: row.businessId,
                            title: <L s={row.name} />,
                            cells: [
                              {
                                label: <F s={segChange.currentFiscalYear} />,
                                value: (
                                  <>
                                    <F s={formatYen(row.currentAmount)} />
                                    <span className="block text-xs font-normal text-muted-foreground">
                                      <T m={{ ja: "構成比", en: "Share" }} /> {percent(row.currentShare)}
                                    </span>
                                  </>
                                ),
                                strong: true,
                              },
                              {
                                label: <F s={segChange.previousFiscalYear} />,
                                value: (
                                  <>
                                    <F s={formatYen(row.previousAmount)} />
                                    <span className="block text-xs text-muted-foreground">
                                      <T m={{ ja: "構成比", en: "Share" }} /> {percent(row.previousShare)}
                                    </span>
                                  </>
                                ),
                              },
                              {
                                label: <T m={{ ja: "構成比の変化（計算値）", en: "Share change (computed)" }} />,
                                value: (
                                  <>
                                    {`${row.shareChange > 0 ? "+" : row.shareChange < 0 ? "−" : ""}${Math.abs(row.shareChange * 100).toFixed(1)}`}
                                    <span className="text-xs text-muted-foreground"> <T m={{ ja: "ポイント", en: "pts" }} /></span>
                                  </>
                                ),
                              },
                              ...(segChange.profitLabel
                                ? [
                                    {
                                      label: (
                                        <><L s={segChange.profitLabel} /><T m={{ ja: "率（計算値）", en: " margin (computed)" }} /></>
                                      ),
                                      value: row.margin === null ? "—" : percent(row.margin),
                                    },
                                  ]
                                : []),
                            ],
                          })),
                          {
                            key: "total",
                            title: <T m={{ ja: "合計", en: "Total" }} />,
                            cells: [
                              {
                                label: <F s={segChange.currentFiscalYear} />,
                                value: (
                                  <>
                                    <F s={formatYen(segChange.currentTotal)} />
                                    <span className="block text-xs font-normal text-muted-foreground">
                                      <T m={{ ja: "構成比", en: "Share" }} /> 100.0%
                                    </span>
                                  </>
                                ),
                                strong: true,
                              },
                              {
                                label: <F s={segChange.previousFiscalYear} />,
                                value: (
                                  <>
                                    <F s={formatYen(segChange.previousTotal)} />
                                    <span className="block text-xs text-muted-foreground">
                                      <T m={{ ja: "構成比", en: "Share" }} /> 100.0%
                                    </span>
                                  </>
                                ),
                              },
                              { label: <T m={{ ja: "構成比の変化（計算値）", en: "Share change (computed)" }} />, value: "—" },
                              ...(segChange.profitLabel
                                ? [{ label: (<><L s={segChange.profitLabel} /><T m={{ ja: "率（計算値）", en: " margin (computed)" }} /></>), value: "—" }]
                                : []),
                            ],
                          },
                        ]}
                      />
                      <div className="mt-3 hidden overflow-x-auto md:block print:block">
                        <table className="w-full border-collapse text-sm">
                          <caption className="sr-only"><T m={{ ja: "事業別の金額と構成比の2期比較（構成比とその変化は計算値）", en: "Two-year comparison of amounts and shares by business (shares and their change are computed values)" }} /></caption>
                          <thead>
                            <tr className="border-b border-foreground/40 text-left">
                              <th scope="col" className="sticky left-0 bg-card py-2 pr-3 font-medium whitespace-nowrap"><T m={{ ja: "事業", en: "Business" }} /></th>
                              <th scope="col" className="figures py-2 pr-3 text-right font-medium whitespace-nowrap"><F s={segChange.currentFiscalYear} /></th>
                              <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap"><T m={{ ja: "構成比", en: "Share" }} /></th>
                              <th scope="col" className="figures py-2 pr-3 text-right font-medium whitespace-nowrap"><F s={segChange.previousFiscalYear} /></th>
                              <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap"><T m={{ ja: "構成比", en: "Share" }} /></th>
                              <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap"><T m={{ ja: "構成比の変化", en: "Share change" }} /></th>
                              {segChange.profitLabel && (
                                <th scope="col" className="py-2 text-right font-medium whitespace-nowrap">
                                  <span data-l="ja"><L s={segChange.profitLabel} />率（<F s={segChange.currentFiscalYear} />）</span><span data-l="en"><L s={segChange.profitLabel} /> margin (<F s={segChange.currentFiscalYear} />)</span>
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {segChange.rows.map((row) => (
                              <tr key={row.businessId} className="border-b border-border/70">
                                <th scope="row" className="sticky left-0 bg-card py-1.5 pr-3 text-left font-normal whitespace-nowrap"><L s={row.name} /></th>
                                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap"><F s={formatYen(row.currentAmount)} /></td>
                                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">{percent(row.currentShare)}</td>
                                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap"><F s={formatYen(row.previousAmount)} /></td>
                                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">{percent(row.previousShare)}</td>
                                <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">
                                  {`${row.shareChange > 0 ? "+" : row.shareChange < 0 ? "−" : ""}${Math.abs(row.shareChange * 100).toFixed(1)}`}
                                  <span className="text-xs text-muted-foreground"> <T m={{ ja: "ポイント", en: "pts" }} /></span>
                                </td>
                                {segChange.profitLabel && (
                                  <td className="figures py-1.5 text-right whitespace-nowrap">{row.margin === null ? "—" : percent(row.margin)}</td>
                                )}
                              </tr>
                            ))}
                            <tr className="border-b border-border/70 font-medium">
                              <th scope="row" className="sticky left-0 bg-card py-1.5 pr-3 text-left whitespace-nowrap"><T m={{ ja: "合計", en: "Total" }} /></th>
                              <td className="figures py-1.5 pr-3 text-right whitespace-nowrap"><F s={formatYen(segChange.currentTotal)} /></td>
                              <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">100.0%</td>
                              <td className="figures py-1.5 pr-3 text-right whitespace-nowrap"><F s={formatYen(segChange.previousTotal)} /></td>
                              <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">100.0%</td>
                              <td className="figures py-1.5 pr-3 text-right whitespace-nowrap">—</td>
                              {segChange.profitLabel && <td className="figures py-1.5 text-right whitespace-nowrap">—</td>}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-muted-foreground">
                        <span data-l="ja">金額は両期とも有価証券報告書のセグメント情報の印字値で、前期の金額は同じ有報の前期欄によります。構成比は各期の事業別の<L s={segChange.label} />の合計に対する割合、構成比の変化はその差で、いずれも計算値です。
                        {segChange.profitLabel && <> <L s={segChange.profitLabel} />率は最新期のセグメント情報の印字値から計算した値です。前期のセグメント利益は登録していないため、利益率の変化は示していません。</>}
                        {segChange.oneSided > 0 && <> 片方の期にだけある事業（{segChange.oneSided}件）はこの表に含めていません（各期の合計には含まれます）。</>}
                      </span><span data-l="en">Amounts for both years are printed values from the segment information of the annual securities report; the prior year&apos;s amounts are from the prior-year column of the same filing. Shares are each business&apos;s proportion of that year&apos;s segment total, and the share change is their difference — both computed values.
                        {segChange.profitLabel && <> The {segChange.profitLabel} margin is computed from the printed values of the latest year&apos;s segment information. The prior year&apos;s segment profit is not registered, so no margin change is shown.</>}
                        {segChange.oneSided > 0 && <> Businesses present in only one of the two years ({segChange.oneSided}) are not in this table (they are included in each year&apos;s total).</>}
</span></p>
                    </div>
                  )}
                  </ReportChapterGate>
                </Chapter>
              )}

              {layer.metrics.length > 0 && (
                <Chapter
                  id="position"
                  number={ch("position").number}
                  title={ch("position").title}
                  lead={
                    <>
                      <span data-l="ja">{`印字値から計算した値（計算値）と、主たる産業が同じ掲載企業${layer.industryName ? `（${layer.industryName}）` : ""}の中での位置です。位置を示すもので、会社の良し悪しを判定するものではありません。`}</span>
                      <span data-l="en">Values computed from printed figures, and their position among listed companies with the same primary industry{layer.industryName && <> (<L s={layer.industryName} />)</>}. A position only, not a judgment of whether the company is good or bad.</span>
                    </>
                  }
                >
                  <ReportChapterGate>
                  {positioned.length > 0 && (
                    <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><span data-l="ja"><span className="size-3 rounded-full bg-[var(--ink)]" />この会社</span><span data-l="en"><span className="size-3 rounded-full bg-[var(--ink)]" />This company</span></span>
                      <span className="inline-flex items-center gap-1.5"><span data-l="ja"><span className="h-3 w-0.5 bg-muted-foreground" />業界の中央値</span><span data-l="en"><span className="h-3 w-0.5 bg-muted-foreground" />Industry median</span></span>
                      <span className="inline-flex items-center gap-1.5"><span data-l="ja"><span className="h-2.5 w-5 rounded-full bg-[var(--chart-revenue)]/35" />業界の中ほど半分（第1〜第3四分位）</span><span data-l="en"><span className="h-2.5 w-5 rounded-full bg-[var(--chart-revenue)]/35" />Middle half of the industry (1st to 3rd quartile)</span></span>
                    </p>
                  )}
                  {METRIC_GROUPS.map((group) => ({ group, metrics: layer.metrics.filter((m) => m.group === group.id) }))
                    .filter(({ metrics }) => metrics.length > 0)
                    .map(({ group, metrics }) => (
                      <section key={group.id} className="mt-5 first-of-type:mt-0">
                  <h3 className="mb-2 text-sm font-semibold"><T m={group.title} /></h3>
                  <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                    {metrics.map((m) => (
                      <li key={m.key} className="grid gap-2 px-4 py-3.5 sm:grid-cols-[minmax(0,13rem)_6.5rem_minmax(0,1fr)] sm:items-center sm:gap-4 md:px-5">
                        <div className="min-w-0">
                          <p className="text-sm font-medium"><L s={m.title} /></p>
                          <p className="text-xs text-muted-foreground"><span data-l="ja"><F s={m.fiscalYear} />・計算値</span><span data-l="en"><F s={m.fiscalYear} /> · computed</span></p>
                        </div>
                        <p className="figures text-lg font-semibold sm:text-right"><F s={formatValue(m, m.value)} /></p>
                        {m.industry ? (
                          <div>
                            <PositionBar value={m.value} median={m.industry.median} q1={m.industry.q1} q3={m.industry.q3} />
                            <p className="figures mt-1 text-xs text-muted-foreground">
                              <span data-l="ja">中央値 {formatValue(m, m.industry.median)} ・ {m.industry.rank}位 / {m.industry.members}社
                            </span><span data-l="en">Median <F s={formatValue(m, m.industry.median)} /> · No. {m.industry.rank} of {m.industry.members} companies</span></p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {m.positioned ? (
                              <T m={{ ja: "業界で比べられる会社が少ないため、分布は示していません。", en: "The distribution is not shown because few companies in the industry are comparable." }} />
                            ) : (
                              <T m={{ ja: "金額は会社の規模で決まるため、業界での位置は示していません。", en: "The position within the industry is not shown because the amount depends on company size." }} />
                            )}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                      </section>
                    ))}
                  <Fold label={<T m={{ ja: "計算式と分布の表（中央値・四分位・順位・パーセンタイル）", en: "Formulas and distribution table (median, quartiles, rank, percentile)" }} />} defaultOpen={printView}>
                    <p className="max-w-3xl text-xs leading-5 text-muted-foreground">
                      <span data-l="ja">業界の分布は、主たる産業が同じ掲載企業
                      {layer.industryName && `（${layer.industryName}）`}
                      {layer.industryMembers > 0
                        ? `${layer.industryMembers}社のうち、最新期がこの会社と1年以内に終わる${layer.comparableMembers}社の最新期から同じ計算をしたもので`
                        : <T m={{ ja: "の各社の最新期から同じ計算をしたもので", en: "computed the same way from each company's latest fiscal year in" }} />}
                      す。パーセンタイルは、その値より小さい会社の割合です。
                    </span><span data-l="en">The industry distribution covers listed companies with the same primary industry{layer.industryName && <> (<L s={layer.industryName} />)</>}
                      {layer.industryMembers > 0 && `: of ${layer.industryMembers} companies, the ${layer.comparableMembers} whose latest fiscal year ends within a year of this company's`}, computed the same way from each company&apos;s latest fiscal year. The percentile is the share of companies with a smaller value.</span></p>
                    <StackedRows
                      className="mt-1"
                      rows={layer.metrics.map((m) => ({
                        key: m.key,
                        title: <L s={m.title} />,
                        subtitle: (
                          <>
                            <L s={m.formula} />（<F s={m.fiscalYear} />）
                            {m.note && (
                              <span className="block">
                                <L s={m.note} />
                              </span>
                            )}
                          </>
                        ),
                        cells: [
                          { label: <T m={{ ja: "自社", en: "Company" }} />, value: <F s={formatValue(m, m.value)} />, strong: true },
                          {
                            label: <T m={{ ja: "業界の中央値", en: "Industry median" }} />,
                            value: m.industry ? <F s={formatValue(m, m.industry.median)} /> : "—",
                          },
                          {
                            label: <T m={{ ja: "四分位（第1〜第3）", en: "Quartiles (1st–3rd)" }} />,
                            value: m.industry ? <><F s={formatValue(m, m.industry.q1)} /> 〜 <F s={formatValue(m, m.industry.q3)} /></> : "—",
                          },
                          {
                            label: <T m={{ ja: "順位", en: "Rank" }} />,
                            value: m.industry ? `${m.industry.rank}位 / ${m.industry.members}社` : "—",
                          },
                          {
                            label: <T m={{ ja: "パーセンタイル", en: "Percentile" }} />,
                            value: m.industry ? m.industry.percentile : "—",
                          },
                        ],
                      }))}
                    />
                    <div className="mt-3 hidden overflow-x-auto md:block print:block">
                      <table className="w-full border-collapse text-sm">
                        <caption className="sr-only"><T m={{ ja: "計算値と、業界の中での位置", en: "Computed values and position within the industry" }} /></caption>
                        <thead>
                          <tr className="border-b border-foreground/40 text-left">
                            <th scope="col" className="sticky left-0 bg-card py-2 pr-3 font-medium whitespace-nowrap"><T m={{ ja: "指標（計算値）", en: "Metric (computed)" }} /></th>
                            <th scope="col" className="py-2 pr-3 font-medium whitespace-nowrap"><T m={{ ja: "自社", en: "Company" }} /></th>
                            <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap"><T m={{ ja: "業界の中央値", en: "Industry median" }} /></th>
                            <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap"><T m={{ ja: "四分位（第1〜第3）", en: "Quartiles (1st–3rd)" }} /></th>
                            <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap"><T m={{ ja: "順位", en: "Rank" }} /></th>
                            <th scope="col" className="py-2 text-right font-medium whitespace-nowrap"><T m={{ ja: "パーセンタイル", en: "Percentile" }} /></th>
                          </tr>
                        </thead>
                        <tbody>
                          {layer.metrics.map((m) => (
                            <tr key={m.key} className="border-b border-border/70 align-top">
                              <th scope="row" className="sticky left-0 max-w-[11rem] bg-card py-2 pr-3 text-left font-normal">
                                <span className="whitespace-nowrap"><L s={m.title} /></span>
                                <span className="block text-xs text-muted-foreground">
                                  <L s={m.formula} />（<F s={m.fiscalYear} />）
                                </span>
                                {m.note && <span className="block text-xs text-muted-foreground"><L s={m.note} /></span>}
                              </th>
                              <td className="figures py-2 pr-3 font-medium whitespace-nowrap"><F s={formatValue(m, m.value)} /></td>
                              <td className="figures py-2 pr-3 text-right whitespace-nowrap">{m.industry ? <F s={formatValue(m, m.industry.median)} /> : "—"}</td>
                              <td className="figures py-2 pr-3 text-right whitespace-nowrap">
                                {m.industry ? <><F s={formatValue(m, m.industry.q1)} /> 〜 <F s={formatValue(m, m.industry.q3)} /></> : "—"}
                              </td>
                              <td className="figures py-2 pr-3 text-right whitespace-nowrap">
                                {m.industry ? `${m.industry.rank}位 / ${m.industry.members}社` : "—"}
                              </td>
                              <td className="figures py-2 text-right whitespace-nowrap">{m.industry ? m.industry.percentile : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      <T m={{ ja: "「—」は、その指標を計算できる会社が業界に少なく、分布を示していないものです（自社の値は印字値から計算できています）。フリー・キャッシュ・フローの金額は会社の規模で決まるため、分布を示していません。前期比は、会計基準と売上の範囲が前期と同じ場合だけ計算しています。財務諸表の行が足りず計算できない指標は載せていません。", en: "\"—\" means few companies in the industry allow this metric to be computed, or, for the free cash flow amount, that it depends on company size, so no distribution is shown (the company's own value can be computed from printed values). Year on year is computed only when the accounting standard and revenue scope match the prior fiscal year. Metrics that cannot be computed because a statement row is missing are not listed." }} />
                    </p>
                  </Fold>
                  {peers && (
                    <div className="mt-8">
                      <h3 className="font-serif text-base font-semibold">
                        <T m={{ ja: "同じ分類で売上規模が近い会社との横並び", en: "Side by side with companies of the same classification and close revenue scale" }} />
                      </h3>
                      <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
                        <span data-l="ja">主たる産業が同じ（<L s={peers.industryName} />）掲載企業のうち、最新期の売上規模（有価証券報告書の最上段の行の印字値。売上高・営業収益・経常収益など会社ごとの表示によります）がこの会社の10分の1〜10倍の範囲にあり、最新期がこの会社と1年以内に終わる会社から、規模の近い順に{peers.rows.length - 1}社を機械的に選んでいます。同じ分類でも競合とは限りません。選定は分類と規模の近さだけによるもので、事業の近さや取引関係を示すものではありません。</span>
                        <span data-l="en">From listed companies with the same primary industry (<L s={peers.industryName} />) whose latest revenue scale (the printed top line of the annual securities report, labelled as each company labels it) is between one tenth and ten times this company&apos;s and whose latest fiscal year ends within a year of this company&apos;s, {peers.rows.length - 1} companies are selected mechanically, closest in scale first. The same classification does not necessarily mean the companies compete; the selection rests on classification and closeness of scale alone and says nothing about closeness of business or trading relationships.</span>
                      </p>
                      <StackedRows
                        className="mt-2"
                        rows={peers.rows.map((row) => ({
                          key: row.id,
                          title: (
                            <>
                              {row.isSelf ? (
                                <L s={row.name} />
                              ) : (
                                <Link href={`/companies/${row.id}`} className="underline-offset-2 hover:underline">
                                  <L s={row.name} />
                                </Link>
                              )}
                              {row.isSelf && (
                                <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-[0.6875rem] font-medium text-white">
                                  <T m={{ ja: "この会社", en: "This company" }} />
                                </span>
                              )}
                            </>
                          ),
                          subtitle: (
                            <>
                              <span data-l="ja"><F s={row.fiscalYear} />・<L s={row.revenueLabel} /> <F s={formatYen(row.revenue)} />（印字値）</span>
                              <span data-l="en"><F s={row.fiscalYear} /> · <L s={row.revenueLabel} /> <F s={formatYen(row.revenue)} /> (printed)</span>
                            </>
                          ),
                          cells: peers.columns.map((col) => ({
                            label: <L s={col.title} />,
                            value: <F s={formatValue(col, row.values[col.key]!)} />,
                            strong: row.isSelf,
                          })),
                        }))}
                      />
                      <div className="mt-3 hidden overflow-x-auto md:block print:block">
                        <table className="w-full border-collapse text-sm">
                          <caption className="sr-only">
                            <T m={{ ja: "同じ分類で売上規模が近い会社との横並び（売上は印字値、各指標は計算値）", en: "Side by side with companies of the same classification and close revenue scale (revenue as printed, metrics computed)" }} />
                          </caption>
                          <thead>
                            <tr className="border-b border-foreground/40 text-left">
                              <th scope="col" className="sticky left-0 bg-card py-2 pr-3 font-medium whitespace-nowrap">
                                <T m={{ ja: "会社", en: "Company" }} />
                              </th>
                              <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap">
                                <T m={{ ja: "売上規模（印字値）", en: "Revenue scale (printed)" }} />
                              </th>
                              {peers.columns.map((col) => (
                                <th key={col.key} scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap last:pr-0">
                                  <L s={col.title} />
                                  <span className="block text-xs font-normal text-muted-foreground">
                                    <T m={{ ja: "計算値", en: "computed" }} />
                                  </span>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {peers.rows.map((row) => (
                              <tr key={row.id} className={`border-b border-border/70 ${row.isSelf ? "bg-muted/60 font-medium" : ""}`}>
                                <th scope="row" className={`sticky left-0 py-2 pr-3 text-left whitespace-nowrap ${row.isSelf ? "bg-muted" : "bg-card font-normal"}`}>
                                  {row.isSelf ? (
                                    <L s={row.name} />
                                  ) : (
                                    <Link href={`/companies/${row.id}`} className="underline-offset-2 hover:underline">
                                      <L s={row.name} />
                                    </Link>
                                  )}
                                  {row.isSelf && (
                                    <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-[0.6875rem] font-medium text-white">
                                      <T m={{ ja: "この会社", en: "This company" }} />
                                    </span>
                                  )}
                                  <span className="block text-xs font-normal text-muted-foreground">
                                    <F s={row.fiscalYear} />
                                  </span>
                                </th>
                                <td className="figures py-2 pr-3 text-right whitespace-nowrap">
                                  <F s={formatYen(row.revenue)} />
                                  <span className="block text-xs font-normal text-muted-foreground">
                                    <L s={row.revenueLabel} />
                                  </span>
                                </td>
                                {peers.columns.map((col) => (
                                  <td key={col.key} className="figures py-2 pr-3 text-right whitespace-nowrap last:pr-0">
                                    <F s={formatValue(col, row.values[col.key]!)} />
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-muted-foreground">
                        <span data-l="ja">各指標は各社の最新期の印字値から上の表と同じ計算をした計算値で、全社で計算できる指標だけを列にしています。利益率の列は同じ利益の行（経常利益・税引前利益など）を印字する会社同士の場合だけ示します。各社の印字値と出典は、会社名のリンク先の企業ページで確認できます。</span>
                        <span data-l="en">Each metric is a computed value from each company&apos;s latest printed figures, calculated the same way as in the table above; only metrics computable for every row appear as columns. The profit-margin column appears only when every company prints the same profit line. Each company&apos;s printed figures and sources are on its company page, linked from its name.</span>
                      </p>
                    </div>
                  )}
                  </ReportChapterGate>
                </Chapter>
              )}
          </div>

          {primary && (
            <Chapter
              id="map"
              number={ch("map").number}
              title={ch("map").title}
              lead={<T m={{ ja: "同じ業界の会社を2つの数値で並べ、この会社の立ち位置を見ます。縦軸と横軸は自由に変えられます。", en: "Companies of the same industry placed by two figures, to see where this one stands. Both axes can be changed freely." }} />}
            >
              <ReportChapterGate>
                <PositioningMap companyId={company.id} />
              </ReportChapterGate>
            </Chapter>
          )}

          {perspectives.length > 0 && (
            <Chapter
              id="skill-perspectives"
              number={ch("skill-perspectives").number}
              title={ch("skill-perspectives").title}
              lead={<T m={{ ja: "持っている資格・語学から会社を読むための観点です。語学は海外売上高比率、会計・金融は営業利益率と自己資本比率、IT・工学は研究開発費率で読みます。業界の中での位置ではなく、この会社の値だけを示します。", en: "Perspectives for reading a company through the qualifications and languages you hold: language through the overseas revenue ratio, accounting and finance through operating margin and equity ratio, IT and engineering through the R&D ratio. Only this company's values are shown, not its position in the industry." }} />}
            >
              <ReportChapterGate>
              <ShindanContextSummary />
              <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {perspectives.map((row) => (
                  <li key={row.key} className="grid gap-2 px-4 py-3.5 sm:grid-cols-[minmax(0,13rem)_6.5rem_minmax(0,1fr)] sm:items-center sm:gap-4 md:px-5">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{row.skill}</p>
                      <p className="mt-0.5 text-sm font-medium">
                        {row.title}
                        <ShindanFocusMark metricKey={row.key} />
                      </p>
                      <p className="figures text-xs text-muted-foreground">
                        <F s={row.ratio.fiscalYear} />・計算値
                      </p>
                    </div>
                    <p className="figures text-lg font-semibold sm:text-right">{row.ratio.percent.toFixed(1)}%</p>
                    <p className="text-sm leading-6 text-muted-foreground">{row.reading}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 max-w-3xl text-xs leading-5 text-muted-foreground">
                {SKILL_PERSPECTIVE_NOTE}
                海外売上高比率は、地域別の売上を印字した会社についてだけ計算できます（掲載{overseasStated.total.toLocaleString("ja-JP")}社中{overseasStated.stated.toLocaleString("ja-JP")}社）。
                示していない指標は、有価証券報告書にその計算のもとになる印字が無いものです。海外売上や研究開発が無いことを意味しません。
              </p>
              <Fold label={<T m={{ ja: "計算式（出典は末尾の章にまとめています）", en: "Formulas (sources are gathered in the final chapter)" }} />} defaultOpen={printView}>
                <ul className="space-y-1.5 text-xs leading-5 text-muted-foreground">
                  {perspectives.map((row) => (
                    <li key={row.key}>
                      {row.title}（計算値）：{row.ratio.formula}（<F s={row.ratio.fiscalYear} />）
                    </li>
                  ))}
                </ul>
              </Fold>
              </ReportChapterGate>
            </Chapter>
          )}

          {analysis.perspectives.length > 0 && (
            <Chapter
              id="analysis"
              number={ch("analysis").number}
              title={ch("analysis").title}
              lead={<T m={{ ja: "規模と地位・成長・収益性・財務の安定・外部環境との接続の5つの問いで、数字を読みます。各観点を開くと、自社の値と業界の中央値の表が出ます。5観点を合成したスコアや格付けは作りません。", en: "The numbers are read through five questions: scale and standing, growth, profitability, financial stability, and connection to the external environment. Opening each perspective shows a table of the company's value and the industry median. No combined score or rating of the five perspectives is created." }} />}
            >
              <ReportChapterGate>
              {positionedAxes >= MIN_RADAR_AXES && (
                <div className="mb-6 grid items-center gap-6 rounded-xl border border-border bg-card p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-6">
                  <figure>
                    <PerspectiveRadar axes={axes} />
                    <figcaption className="mt-2 text-center text-xs leading-5 text-muted-foreground">
                      <span data-l="ja">外側ほど、その指標の値が業界{analysis.industryName && `（${analysis.industryName}）`}の中で大きい。点線は業界の中央値。
                    </span><span data-l="en">The further out, the larger the metric&apos;s value within the industry {analysis.industryName && `（${analysis.industryName}）`}. The dotted line is the industry median.</span></figcaption>
                  </figure>
                  <div>
                    <h3 className="font-serif text-base font-semibold"><T m={{ ja: "5観点の業界内の位置", en: "Position within the industry on five perspectives" }} /></h3>
                    <ul className="mt-3 divide-y divide-border">
                      {axes.map((a) => (
                        <li key={a.perspective} className="py-2.5">
                          <p className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="font-medium"><L s={a.perspectiveTitle} /></span>
                            <span className="figures font-semibold">{a.percentile === null ? <T m={{ ja: "分布なし", en: "No distribution" }} /> : `パーセンタイル ${a.percentile}`}</span>
                          </p>
                          <p className="figures mt-0.5 text-xs text-muted-foreground">
                            <L s={a.indicator} />
                            {a.row && <> {formatAnalysisValue(a.row, a.row.value)}（<F s={a.row.fiscalYear} />）</>}
                            {a.row?.industry && <> <span data-l="ja">・ {a.row.industry.rank}位 / {a.row.industry.members}社</span><span data-l="en">· No. {a.row.industry.rank} of {a.row.industry.members} companies</span></>}
                          </p>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs leading-5 text-muted-foreground">
                      <T m={{ ja: "各軸は観点ごとの代表の指標1つで、パーセンタイルは業界でその値より小さい会社の割合です。大きいことは良いことを意味せず（自己資本比率や海外売上高比率は会社の形を示すもの）、5つを足したり面積で比べたりする点数ではありません。", en: "Each axis is one representative metric per perspective, and the percentile is the share of companies in the industry with a smaller value. Larger does not mean better (equity ratio and overseas revenue ratio describe a company's shape), and the five are not scores to be added up or compared by area." }} />
                    </p>
                  </div>
                </div>
              )}
              <CompanyAnalysisSection company={company} companies={companies} analysis={analysis} folded openFolds={printView} />
              </ReportChapterGate>
            </Chapter>
          )}

          <Chapter
            id="valuation"
            number={ch("valuation").number}
            title={ch("valuation").title}
            lead={<T m={{ ja: "前提を入れると、これから事業が生むお金を今の価値に直して合計します（DCF法）。前提を変えると結果がどれだけ動くかを見るための章です。", en: "Enter your assumptions and the cash the business would generate is brought back to today’s value and added up (the DCF method). The chapter is for seeing how far the result moves with the assumptions." }} />}
          >
            <ReportChapterGate>
              {typeof valuation === "string" ? <p className="max-w-3xl text-sm leading-6"><T m={{ ja: `算出不可：${NO_VALUATION[valuation].ja}。`, en: `Cannot be computed: ${NO_VALUATION[valuation].en}.` }} /></p> : <ValuationLab companyId={company.id} basis={valuation} openFolds={printView} />}
            </ReportChapterGate>
          </Chapter>

          <Chapter
            id="risks"
            number={ch("risks").number}
            title={ch("risks").title}
            lead={<T m={{ ja: "監査法人がとくに重要と判断した点と、リスクの書き方が前年からどう変わったかを、有価証券報告書のとおりに示します。危なさの点数は付けません。", en: "What the audit firm judged most significant, and how the wording on risk changed from the year before, as filed. No score of danger is given." }} />}
          >
            <ReportChapterGate>
              <h3 className="font-serif text-base font-semibold"><T m={{ ja: "監査上の主要な検討事項", en: "Key audit matters" }} /></h3>
              {auditMatters === null ? (
                <p className="mt-2 text-sm leading-6"><T m={{ ja: "有価証券報告書から読み取れていません。", en: "They could not be read from the filing." }} /></p>
              ) : auditMatters.length === 0 ? (
                <p className="mt-2 text-sm leading-6"><T m={{ ja: "監査報告書に、書くべき点はないと記載されています。", en: "The audit report states that there is none to report." }} /></p>
              ) : (
                <>
                  <ul className="mt-2 max-w-3xl divide-y divide-border border-y border-border text-sm">{auditMatters.map((m) => <li key={m} lang="ja" className="py-2 leading-6">{m}</li>)}</ul>
                  <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground"><T m={{ ja: "見積もりや判断が大きく入る項目が選ばれます。問題があったという意味ではありません。", en: "These are usually items that rest on estimates and judgement. Being listed does not mean that something was wrong. Titles are shown in Japanese, as printed." }} /></p>
                </>
              )}
              <FilingChanges companyId={company.id} />
            </ReportChapterGate>
          </Chapter>

          <Chapter id="check" number={ch("check").number} title={ch("check").title} lead={<T m={{ ja: "次の期の数字を予想し、有報が出たら答え合わせをします（この章は無料です）。", en: "Forecast the next fiscal year's figures, then check the results once the annual securities report is out (this chapter is free)." }} />}>
            <PredictionPanel companyId={company.id} data={predictionDataFor(company, { explain: true })} />
          </Chapter>

          <Chapter id="sources" number={ch("sources").number} title={ch("sources").title}>
            <ReportChapterGate>
            {usedSources.length > 0 && (
              <ul className="space-y-2 text-sm leading-6">
                {usedSources.map((s) => (
                  <li key={s.id}>
                    <span className="font-medium"><L s={s.title} /></span>
                    <span className="text-muted-foreground">
                      （{s.publisher}
                      {s.publishedAt && ` ・ ${formatDateJa(s.publishedAt)}`}
                      {s.docId && ` ・ EDINET文書ID ${s.docId}`}）
                    </span>
                    <span className="figures block text-xs break-all text-muted-foreground">{s.url}</span>
                  </li>
                ))}
              </ul>
            )}
            <DataProvenance company={company} metrics={layer.metrics} revisions={revisions} />
            <h3 className="mt-8 font-serif text-base font-semibold"><T m={{ ja: "この結果の記録", en: "Record of this result" }} /></h3>
            <dl className="figures mt-2 grid max-w-md grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 text-sm">
              <dt className="text-muted-foreground"><T m={{ ja: "結果ID", en: "Result ID" }} /></dt><dd>{reportId}</dd>
              <dt className="text-muted-foreground"><T m={{ ja: "データ時点", en: "Data as of" }} /></dt><dd><F s={formatDateJa(company.updatedAt)} /></dd>
              <dt className="text-muted-foreground"><T m={{ ja: "計算の版", en: "Calculation version" }} /></dt><dd><Link href="/data-quality/metrics" className="underline underline-offset-4">{CALCULATION_VERSION}</Link></dd>
            </dl>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground"><T m={{ ja: "結果IDは、会社のデータ、計算した値、計算の版から作る番号です。どれか1つでも変わると番号が変わります。同じ番号なら、中身の数字は同じです。", en: "The result ID is made from the company’s data, the computed values and the calculation version. If any of them changes, so does the ID; the same ID means the same figures." }} /></p>
            <footer className="mt-8 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
              <p>
                {/* Since JCE-171 the report is read only inside its door (ReportGate), so the reader here
                    always holds the plan: the benefit wording stands as it is, with no open-gates variant. */}
                <span data-l="ja">日本企業百科事典のプレミアムレポートです。数値は有価証券報告書など上記の出典に印字された値と、そこから計算した値（計算値）だけを使い、株価・評価・推奨は含みません。データ時点: <F s={formatDateJa(company.updatedAt)} />。
                プレミアムプランの特典として、このレポートは印刷して第三者への提示にも使えます。
              </span><span data-l="en">A Premium report from the Japan Company Encyclopedia. It uses only values printed in the sources above, such as annual securities reports, and values computed from them (computed values), and includes no stock prices, ratings, or recommendations. Data as of <F s={formatDateJa(company.updatedAt)} />. As a Premium plan benefit, this report can be printed and shown to third parties.</span></p>
            </footer>
            </ReportChapterGate>
          </Chapter>
        </div>
      </div>
    </div>
  );
}
