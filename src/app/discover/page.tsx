import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { DiscoverFeed } from "@/components/discover/discover-feed";

export const metadata: Metadata = {
  title: "DISCOVER｜今日、出会う日本の会社",
  description: "スワイプするたびに、知らなかった日本の上場企業に出会うフィード。有価証券報告書が書く強みや、取引先・競合へのつながりをたどれます。",
  alternates: { canonical: "/discover" },
  robots: { index: false, follow: true },
};

/**
 * The discovery feed (JCE-046). One card is one screen, between the header and (on phones) the bottom navigation,
 * and the page itself scrolls and snaps from card to card (2026-11-23; before, the cards scrolled inside a frame
 * of their own under an introduction that scrolled with the page). The short introduction is server-rendered
 * above the first card (JCE-074), so the page still explains itself in its own HTML.
 */
export default function DiscoverPage() {
  return (
    <div>
      {/* The introduction is one compact block above the first card, in the page's own scroll (2026-11-23): the
          feed below no longer has a scroll of its own. */}
      <section className="mx-auto max-w-md px-5 pt-4 pb-3">
        <h1 className="font-serif text-[1.375rem] leading-snug font-semibold"><T m={{ ja: "今日、出会う日本の会社", en: "Meet a Japanese company today" }} /></h1>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          <T m={{ ja: "上にスワイプで1社ずつ。カードは有価証券報告書に基づく記載から作っています。名前や業界から探すなら", en: "Swipe up for the next company. The cards are made from entries based on annual securities reports. To search by name or industry, see the " }} />
          <Link href="/companies" className="underline underline-offset-2 hover:text-foreground"><T m={{ ja: "企業一覧", en: "company list" }} /></Link><T m={{ ja: "へ。", en: "." }} />
        </p>
      </section>
      <div className="bg-neutral-950">
        <div className="mx-auto max-w-md">
          <DiscoverFeed />
        </div>
      </div>
    </div>
  );
}
