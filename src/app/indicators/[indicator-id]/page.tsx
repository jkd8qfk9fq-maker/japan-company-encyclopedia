import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import {
  changeFromPrevious,
  formatIndicatorValue,
  getIndicator,
  indicators,
  industriesForIndicator,
  latestObservation,
  observationPeriodLabel,
  observationPeriodLabelEn,
  previousObservation,
  revisionsOf,
} from "@/lib/indicators";
import { cyclesFor } from "@/lib/business-cycles";
import { seriesFor } from "@/lib/indicator-series";
import { isDifference, shiftMonths } from "@/lib/series-math";
import { LinkBasis } from "@/components/indicators/link-basis";
import { IndicatorRecord } from "@/components/indicators/indicator-record";
import { IndicatorHistory } from "@/components/indicators/indicator-history";
import { formatDateJa } from "@/lib/utils/format";
import { SITE_NAME } from "@/lib/site";
import type { Indicator } from "@/types/indicator";
import { F } from "@/components/i18n/figure";
import { T } from "@/components/i18n/t";
import { L } from "@/components/i18n/label";

/*
 * One page per indicator (JCE-078 §4) — the only per-indicator route; the count grows with the
 * indicator list, never with the company count. Values are the publisher's own, held as a monthly
 * snapshot; the page shows the latest value, the one before it, the long run with its recessions and the recent
 * observations, with the source named. An indicator is environment, not a forecast.
 */
export const dynamicParams = false;

export async function generateStaticParams() {
  return indicators.map((i) => ({ "indicator-id": i.id }));
}

export async function generateMetadata({ params }: PageProps<"/indicators/[indicator-id]">): Promise<Metadata> {
  const indicator = getIndicator((await params)["indicator-id"]);
  if (!indicator) return {};
  return {
    title: indicator.name,
    description: `${indicator.name}（${indicator.source.name}）の公表値を収録したページ。最新値と前回値、2000年以降（または統計の開始以降）の推移と観測値を、出典つきで示します。`,
    alternates: { canonical: `/indicators/${indicator.id}` },
    openGraph: { title: `${indicator.name}｜${SITE_NAME}`, type: "article" },
  };
}

function Period({ indicator, date }: { indicator: Indicator; date: string }) {
  return <T m={{ ja: observationPeriodLabel(indicator, date), en: observationPeriodLabelEn(indicator, date) }} />;
}

const MONTHS_AFTER = [6, 12, 18, 24];

