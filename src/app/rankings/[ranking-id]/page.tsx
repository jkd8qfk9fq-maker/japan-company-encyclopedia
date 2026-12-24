import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildRanking, MIN_COMPANIES, rankingReading, RANKING_IDS, type RankingId } from "@/lib/rankings";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { rankingFigures } from "@/lib/rankings-data";
import { figureEn } from "@/lib/figure-en";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { ScopeLine } from "@/components/feature/scope-line";

type Props = { params: Promise<{ "ranking-id": string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return RANKING_IDS.map((id) => ({ "ranking-id": id }));
}

const isRankingId = (id: string): id is RankingId => (RANKING_IDS as readonly string[]).includes(id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params)["ranking-id"];
  if (!isRankingId(id)) return {};
  const ranking = buildRanking(id, await rankingFigures());
  return {
    title: `${ranking.title}ランキング`,
    description: `${ranking.measure}で業界を並べました。${ranking.formula}。算出方法・対象企業数・決算期つき。`,
    alternates: { canonical: `/rankings/${id}` },
  };
}

export default async function RankingPage({ params }: Props) {
  const id = (await params)["ranking-id"];
  if (!isRankingId(id)) notFound();
  const data = await rankingFigures();
  const ranking = buildRanking(id, data);
  const reading = rankingReading(ranking);
  const companies = ranking.rows.reduce((acc, r) => acc + r.companies, 0);
  const years = new Map<string, number>();
  for (const i of data.industries) for (const y of i.fiscalYears) years.set(y.fiscalYear, (years.get(y.fiscalYear) ?? 0) + y.companies);
  const topYears = [...years.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  // The scope line's period mode counts only the ranked industries, matching its coverage figure.
  const rankedIds = new Set(ranking.rows.map((r) => r.id));
  const rankedYears = new Map<string, number>();
  for (const i of data.industries) {
    if (!rankedIds.has(i.id)) continue;
    for (const y of i.fiscalYears) rankedYears.set(y.fiscalYear, (rankedYears.get(y.fiscalYear) ?? 0) + y.companies);
  }
  const topRankedYear = [...rankedYears.entries()].sort((a, b) => b[1] - a[1])[0]!;
  const max = Math.max(...ranking.rows.map((r) => Math.abs(r.value)), 0);

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
      <p className="text-sm"><Link href="/rankings" className="underline underline-offset-2"><T m={{ ja: "業界ランキング", en: "Industry rankings" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><L s={ranking.title} /></h1>
      <p className="mt-2 text-sm text-muted-foreground"><L s={ranking.measure} /><T m={{ ja: "の大きい順に並べたもので、値の区分であって業界の優劣の判定ではありません。", en: ", from largest to smallest. The order is by the figure; it is not a judgment of better or worse industries." }} /></p>
      {/* JCE-237: 特集・ランキング共通の対象期・母数・出典の最小1行。算出方法の詳細は最下部のまま。 */}
      <ScopeLine
        className="mt-3"
        period={{
          ja: `各社の最新期（会社により決算期が異なり、最多は${topRankedYear[0]}・${topRankedYear[1].toLocaleString("ja-JP")}社）`,
          en: `Each company's latest period (fiscal year-ends vary; most common: ${figureEn(topRankedYear[0])}, ${topRankedYear[1].toLocaleString("en-US")} companies)`,
        }}
        coverage={{
          ja: `${ranking.rows.length}業界・計${companies.toLocaleString("ja-JP")}社`,
          en: `${ranking.rows.length} industries, ${companies.toLocaleString("en-US")} companies in total`,
        }}
      />

      {reading && (
        <section aria-labelledby="reading" className="mt-8">
          <h2 id="reading" className="font-serif text-lg font-semibold"><T m={{ ja: "この並びから読み取れること", en: "What this order shows" }} /></h2>
          <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
            <T
              m={{
                ja: `首位は${reading.top.name}で、${ranking.format(reading.top.value)}です。順位をつけた${ranking.rows.length}業界の中央値は${ranking.format(reading.medianValue)}で、首位との差は${ranking.formatDifference(reading.top.value - reading.medianValue)}あります。対象は${ranking.rows.length}業界・計${companies.toLocaleString("ja-JP")}社で、数字はいずれも有価証券報告書の印字値から求めた計算値です。`,
                en: `${INDUSTRY_LABELS[reading.top.id].nameEn} comes first, at ${figureEn(ranking.format(reading.top.value))}. The median of the ${ranking.rows.length} ranked industries is ${figureEn(ranking.format(reading.medianValue))}, a gap of ${figureEn(ranking.formatDifference(reading.top.value - reading.medianValue))}. This covers ${ranking.rows.length} industries and ${companies.toLocaleString("ja-JP")} companies; every figure is computed from values printed in annual securities reports.`,
              }}
            />
          </p>
        </section>
      )}

      <ol className="mt-8 divide-y divide-border border-y border-border">
        {ranking.rows.map((row) => (
          <li key={row.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm">
            <span className="figures text-muted-foreground"><T m={{ ja: `${row.rank}位`, en: String(row.rank) }} /></span>
            <span>
              <Link href={`/industries/${row.id}`} className="font-medium underline-offset-2 hover:underline"><L s={row.name} /></Link>
              <span className="mt-1 block h-1.5 rounded-full bg-muted" aria-hidden>
                <span className="block h-1.5 rounded-full bg-navy" style={{ width: `${max > 0 ? Math.max(2, (Math.abs(row.value) / max) * 100) : 0}%` }} />
              </span>
            </span>
            <span className="text-right">
              <span className="figures font-medium"><F s={ranking.format(row.value)} /></span>
              <span className="block text-xs text-muted-foreground"><F s={`${row.companies}社`} /></span>
            </span>
          </li>
        ))}
      </ol>

      {ranking.excluded.length > 0 && (
        <p className="mt-4 text-xs leading-6 text-muted-foreground">
          <T
            m={{
              ja: `順位をつけていない業界（数字の裏付けとなる会社が${MIN_COMPANIES}社未満）：${ranking.excluded.map((e) => `${e.name}（${e.companies}社）`).join("、")}`,
              en: `Industries not ranked (fewer than ${MIN_COMPANIES} companies behind the figure): ${ranking.excluded.map((e) => `${INDUSTRY_LABELS[e.id].nameEn} (${e.companies})`).join(", ")}`,
            }}
          />
        </p>
      )}

      <section aria-labelledby="method" className="mt-10 rounded-md border border-border bg-paper p-5 text-sm leading-7">
        <h2 id="method" className="font-serif text-lg font-semibold"><T m={{ ja: "算出方法", en: "How it is calculated" }} /></h2>
        <dl className="mt-2 grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground"><T m={{ ja: "計算式", en: "Formula" }} /></dt>
          <dd><L s={ranking.formula} /></dd>
          <dt className="text-muted-foreground"><T m={{ ja: "対象企業", en: "Companies covered" }} /></dt>
          <dd>
            <T m={{ ja: `掲載企業${data.totals.companies.toLocaleString("ja-JP")}社のうち、順位をつけた${ranking.rows.length}業界で計${companies.toLocaleString("ja-JP")}社。会社は主な業界1つに数えます。`, en: `Of the ${data.totals.companies.toLocaleString("ja-JP")} listed companies, ${companies.toLocaleString("ja-JP")} in the ${ranking.rows.length} ranked industries. Each company is counted once, in its main industry.` }} />
          </dd>
          <dt className="text-muted-foreground"><T m={{ ja: "欠損の扱い", en: "Missing figures" }} /></dt>
          <dd><L s={ranking.basis} /></dd>
          <dt className="text-muted-foreground"><T m={{ ja: "決算期", en: "Fiscal year" }} /></dt>
          <dd>
            <T
              m={{
                ja: `各社の最新期（有価証券報告書）。多い順に${topYears.map(([y, n]) => `${y} ${n.toLocaleString("ja-JP")}社`).join("、")}。決算期が同じ日とは限りません。`,
                en: `Each company's latest annual securities report. Most common: ${topYears.map(([y, n]) => `${figureEn(y)} (${n.toLocaleString("ja-JP")} companies)`).join(", ")}. Fiscal years do not all end on the same day.`,
              }}
            />
          </dd>
          <dt className="text-muted-foreground"><T m={{ ja: "更新", en: "Updates" }} /></dt>
          <dd><T m={{ ja: "掲載データの更新にあわせて、サイトの公開時に自動で集計し直します。", en: "Recalculated automatically each time the site is published with updated data." }} /></dd>
        </dl>
      </section>
    </div>
  );
}
