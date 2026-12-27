import type { Metadata } from "next";
import Link from "next/link";
import { preload } from "react-dom";
import { T } from "@/components/i18n/t";
import { IndustryCompare } from "@/components/industry/industry-compare";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { INDUSTRY_IDS } from "@/types/company";

export const metadata: Metadata = {
  title: "業界の中で会社を比べる",
  description: "業界ごとに、利益率やROICなどの中央値と四分位、売上高の順位と構成比の変化、業界全体の伸びへの寄与、減収からの回復年数を、対象の会社数つきで比べられます。",
  alternates: { canonical: "/industries/compare" },
};

/** 業界の中で会社を比べる (JCE-443): static; the figures arrive as JSON and the comparing runs in the browser. */
export default function IndustryComparePage() {
  preload("/screening.json", { as: "fetch", crossOrigin: "anonymous" });
  return (
    <div className="mx-auto max-w-4xl px-5 pt-5 pb-16 md:px-8">
      <p className="text-sm"><Link href="/industries" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"><T m={{ ja: "← 業界の一覧へ", en: "← All industries" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "業界の中で会社を比べる", en: "Compare companies within an industry" }} /></h1>
      <p className="mt-3 mb-8 max-w-2xl text-sm leading-7 text-muted-foreground"><T m={{ ja: "業界の会社がどの範囲に散らばっているか、売上高の順位と構成比がどう動いたか、減収からどれくらいで戻ったかを、有価証券報告書の数値から計算します。会社の優劣を示すものではありません。", en: "How an industry’s companies are spread, how ranks and shares by revenue have moved, and how long falls took to recover, computed from annual securities reports. It does not say which company is better." }} /></p>
      <IndustryCompare industries={INDUSTRY_IDS.map((id) => ({ id, name: INDUSTRY_LABELS[id].name, nameEn: INDUSTRY_LABELS[id].nameEn }))} />
    </div>
  );
}
