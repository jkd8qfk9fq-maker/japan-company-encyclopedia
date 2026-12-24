import type { Metadata } from "next";
import Link from "next/link";
import { buildRankings, MIN_COMPANIES } from "@/lib/rankings";
import { rankingFigures } from "@/lib/rankings-data";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";

export const metadata: Metadata = {
  title: "業界ランキング",
  description: "掲載企業の有価証券報告書の数値から集計した、業界の並び（海外売上高比率・売上高の伸び・従業員数の伸び・純利益率）。算出方法と対象企業数つき。",
  alternates: { canonical: "/rankings" },
};

/** 業界ランキング (JCE-062): rebuilt with the site from the released companies, so it follows every data update. */
export default async function RankingsPage() {
  const data = await rankingFigures();
  const rankings = buildRankings(data);
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">RANKINGS</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "業界ランキング", en: "Industry rankings" }} /></h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: `掲載${data.totals.companies.toLocaleString("ja-JP")}社の有価証券報告書の数値を、業界ごとに集計して大きい順に並べました。`, en: `Figures from the annual securities reports of ${data.totals.companies.toLocaleString("ja-JP")} listed companies, totaled by industry and shown from largest to smallest.` }} />
      </p>
      <p className="mt-1 max-w-2xl text-[0.6875rem] leading-5 text-muted-foreground">
        <T m={{ ja: `並びは値の大きさの順で、金額・値の区分であって業界の優劣の判定ではありません。裏付けとなる会社が${MIN_COMPANIES}社未満の業界は順位をつけていません。`, en: `The order is by the size of the figure; it is not a judgment of better or worse industries. Industries with fewer than ${MIN_COMPANIES} companies behind the figure are not ranked.` }} />
      </p>
      <ul className="mt-8 grid gap-5 md:grid-cols-2">
        {rankings.map((r) => (
          <li key={r.id} className="rounded-md border border-border p-5">
            <h2 className="font-serif text-xl font-semibold">
              <Link href={`/rankings/${r.id}`} className="underline-offset-4 hover:underline"><L s={r.title} /></Link>
            </h2>
            <p className="mt-1 text-xs text-muted-foreground"><L s={r.measure} /></p>
            <ol className="mt-3 space-y-1 text-sm">
              {r.rows.slice(0, 3).map((row) => (
                <li key={row.id} className="flex justify-between gap-3">
                  <span><span className="figures mr-2 text-muted-foreground"><T m={{ ja: `${row.rank}位`, en: String(row.rank) }} /></span><L s={row.name} /></span>
                  <span className="figures"><F s={r.format(row.value)} /></span>
                </li>
              ))}
            </ol>
            <Link href={`/rankings/${r.id}`} className="mt-3 inline-flex min-h-11 items-center text-sm underline underline-offset-2"><T m={{ ja: `全${r.rows.length}業界と算出方法`, en: `All ${r.rows.length} industries and how it is calculated` }} /></Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-muted-foreground">
        <T m={{ ja: "診断を受けた人の4軸の傾向を産業ごとにまとめた", en: "The " }} />
        <a href="https://shindan.kigyo-hyakka.com/map/" className="underline underline-offset-2" target="_blank" rel="noopener"><T m={{ ja: "産業タイプマップ", en: "Industry Type Map" }} /></a>
        <T m={{ ja: "は、企業タイプ診断のサイトにあります（集計に加えることを選んだ人の値だけを、合計として集計したものです）。", en: " on the Company Type Quiz site (in Japanese) shows quiz takers’ tendencies on four axes by industry. It adds up only the values of people who chose to be included." }} />
      </p>
    </div>
  );
}
