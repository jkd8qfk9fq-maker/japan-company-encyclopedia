import type { Metadata } from "next";
import Link from "next/link";
import { preload } from "react-dom";
import { T } from "@/components/i18n/t";
import { CompanyBesideIndicator } from "@/components/indicators/company-beside-indicator";
import { seriesFor } from "@/lib/indicator-series";
import { indicators, indicatorsForIndustry } from "@/lib/indicators";
import { INDUSTRY_IDS } from "@/types/company";

export const metadata: Metadata = {
  title: "会社の業績と経済指標を並べる",
  description: "為替・物価・賃金・景気などの公的統計と、会社の売上高や利益率の年ごとの変化を並べ、期間・観測数・誤差の幅つきで相関を確かめられます。",
  alternates: { canonical: "/indicators/company" },
};

/** 会社の業績と経済指標 (JCE-442): static; the company's years arrive by shard and the arithmetic runs in the browser. */
export default function CompanyIndicatorPage() {
  preload("/compare-index.json", { as: "fetch", crossOrigin: "anonymous" });
  const linked = Object.fromEntries(INDUSTRY_IDS.map((id) => [id, indicatorsForIndustry(id).map((x) => x.indicator.id)]));
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8">
      <p className="text-sm"><Link href="/indicators" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"><T m={{ ja: "← 経済指標の一覧へ", en: "← All economic indicators" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "会社の業績と経済指標を並べる", en: "A company’s results beside an indicator" }} /></h1>
      <p className="mt-3 mb-8 text-sm leading-7 text-muted-foreground"><T m={{ ja: "有価証券報告書の年ごとの売上高や利益率の変化を、同じ12か月の経済指標の変化と並べます。計算はこの端末の中で行い、選んだ会社や指標はどこにも送りません。", en: "The yearly change in a company’s revenue or margin, from its annual securities reports, beside the change in an economic indicator over the same twelve months. It is computed on this device, and what you choose is not sent anywhere." }} /></p>
      <CompanyBesideIndicator series={indicators.map(seriesFor)} linked={linked} />
    </div>
  );
}
