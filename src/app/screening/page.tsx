import type { Metadata } from "next";
import { T } from "@/components/i18n/t";
import { ScreeningTool } from "@/components/screening/screening-tool";

export const metadata: Metadata = {
  title: "財務で探す",
  description: "業界・本社の都道府県・売上高の規模・5期の伸び・純利益率・営業利益率・自己資本比率・従業員数などで、掲載企業を絞り込めます。",
  alternates: { canonical: "/screening" },
  robots: { index: false, follow: true },
};

/** Financial screening (JCE-060): the page is static; the conditions run in the browser on /screening.json. */
export default function ScreeningPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">SCREENING</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "財務で探す", en: "Search by financials" }} /></h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "有価証券報告書の数値と計算値で、掲載企業を絞り込めます。条件はこの端末の中だけで使われます。", en: "Narrow down the listed companies by figures from their annual securities reports and values computed from them. Your conditions are used only on this device." }} /></p>
      <div className="mt-8">
        <ScreeningTool />
      </div>
    </div>
  );
}
