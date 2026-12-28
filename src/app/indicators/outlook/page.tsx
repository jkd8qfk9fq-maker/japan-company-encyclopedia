import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { IndustryOutlook } from "@/components/indicators/industry-outlook";
import { indicators } from "@/lib/indicators";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { forMonths, outlook, usualMiss } from "@/lib/industry-outlook";
import { outlookData } from "@/lib/industry-outlook-data";
import { companyRepository } from "@/lib/repositories";

export const metadata: Metadata = {
  title: "産業の見通し：経済指標と業界の業績",
  description: "業界ごとの売上の伸びを、公的な経済指標と過去の有価証券報告書から見積もります。過去の年度を同じ方法で見積もったときにどれだけ外れたかを、必ず並べて示します。",
  alternates: { canonical: "/indicators/outlook" },
};

const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;

/** 産業の見通し (JCE-449). Built from the filings and indicators of the day; the reader's choices are computed in the browser. */
export default async function IndustryOutlookPage() {
  const data = outlookData(await companyRepository.list());
  const { trusted, industries } = data.measures.revenue;
  const year = `${data.target.slice(0, 4)}年${Number(data.target.slice(5))}月期`;
  const rows = industries.flatMap((i) => {
    const o = outlook(i.years, forMonths(data.indicators, data.months, i.years.map((y) => y.month)), trusted);
    return o ? [{ ...i, o, last: i.years.at(-1)! }] : [];
  });
  const names = Object.fromEntries(industries.map((i) => [i.id, [INDUSTRY_LABELS[i.id].name, INDUSTRY_LABELS[i.id].nameEn] as [string, string]]));
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8">
      <p className="text-sm"><Link href="/indicators" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"><T m={{ ja: "← 経済指標の一覧へ", en: "← All economic indicators" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "産業の見通し", en: "Industry outlook" }} /></h1>
      <p className="mt-3 mb-8 text-sm leading-7 text-muted-foreground"><T m={{
        ja: `業界の売上の伸びを、公的な経済指標${data.indicators.length}件と過去の有価証券報告書から機械的に見積もります。事実ではなく計算値です。過去の年度を同じ方法で見積もった結果と、その外れ方を必ず並べます。`,
        en: `A mechanical estimate of how fast each industry’s revenue grows, from ${data.indicators.length} public indicators and past annual securities reports. It is a calculation, not a fact, and it always stands beside how far the same method missed in past years.`,
      }} /></p>

      <IndustryOutlook data={data} names={names} />

      <section className="mt-12">
        <h2 className="font-serif text-xl font-semibold"><T m={{ ja: `全業界の見積もり（${year}、売上高の伸び）`, en: `All industries (fiscal year to ${data.target}, revenue growth)` }} /></h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground"><T m={{ ja: "並びは業界の分類順で、順位ではありません。単位は%、各業界の会社の中央値です。±は、過去の年度で外れた大きさの平均です。", en: "In classification order, not a ranking. Percent; the middle company of each industry. ± is the average miss in past years." }} /></p>
        <table className="mt-3 w-full text-sm">
          <thead><tr className="border-b border-foreground/40 text-right align-bottom text-xs">
            <th scope="col" className="py-2 pr-2 text-left font-medium"><T m={{ ja: "業界", en: "Industry" }} /></th>
            <th scope="col" className="py-2 pr-2 font-medium whitespace-nowrap"><T m={{ ja: "前年度", en: "Last year" }} /><span className="block font-normal text-muted-foreground"><T m={{ ja: "実績", en: "actual" }} /></span></th>
            <th scope="col" className="py-2 pr-2 font-medium whitespace-nowrap"><T m={{ ja: "上半期", en: "First half" }} /><span className="block font-normal text-muted-foreground"><T m={{ ja: "実績", en: "actual" }} /></span></th>
            <th scope="col" className="py-2 font-medium"><T m={{ ja: "通期", en: "Full year" }} /><span className="block font-normal text-muted-foreground"><T m={{ ja: "見積もり±外れ", en: "estimate ± miss" }} /></span></th>
          </tr></thead>
          <tbody>{rows.map(({ id, last, half, o }) => (
            <tr key={id} className="border-b border-border/70 text-right">
              <th scope="row" className="py-2 pr-2 text-left font-normal"><Link href={`/industries/${id}`} className="link-ink"><T m={{ ja: INDUSTRY_LABELS[id].name, en: INDUSTRY_LABELS[id].nameEn }} /></Link></th>
              <td className="figures py-2 pr-2">{signed(last.value)}</td>
              <td className="figures py-2 pr-2">{half ? signed(half.value) : "—"}</td>
              <td className="figures py-2 whitespace-nowrap">{signed(o.next)} <span className="text-muted-foreground">±{usualMiss(o).toFixed(1)}</span>{!o.helped && "*"}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={{
          ja: "* 過去の検証で、経済指標を使っても「それまでの平均」より外れが小さくならなかった業界です。指標は使わず、平均をそのまま置いています。表にない業界は、比べられる3月決算の会社が10社に満たない年があり、見積もりません。",
          en: "* In past years the indicators did not miss by less than the plain average of the years before, so the average is shown instead. Industries not listed have too few comparable companies closing in March (fewer than 10) and are not estimated.",
        }} /></p>
      </section>

      <section className="mt-10 border-t border-border pt-5 text-xs leading-6 text-muted-foreground">
        <h2 className="text-sm font-semibold text-foreground"><T m={{ ja: "計算の方法と限界", en: "Method and limits" }} /></h2>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li><T m={{ ja: "業界の伸び：3月決算の会社ごとに、同じ会計基準・同じ行・同じ範囲の売上高を前の年度と比べ、その中央値を取ります。いま掲載している会社だけが対象なので、上場をやめた会社は過去の年度に入りません。", en: "Industry growth: for each company closing in March, revenue against the year before under the same standard, row and scope; the median of those. Only companies listed on this site now are included, so companies that have since delisted are missing from past years." }} /></li>
          <li><T m={{ ja: "見積もり：指標ごとに、12か月平均の前年からの変化と業界の伸びの直線を過去の年度から引き、全指標の答えを単純に平均します。指標は、いま公表済みの月までしか使いません。過去の年度の検証も、同じ時期までの指標と、それより前の年度だけで計算しています。", en: "Estimate: for each indicator, a straight line through past years between the change in its twelve-month average and the industry’s growth; the answers of all indicators are then simply averaged. Only months already published are used, and each past year is tested with indicators up to the same time of year and with earlier years only." }} /></li>
          <li><T m={{ ja: "限界：検証できるのは5〜6年分で、コロナ禍の落ち込みと反動を含みます。検証には、公表後に改定された指標の値を使っているため、当時の実力より良く見えることがあります。平均する方法は、同じ過去の年度で3つの方法を比べて選びました。値上げ・買収・制度の変更など、過去にない動きは見積もれません。", en: "Limits: only five or six years can be tested, and they include the pandemic’s fall and rebound. The tests use indicators as revised since, which can flatter them. Averaging was chosen by comparing three methods on those same years. Moves without precedent, such as pricing, acquisitions or rule changes, cannot be estimated." }} /></li>
          <li><T m={{ ja: "業界の中央値の見積もりで、個別の会社の業績や株価を見積もるものではありません。投資の助言でもありません。", en: "This is about the middle company of an industry, not about any one company’s results or share price, and it is not investment advice." }} /></li>
        </ul>
        <p className="mt-3"><T m={{
          ja: `出典：各社の有価証券報告書・半期報告書（EDINET、金融庁）、${[...new Set(indicators.map((i) => i.source.name))].join("、")}。計算は日本企業百科事典。各指標の出典は、指標のページにあります。`,
          en: "Sources: annual and semi-annual securities reports (EDINET, Financial Services Agency of Japan) and the publishers named on each indicator’s page. Calculations by 日本企業百科事典.",
        }} /></p>
      </section>
    </div>
  );
}
