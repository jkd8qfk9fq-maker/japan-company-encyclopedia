import { OG_IMAGES } from "@/lib/site";
import { FEATURE_IMAGES } from "@/assets/magazine";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeatureArticle } from "@/components/feature/feature-article";
import { articleJsonLd } from "@/lib/editorial";
import { featureRepository } from "@/lib/repositories";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";

export const dynamicParams = false;

export async function generateStaticParams() {
  const features = await featureRepository.list();
  // An empty list would make the build treat the segment as unused; a
  // placeholder param that 404s keeps the route valid with zero features.
  return features.length > 0 ? features.map((f) => ({ "feature-id": f.id })) : [{ "feature-id": "none" }];
}

export async function generateMetadata({ params }: PageProps<"/features/[feature-id]">): Promise<Metadata> {
  const feature = await featureRepository.get((await params)["feature-id"]);
  if (!feature) return {};
  // JCE-255 (roadmap 81): bilingual metadata from the same dictionary the
  // body reads through, so English search can find the English page.
  const titleEn = UI_DICTIONARY_EN[feature.title];
  const subtitleEn = feature.subtitle ? UI_DICTIONARY_EN[feature.subtitle] : undefined;
  const title = titleEn ? `${feature.title} ${titleEn}` : feature.title;
  const description = subtitleEn ? `${feature.subtitle} ${subtitleEn}` : feature.subtitle;
  // The share picture is the feature's own hero photograph where it has one, so a shared link
  // shows the piece rather than the site's generic card; the generic card stays the fallback.
  const hero = FEATURE_IMAGES[feature.id];
  const images = hero ? [{ url: hero.src, width: hero.width, height: hero.height, alt: feature.title }] : OG_IMAGES;
  return {
    title,
    description,
    alternates: { canonical: `/features/${feature.id}` },
    openGraph: {
      images,
      title,
      description,
      type: "article",
      url: `/features/${feature.id}`,
      publishedTime: feature.publishedAt,
      modifiedTime: feature.updatedAt,
      authors: ["杉本玲於"],
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function FeaturePage({ params }: PageProps<"/features/[feature-id]">) {
  const feature = await featureRepository.get((await params)["feature-id"]);
  if (!feature) notFound();
  // 次に読む: the rest of the list in its own order, starting after this one so each article points onward.
  const all = await featureRepository.list();
  const at = all.findIndex((f) => f.id === feature.id);
  const others = [...all.slice(at + 1), ...all.slice(0, Math.max(0, at))];
  const jsonLd = articleJsonLd({
    title: feature.title,
    description: feature.subtitle,
    path: `/features/${feature.id}/`,
    publishedAt: feature.publishedAt,
    updatedAt: feature.updatedAt,
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <FeatureArticle feature={feature} others={others} />
    </>
  );
}
