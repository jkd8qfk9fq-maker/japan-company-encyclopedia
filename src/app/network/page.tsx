import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { NetworkStage } from "@/components/network/network-stage";

export const metadata: Metadata = {
  title: "企業ネットワーク",
  description: "仕入先・顧客・親会社と子会社・競合。日本の上場企業のつながりを、回して、近づいて、たどれる立体の地図で見る。",
  alternates: { canonical: "/network" },
  robots: { index: false, follow: true },
};

export default function NetworkPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 pt-5 pb-16 md:px-8 md:pt-5">
      <p className="eyebrow" aria-hidden>Network</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "企業ネットワーク", en: "Company network" }} /></h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "誰から仕入れ、誰に売り、誰と競っているか。1社を真ん中に置いてたどれます。", en: "Who a company buys from, sells to and competes with. Put one company in the center and follow its connections." }} /></p>
      <div className="mt-8">
        <NetworkStage />
      </div>
      <p className="mt-8 text-sm"><Link href="/network/listed-parents" className="inline-flex min-h-11 items-center rounded-full border border-border px-5 font-medium hover:border-foreground"><T m={{ ja: "親会社も上場している会社の一覧", en: "Listed companies with a listed parent" }} /></Link></p>
      <p className="mt-4 text-sm text-muted-foreground">
        <T m={{ ja: "文で読みたいときは ", en: "To read the connections as text, see " }} /><Link href="/explore" className="underline underline-offset-2 hover:text-foreground"><T m={{ ja: "つながりをたどる", en: "Follow connections" }} /></Link><T m={{ ja: "、1社ずつ出会いたいときは ", en: "; to meet companies one at a time, go to " }} />
        <Link href="/discover" className="underline underline-offset-2 hover:text-foreground"><T m={{ ja: "発見", en: "Discover" }} /></Link><T m={{ ja: " へ。", en: "." }} />
      </p>
    </div>
  );
}
