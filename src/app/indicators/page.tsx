import type { Metadata } from "next";
import Link from "next/link";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { formatIndicatorValue, indicators, industriesForIndicator, latestObservation, observationPeriodLabel, previousObservation } from "@/lib/indicators";
import { regionOf } from "@/lib/business-cycles";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import type { Indicator } from "@/types/indicator";

/*
 * The list the articles, the indicators digest and the sitemap have linked to since JCE-180; it had no page (JCE-390).
 * The publishers' own values, the period each belongs to, and which industries' pages show it. No judgment; estimates are on their own page (JCE-449).
 */
export const metadata: Metadata = {
  title: "経済指標",
  description: "GDP・物価・雇用・貿易・消費・為替など、企業を取り巻く環境を示す公的統計の最新値と前回値の一覧。公表した機関の値をそのまま、出典つきで収録しています。",
  alternates: { canonical: "/indicators" },
};

const DEMAND = /^japan-(retail|housing)-/;
const TRADE = /^japan-(exports|imports)(-|$)/;

const GROUPS = [
  { ja: "日本：景気・物価・雇用・金融", en: "Japan: economy, prices, jobs and finance", has: (i: Indicator) => regionOf(i.id) === "japan" && i.id !== "usd-jpy" && !DEMAND.test(i.id) && !TRADE.test(i.id) },
  { ja: "日本：消費と住宅", en: "Japan: consumption and housing", has: (i: Indicator) => DEMAND.test(i.id) },
  { ja: "日本：貿易（品目・地域）", en: "Japan: trade by product and region", has: (i: Indicator) => TRADE.test(i.id) },
  { ja: "米国・為替", en: "United States and exchange rate", has: (i: Indicator) => i.id.startsWith("us") },
  { ja: "欧州・中国・G7", en: "Euro area, China and G7", has: (i: Indicator) => regionOf(i.id) === "world" },
];

/** The publishers' own calendars; the dates are theirs to change, so none is copied here. */
const CALENDARS = [
  { href: "https://www.e-stat.go.jp/release-calendar", ja: "日本の政府統計（e-Stat）", en: "Japanese government statistics (e-Stat)" },
  { href: "https://www.boj.or.jp/about/calendar/index.htm", ja: "日本銀行", en: "Bank of Japan" },
  { href: "https://fred.stlouisfed.org/releases/calendar", ja: "米国ほか（FRED）", en: "United States and others (FRED)" },
];

function Value({ indicator, at }: { indicator: Indicator; at: { date: string; value: number } }) {
  return (
    <>
      <F s={observationPeriodLabel(indicator, at.date)} /> <span className="figures font-semibold text-foreground">{formatIndicatorValue(indicator, at.value)}</span>
    </>
  );
}

export default function IndicatorsPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8">
      <h1 className="font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "経済指標", en: "Economic indicators" }} /></h1>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        <T m={{
          ja: `会社の売上や費用は、物価・雇用・為替などの環境の中で動きます。その環境を示す公的統計${indicators.length}件の最新値と前回値です。公表した機関の値をそのまま収録し、毎週更新しています。ここにある値は公表された実績で、見積もりは含みません。`,
          en: `A company’s sales and costs move within an environment of prices, jobs and exchange rates. These are the latest and previous values of ${indicators.length} public statistics that describe it, as published and updated weekly. The values here are published figures, not estimates.`,
        }} />
      </p>
      <p className="mt-4 flex flex-wrap gap-2"><Link href="/indicators/outlook" className="inline-flex min-h-11 items-center rounded-full border border-foreground px-5 text-sm font-medium hover:bg-muted"><T m={{ ja: "産業の見通し（過去の答え合わせつき）", en: "Industry outlook, checked against past years" }} /></Link>
        <Link href="/indicators/compare" className="inline-flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-medium hover:border-foreground"><T m={{ ja: "2つの指標を比べる（変化率・時差・相関）", en: "Compare two indicators (change, time lag, correlation)" }} /></Link>
        <Link href="/indicators/company" className="inline-flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-medium hover:border-foreground"><T m={{ ja: "会社の業績と並べる", en: "Beside a company’s results" }} /></Link>
        <Link href="/indicators/industries" className="inline-flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-medium hover:border-foreground"><T m={{ ja: "経済の動きに触れている業界と会社", en: "Industries and companies that write about it" }} /></Link></p>
      {GROUPS.map((group) => (
        <section key={group.en} className="mt-10">
          <h2 className="font-serif text-xl font-semibold"><T m={group} /></h2>
          <ul className="mt-3">
            {indicators.filter(group.has).map((indicator) => {
              const latest = latestObservation(indicator);
              const previous = previousObservation(indicator);
              const industries = industriesForIndicator(indicator.id);
              return (
                <li key={indicator.id} className="border-t border-border py-4 text-sm leading-6">
                  <Link href={`/indicators/${indicator.id}`} className="link-ink inline-flex min-h-11 items-center text-base font-semibold"><L s={indicator.name} /></Link>
                  <p className="text-xs leading-5 text-muted-foreground"><T m={{ ja: "単位：", en: "Unit: " }} /><L s={indicator.unit} /></p>
                  {latest && <p className="mt-1"><T m={{ ja: "最新　", en: "Latest: " }} /><Value indicator={indicator} at={latest} /></p>}
                  {previous && <p className="text-muted-foreground"><T m={{ ja: "前回　", en: "Previous: " }} /><Value indicator={indicator} at={previous} /></p>}
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    <T m={{ ja: "出典：", en: "Source: " }} /><a href={indicator.source.url} target="_blank" rel="noopener noreferrer" className="link-ink"><L s={indicator.source.name} /></a>
                  </p>
                  {industries.length > 0 && (
                    <p className="mt-1 text-xs leading-6 text-muted-foreground">
                      <T m={{ ja: "この指標を載せている業界：", en: "Industries that show it: " }} />
                      {industries.map(({ industryId }, n) => (
                        <span key={industryId}>{n > 0 && <T m={{ ja: "、", en: ", " }} />}<Link href={`/industries/${industryId}`} className="link-ink"><T m={{ ja: INDUSTRY_LABELS[industryId].name, en: INDUSTRY_LABELS[industryId].nameEn }} /></Link></span>
                      ))}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <section className="mt-10">
        <h2 className="font-serif text-xl font-semibold"><T m={{ ja: "次の公表日を調べる", en: "Next release dates" }} /></h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground"><T m={{ ja: "公表の予定は、公表する機関のページで確かめられます。", en: "The publishers keep their own calendars." }} /></p>
        <ul className="mt-2 flex flex-wrap gap-x-5 text-sm">
          {CALENDARS.map((c) => <li key={c.href}><a href={c.href} target="_blank" rel="noopener noreferrer" className="link-ink inline-flex min-h-11 items-center"><T m={c} /></a></li>)}
        </ul>
      </section>
    </div>
  );
}
