import type { Metadata } from "next";
import Link from "next/link";
import { articleImageFor } from "@/assets/magazine";
import { ArticleCard, type ArticleCardModel } from "@/components/article/article-card";
import { featureCardModel } from "@/components/article/article-view";
import { articleRepository, featureRepository } from "@/lib/repositories";
import type { Article } from "@/types/article";

export const metadata: Metadata = {
  title: "記事",
  description: "週の決算情報と、数字から読む傾向の記事。特集とあわせて、企業と業界を一つの問いから読み解きます。数字はすべて、各社の開示と有価証券報告書の印字値に基づきます。",
  alternates: { canonical: "/articles" },
};

const articleCardModel = (article: Article): ArticleCardModel => ({
  href: `/articles/${article.id}`,
  image: articleImageFor(article.id),
  imageAlt: "",
  tags: article.tags,
  kindLabel: article.kindLabel,
  publishedAt: article.publishedAt,
  title: article.title,
  sub: article.lead,
});

/**
 * The articles hub (JCE-180): the features and the generated articles in one list, laid out in the
 * design language of the approved mockup (after niko and ... FEATURE) — an English-led page head, a
 * quiet category row, the newest piece as a lead card with the `new` badge, then LATEST and FEATURES
 * grids whose cards run photograph → tags → kind and date → title → summary. The existing /features
 * keeps its own design (JCE-113); this hub is the layer that binds the two together.
 */
export default async function ArticlesPage() {
  const [articles, features] = await Promise.all([articleRepository.list(), featureRepository.list()]);
  const items: (ArticleCardModel & { publishedAt: string })[] = [
    ...articles.map(articleCardModel),
    ...features.map(featureCardModel),
  ].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const [lead, ...rest] = items;
  // LATEST is the generated articles only, newest first (JCE-204). JCE-181 filled the remaining
  // slots with the newest features so the indicators digest could not be crowded out — but that
  // put the same feature cards in both LATEST and FEATURES on one page (the five 2026-11-29
  // features appeared twice). Articles no longer compete with features for slots, so the digest
  // cannot be dropped either; features live in the FEATURES section alone. While there are only
  // two articles LATEST stays short — the split of roles is worth more than a full grid.
  const articleHrefs = new Set(articles.map((a) => `/articles/${a.id}`));
  const latest = rest.filter((c) => articleHrefs.has(c.href));
  const weekly = articles.find((a) => a.kind === "weekly-earnings");

  return (
    <div className="bg-white text-[#3d3d3d]">
      <div className="mx-auto max-w-[1120px] px-6 pb-[110px]">
        <div className="pt-[72px] max-md:pt-11">
          <p className="text-[30px] leading-[1.2] font-semibold tracking-[0.22em] text-[#1c1c1c] md:text-[44px]">ARTICLES</p>
          <h1 className="mt-2.5 text-sm tracking-[0.3em] text-[#1c1c1c]">記事</h1>
          <p className="mt-[22px] max-w-[620px] text-sm leading-[1.8]">
            週の決算情報と、数字から読む傾向の記事。特集とあわせて、企業と業界を一つの問いから読み解きます。数字はすべて、各社の開示と有価証券報告書の印字値に基づきます。
          </p>
        </div>

        <nav aria-label="記事の種類" className="flex flex-wrap gap-x-[26px] gap-y-2.5 border-b border-[#e6e6e6] pt-[26px] pb-1.5 text-[11px] tracking-[0.22em] text-[#8f8f8f]">
          <span className="font-bold text-[#1c1c1c]">ALL</span>
          {weekly && (
            <Link href={`/articles/${weekly.id}`} className="hover:text-[#1c1c1c]">
              WEEKLY EARNINGS
            </Link>
          )}
          <Link href="#features" className="hover:text-[#1c1c1c]">
            FEATURE
          </Link>
          <Link href="/indicators" className="hover:text-[#1c1c1c]">
            INDICATORS
          </Link>
          <Link href="/digest" className="hover:text-[#1c1c1c]">
            DIGEST
          </Link>
        </nav>

        {lead && (
          <div className="mt-12">
            <ArticleCard card={{ ...lead, isNew: true }} lead />
          </div>
        )}

        {latest.length > 0 && (
          <>
            <div className="mt-24 mb-1 flex items-baseline gap-[18px] max-md:mt-[72px]">
              <span className="text-[19px] font-semibold tracking-[0.22em] text-[#1c1c1c] md:text-2xl">LATEST</span>
              <span className="text-[12.5px] tracking-[0.24em] text-[#8f8f8f]">新着の記事</span>
            </div>
            <div className="mt-16 grid grid-cols-1 gap-x-11 gap-y-16 md:grid-cols-2 max-md:mt-[52px] max-md:gap-y-[52px]">
              {latest.map((card) => (
                <ArticleCard key={card.href} card={card} />
              ))}
            </div>
          </>
        )}

        <div id="features" className="mt-24 mb-1 flex scroll-mt-24 items-baseline gap-[18px] max-md:mt-[72px]">
          <span className="text-[19px] font-semibold tracking-[0.22em] text-[#1c1c1c] md:text-2xl">FEATURES</span>
          <span className="text-[12.5px] tracking-[0.24em] text-[#8f8f8f]">特集</span>
        </div>
        <div className="mt-16 grid grid-cols-1 gap-x-11 gap-y-16 md:grid-cols-2 max-md:mt-[52px] max-md:gap-y-[52px]">
          {features.map((f) => (
            <ArticleCard key={f.id} card={featureCardModel(f)} />
          ))}
        </div>

        <div className="mt-[88px] text-center">
          <Link href="/features" className="inline-block border border-[#1c1c1c] px-[52px] py-[15px] text-xs tracking-[0.26em] text-[#1c1c1c] hover:bg-[#1c1c1c] hover:text-white">
            MORE
          </Link>
        </div>

        <p className="mt-[72px] border-t border-[#e6e6e6] pt-[30px] text-[11.5px] leading-[2] tracking-[0.06em] text-[#8f8f8f]">
          数字はすべて掲載企業の有価証券報告書・決算短信等の開示に基づきます。計算値には「計算値」と明記しています。予測・推奨は行いません。
        </p>
      </div>
    </div>
  );
}
