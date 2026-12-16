import { OG_IMAGES } from "@/lib/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { articleImageFor } from "@/assets/magazine";
import { ArticleView, featureCardModel } from "@/components/article/article-view";
import type { ArticleCardModel } from "@/components/article/article-card";
import { articleJsonLd } from "@/lib/editorial";
import { articleRepository, featureRepository } from "@/lib/repositories";
import type { Article } from "@/types/article";

export const dynamicParams = false;

export async function generateStaticParams() {
  const articles = await articleRepository.list();
  return articles.length > 0 ? articles.map((a) => ({ "article-id": a.id })) : [{ "article-id": "none" }];
}

export async function generateMetadata({ params }: PageProps<"/articles/[article-id]">): Promise<Metadata> {
  const article = await articleRepository.get((await params)["article-id"]);
  if (!article) return {};
  // The share picture is the article's own hero photograph where it has one (the features do
  // the same); the site's generic card stays the fallback.
  const hero = articleImageFor(article.id);
  const images = hero ? [{ url: hero.src, width: hero.width, height: hero.height, alt: article.title }] : OG_IMAGES;
  return {
    title: article.title,
    description: article.lead,
    alternates: { canonical: `/articles/${article.id}` },
    openGraph: {
      images,
      title: article.title,
      description: article.lead,
      type: "article",
      url: `/articles/${article.id}`,
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      authors: ["杉本玲於"],
    },
    twitter: { card: "summary_large_image", title: article.title, description: article.lead, images },
  };
}

async function readNextCards(article: Article): Promise<ArticleCardModel[]> {
  const cards: ArticleCardModel[] = [];
  for (const ref of article.readNext) {
    if (ref.type === "feature") {
      const feature = await featureRepository.get(ref.id);
      if (feature) cards.push(featureCardModel(feature));
    } else if (ref.type === "article") {
      const other = await articleRepository.get(ref.id);
      if (other) {
        cards.push({
          href: `/articles/${other.id}`,
          image: articleImageFor(other.id),
          imageAlt: "",
          tags: other.tags,
          kindLabel: other.kindLabel,
          publishedAt: other.publishedAt,
          title: other.title,
          sub: other.lead,
        });
      }
    } else {
      cards.push({ href: ref.href, imageAlt: "", tags: ref.tags, kindLabel: ref.kindLabel, publishedAt: article.publishedAt, title: ref.title });
    }
  }
  return cards;
}

export default async function ArticlePage({ params }: PageProps<"/articles/[article-id]">) {
  const article = await articleRepository.get((await params)["article-id"]);
  if (!article) notFound();
  const all = await articleRepository.list();
  const isNew = all[0]?.id === article.id;
  const jsonLd = articleJsonLd({
    title: article.title,
    description: article.lead,
    path: `/articles/${article.id}/`,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ArticleView article={article} isNew={isNew} readNextCards={await readNextCards(article)} />
    </>
  );
}