/** From each official peak: how far the series had moved so many months on. The one table that sets past recessions side by side. */
function PastRecessions({ indicator }: { indicator: Indicator }) {
  const at = new Map(indicator.observations.map((o) => [o.date, o.value]));
  const difference = isDifference({ frequency: indicator.frequency, unit: indicator.unit, points: indicator.observations });
  // A quarterly value belongs to the quarter the month falls in.
  const read = (month: string) => at.get(indicator.frequency === "monthly" ? month : `${month.slice(0, 5)}${String(Math.floor((Number(month.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`) ?? null;
  const rows = cyclesFor(indicator.id).flatMap(({ peak, trough }) => {
    const base = read(peak);
    if (base === null) return [];
    return [{ peak, trough, moved: MONTHS_AFTER.map((n) => { const v = read(shiftMonths(peak, n)); return v === null ? null : difference ? v - base : (v / base - 1) * 100; }) }];
  });
  if (rows.length === 0) return null;
  const month = (d: string) => ({ ja: `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月`, en: d.slice(0, 7) });
  const text = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: difference ? 2 : 1 })}${difference ? "" : "%"}`;
  return (
    <section className="mt-10">
      <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "過去の景気後退期での動き", en: "In past recessions" }} /></h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground"><T m={difference ? { ja: "景気の山から何か月後かごとに、山の月の値からの差（計算値）を並べています。", en: "Difference from the value in the month of the peak, by months after it (computed)." } : { ja: "景気の山から何か月後かごとに、山の月の値と比べた変化率（計算値: その月の値 ÷ 山の月の値 − 1）を並べています。", en: "Change from the value in the month of the peak, by months after it (computed: value ÷ value at the peak − 1)." }} /></p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full max-w-xl border-collapse text-sm">
          <thead><tr className="border-b border-foreground/40 text-xs"><th scope="col" className="py-2 pr-2 text-left font-medium"><T m={{ ja: "景気の山〜谷", en: "Peak to trough" }} /></th>{MONTHS_AFTER.map((n) => <th key={n} scope="col" className="py-2 pl-2 text-right font-medium"><T m={{ ja: `${n}か月`, en: `${n} mo.` }} /></th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.peak} className="border-b border-border/70"><th scope="row" className="py-1.5 pr-2 text-left text-xs leading-5 font-normal"><T m={{ ja: `${month(r.peak).ja}〜${month(r.trough).ja}`, en: `${month(r.peak).en} to ${month(r.trough).en}` }} /></th>{r.moved.map((v, i) => <td key={MONTHS_AFTER[i]} className="figures py-1.5 pl-2 text-right whitespace-nowrap">{v === null ? "—" : text(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

export default async function IndicatorPage({ params }: PageProps<"/indicators/[indicator-id]">) {
  const indicator = getIndicator((await params)["indicator-id"]);
  if (!indicator) notFound();

  const latest = latestObservation(indicator);
  const previous = previousObservation(indicator);
  const change = changeFromPrevious(indicator);
  const signed = change && `${change.value > 0 ? "+" : change.value < 0 ? "−" : "±"}${Math.abs(change.value).toLocaleString("ja-JP", { minimumFractionDigits: change.kind === "percent" ? 1 : 0, maximumFractionDigits: change.kind === "percent" ? 1 : 2 })}`;
  const revised = revisionsOf(indicator.id);
  const recent = [...indicator.observations].reverse().slice(0, 24);
  const related = industriesForIndicator(indicator.id);
  const below = Math.round((indicator.observations.filter((o) => latest && o.value < latest.value).length / indicator.observations.length) * 100);

  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8 md:pt-5">
      <p className="text-sm">
        <Link href="/analysis" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
          <T m={{ ja: "← 企業分析（5観点）へ", en: "← Company analysis" }} />
        </Link>
      </p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><L s={indicator.name} /></h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "出典: ", en: "Source: " }} />
        <a href={indicator.source.url} target="_blank" rel="noopener" className="underline underline-offset-4">
          <L s={indicator.source.name} />
        </a>
        <T m={{ ja: "・単位: ", en: " · Unit: " }} /><L s={indicator.unit} /><T m={{ ja: `・頻度: ${indicator.frequency === "monthly" ? "月次" : "四半期"}・取得日: `, en: ` · ${indicator.frequency === "monthly" ? "Monthly" : "Quarterly"} · Retrieved: ` }} /><F s={formatDateJa(indicator.updatedAt)} />
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "公表された値をそのまま収録したものです。この指標は企業を取り巻く環境を示すもので、特定の会社や業界の業績を予測するものではありません。", en: "Values are held exactly as published. The indicator describes the environment companies work in; it does not forecast the results of any company or industry." }} />
      </p>

      {latest && (
        <section className="mt-8">
          <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "最新の値", en: "Latest value" }} /></h2>
          <p className="figures mt-2 text-2xl font-semibold">
            {formatIndicatorValue(indicator, latest.value)}
            <span className="ml-1 text-base font-normal"><L s={indicator.unit} /></span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            <Period indicator={indicator} date={latest.date} />
            {previous && (
              <>
                <T m={{ ja: `・前回（${observationPeriodLabel(indicator, previous.date)}）: `, en: ` · Previous (${observationPeriodLabelEn(indicator, previous.date)}): ` }} />{formatIndicatorValue(indicator, previous.value)}
                {change && (
                  <T m={
                    change.kind === "percent"
                      ? { ja: `・前回比 ${signed}%（計算値: 最新値 ÷ 前回値 − 1）`, en: ` · Change ${signed}% (computed: latest ÷ previous − 1)` }
                      : change.kind === "points"
                        ? { ja: `・前回との差 ${signed}ポイント（計算値: 最新値 − 前回値）`, en: ` · Change ${signed} points (computed: latest − previous)` }
                        : { ja: `・前回との差 ${signed}（計算値: 最新値 − 前回値）`, en: ` · Change ${signed} (computed: latest − previous)` }
                  } />
                )}
              </>
            )}
          </p>
          <p className="mt-1 text-sm text-muted-foreground"><T m={{ ja: `収録している${indicator.observations.length}回（${observationPeriodLabel(indicator, indicator.observations[0]!.date)}から）のうち、最新の値より低い回は${below}%です（計算値）。`, en: `Of the ${indicator.observations.length} readings held (from ${observationPeriodLabelEn(indicator, indicator.observations[0]!.date)}), ${below}% are lower than the latest (computed).` }} /></p>
        </section>
      )}

      <section className="mt-10">
        <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "長期の推移", en: "Over the long term" }} /></h2>
        <IndicatorHistory series={seriesFor(indicator)} />
      </section>

      <PastRecessions indicator={indicator} />

      <section className="mt-10">
        <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "最近の観測値", en: "Recent readings" }} /></h2>
        <div className="mt-3 overflow-x-auto">
          <table className="border-collapse text-sm">
            <thead>
              <tr className="border-b border-foreground/40 text-left">
                <th scope="col" className="py-2 pr-6 font-medium"><T m={{ ja: "期間", en: "Period" }} /></th>
                <th scope="col" className="py-2 text-right font-medium"><T m={{ ja: "値（", en: "Value (" }} /><L s={indicator.unit} /><T m={{ ja: "）", en: ")" }} /></th>
              </tr>
            </thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.date} className="border-b border-border/70">
                  <td className="py-1.5 pr-6 whitespace-nowrap"><Period indicator={indicator} date={o.date} /></td>
                  <td className="figures py-1.5 text-right whitespace-nowrap">{formatIndicatorValue(indicator, o.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          <T m={{ ja: `直近${recent.length}回を表示しています。収録している全期間の値は、上の「長期の推移」からCSVかExcelで保存できます。`, en: `The latest ${recent.length} readings. Every value held can be saved as CSV or Excel from “Over the long term” above.` }} />
        </p>
      </section>

      {revised.length > 0 && (
        <section className="mt-10">
          <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "公表後に改定された値", en: "Values revised after publication" }} /></h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "公表機関は、あとから届いた資料を反映して、発表した値を見直すことがあります。当時の判断を振り返るときは、改定前の値を使ってください。", en: "Publishers revise figures as later returns come in. To look back at a decision made at the time, use the value before the revision." }} /></p>
          <div className="mt-3 overflow-x-auto">
            <table className="border-collapse text-sm">
              <thead>
                <tr className="border-b border-foreground/40 text-left">
                  <th scope="col" className="py-2 pr-6 font-medium"><T m={{ ja: "期間", en: "Period" }} /></th>
                  <th scope="col" className="py-2 pr-6 text-right font-medium"><T m={{ ja: "改定前", en: "Before" }} /></th>
                  <th scope="col" className="py-2 pr-6 text-right font-medium"><T m={{ ja: "改定後", en: "After" }} /></th>
                  <th scope="col" className="py-2 font-medium"><T m={{ ja: "確認日", en: "Seen on" }} /></th>
                </tr>
              </thead>
              <tbody>
                {revised.slice(0, 24).map((x) => (
                  <tr key={`${x.seenOn}-${x.date}`} className="border-b border-border/70">
                    <td className="py-1.5 pr-6 whitespace-nowrap"><Period indicator={indicator} date={x.date} /></td>
                    <td className="figures py-1.5 pr-6 text-right whitespace-nowrap">{formatIndicatorValue(indicator, x.before)}</td>
                    <td className="figures py-1.5 pr-6 text-right whitespace-nowrap">{formatIndicatorValue(indicator, x.after)}</td>
                    <td className="py-1.5 whitespace-nowrap"><F s={formatDateJa(x.seenOn)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={{ ja: "確認日は、このサイトが値の変化を見つけた日です。公表機関が改定した日とは違うことがあります。2026年12月25日より前の改定は記録していません。", en: "“Seen on” is the day this site found the change, which may differ from the day the publisher made it. Revisions before December 25, 2026 were not recorded." }} /></p>
        </section>
      )}

      <IndicatorRecord id={indicator.id} latest={latest?.date} />

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "この指標を並べる業界", en: "Industries shown with this indicator" }} /></h2>
          <ul className="mt-3 space-y-2 text-sm leading-6">
            {related.map(({ industryId, note, basis }) => (
              <li key={industryId}>
                <Link href={`/industries/${industryId}`} className="underline underline-offset-4">
                  <T m={{ ja: INDUSTRY_LABELS[industryId].name, en: INDUSTRY_LABELS[industryId].nameEn }} />
                </Link>
                <span className="block text-muted-foreground"><L s={note} /></span>
                <LinkBasis basis={basis} industryId={industryId} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
