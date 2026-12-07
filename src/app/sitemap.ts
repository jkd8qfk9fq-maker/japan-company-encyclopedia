import type { MetadataRoute } from "next";
import { indicators } from "@/data/indicators";
import { listIndustryPages } from "@/lib/industries";
import { MICRO_LESSON_IDS, SECTOR_TRACK_IDS } from "@/lib/micro-lessons";
import { PREFECTURES } from "@/lib/prefectures";
import { RANKING_IDS } from "@/lib/rankings";
import { articleRepository, companyRepository, featureRepository, industryRepository } from "@/lib/repositories";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-static";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // The served (canonical) form of every page carries a trailing slash: the static host redirects the
  // slash-less form with a 307. Listing the slash-less form here would send crawlers through a redirect
  // for every one of the ~3,000 URLs, and disagree with each page's canonical.
  const [companies, industryPages, industries, features, articles] = await Promise.all([
    companyRepository.list(),
    listIndustryPages(),
    industryRepository.list(),
    featureRepository.list(),
    articleRepository.list(),
  ]);
  const industryUpdated = new Map(industries.map((i) => [i.id, i.updatedAt]));
  const url = siteUrl;
  // App shells (JCE-162): /discover, /quiz, /explore, /network, /compare and /screening are interactive
  // tools whose rendered HTML is navigation around a client app, not indexable content. They stay live
  // and usable, carry `robots: { index: false, follow: true }` in their own metadata, and are not listed
  // here. Their query variants inherit the noindex from the page, and their canonical stays the bare URL.

  return [
    { url: url("/") },
    { url: url("/companies/") },
    { url: url("/learn/") },
    ...MICRO_LESSON_IDS.map((id) => ({ url: url(`/learn/lesson/${id}/`) })),
    ...SECTOR_TRACK_IDS.map((id) => ({ url: url(`/learn/track/${id}/`) })),
    { url: url("/digest/") },
    { url: url("/analysis/") },
    ...indicators.map((i) => ({ url: url(`/indicators/${i.id}/`), lastModified: i.updatedAt })),
    { url: url("/help/") },
    { url: url("/contact/") },
    { url: url("/terms-of-use/") },
    { url: url("/tokushoho/") },
    { url: url("/industries/") },
    { url: url("/rankings/") },
    ...RANKING_IDS.map((id) => ({ url: url(`/rankings/${id}/`) })),
    { url: url("/prefectures/") },
    { url: url("/features/") },
    { url: url("/articles/") },
    ...articles.map((a) => ({ url: url(`/articles/${a.id}/`), lastModified: a.publishedAt })),
    { url: url("/terms/") },
    { url: url("/about/") },
    { url: url("/premium/") },
    { url: url("/privacy/") },
    ...companies.map((c) => ({ url: url(`/companies/${c.id}/`), lastModified: c.updatedAt })),
    ...industryPages.map((i) => ({ url: url(`/industries/${i.id}/`), lastModified: industryUpdated.get(i.id) })),
    ...PREFECTURES.map((p) => ({ url: url(`/prefectures/${p.id}/`) })),
    ...features.map((f) => ({ url: url(`/features/${f.id}/`), lastModified: f.publishedAt })),
  ];
}
