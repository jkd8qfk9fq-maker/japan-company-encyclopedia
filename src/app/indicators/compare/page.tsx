import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { IndicatorCompare, type CompareSeries } from "@/components/indicators/indicator-compare";
import { indicators } from "@/lib/indicators";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { industryYearGrowth } from "@/lib/industry-year-growth";
import { companyRepository } from "@/lib/repositories";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";

export const metadata: Metadata = {
  title: "経済指標を比べる",
  description: "物価・金利・為替・景気などの公的統計を2つ選び、前年同期比や移動平均に直して並べ、時期をずらした相関を観測数と誤差の幅つきで確かめられます。",
  alternates: { canonical: "/indicators/compare" },
};

const en = (ja: string) => UI_DICTIONARY_EN[ja] ?? ja;

/** 指標を比べる (JCE-394): the page is static and holds the snapshots; choosing and computing happen in the browser. */
export default async function IndicatorComparePage() {
  const series: CompareSeries[] = indicators.map((i) => ({
    id: i.id, name: i.name, nameEn: en(i.name), unit: i.unit, unitEn: en(i.unit), source: i.source.name, sourceEn: en(i.source.name),
    frequency: i.frequency, updatedAt: i.updatedAt, points: i.observations,
  }));
  const industries = industryYearGrowth(await companyRepository.list()).map(({ id, years }) => ({ id, name: INDUSTRY_LABELS[id].name, nameEn: INDUSTRY_LABELS[id].nameEn, years }));
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8">
      <p className="text-sm"><Link href="/indicators" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"><T m={{ ja: "← 経済指標の一覧へ", en: "← All economic indicators" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "経済指標を比べる", en: "Compare economic indicators" }} /></h1>
      <p className="mt-3 mb-8 text-sm leading-7 text-muted-foreground"><T m={{ ja: `公的統計${indicators.length}件から2つを選び、前年同期比などに直して並べ、そろって動いてきたかを確かめます。計算はこの端末の中だけで行います。`, en: `Pick two of ${indicators.length} public statistics, view them year on year or as averages, and check whether they have moved together. All calculation happens on this device.` }} /></p>
      <IndicatorCompare series={series} industries={industries} />
    </div>
  );
}
