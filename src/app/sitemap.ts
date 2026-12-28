import type { MetadataRoute } from "next";
import { indicators } from "@/data/indicators";
import { listIndustryPages } from "@/lib/industries";
import { MICRO_LESSON_IDS, SECTOR_TRACK_IDS } from "@/lib/micro-lessons";
import { PREFECTURES, isPrefectureIndexable } from "@/lib/prefectures";
import { companiesByPrefecture } from "@/lib/regions";
import { RANKING_IDS } from "@/lib/rankings";
import { isFiguresOnlyReleased } from "@/lib/release";
import { articleRepository, companyRepository, featureRepository, industryRepository } from "@/lib/repositories";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-static";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // The served (canonical) form of every page carries a trailing slash: the static host redirects the
  // slash-less form with a 307. Listing the slash-less form here would send crawlers through a redirect
  // for every one of the ~3,000 URLs, and disagree with each page's canonical.
  const [companies, industryPages, industries, features, articles, regions] = await Promise.all([
    companyRepository.list(),
    listIndustryPages(),
    industryRepository.list(),
    featureRepository.list(),
    articleRepository.list(),
    companiesByPrefecture(),
  ]);
  const industryUpdated = new Map(industries.map((i) => [i.id, i.updatedAt]));
  const url = siteUrl;
  // App shells (JCE-162): /discover, /quiz, /explore, /network, /compare and /screening are interactive
  // tools whose rendered HTML is navigation around a client app, not indexable content. They stay live
  // and usable, carry `robots: { index: false, follow: true }` in their own metadata, and are not listed
  // here. Their query variants inherit the noindex from the page, and their canonical stays the bare URL.
  // JCE-297 (AdSense low-value-content, third rejection): the sitemap lists substantive content only.
  // The feature×industry ranking tables (259 templated pages, some three rows), prefecture pages listing
  // ten or fewer companies, and /digest/ (empty in a week without filings) carry noindex on the page
  // itself and are not listed here; they stay live and linked. Utility pages (/contact/, /help/,
  // /terms-of-use/, /tokushoho/) are footer-linked and likewise unlisted; /terms/ is the glossary, a
  // content page, and stays. /about/ and /privacy/ stay listed as the operator and policy pages.

  return [
    { url: url("/") },
    { url: url("/companies/") },
    { url: url("/learn/") },
    ...MICRO_LESSON_IDS.map((id) => ({ url: url(`/learn/lesson/${id}/`) })),
    ...SECTOR_TRACK_IDS.map((id) => ({ url: url(`/learn/track/${id}/`) })),
    { url: url("/analysis/") },
    { url: url("/industries/compare/") },
    { url: url("/indicators/") },
    { url: url("/indicators/compare/") },
    { url: url("/indicators/company/") },
    { url: url("/indicators/outlook/") },
    { url: url("/indicators/industries/") },
    { url: url("/network/listed-parents/") },
    ...indicators.map((i) => ({ url: url(`/indicators/${i.id}/`), lastModified: i.updatedAt })),
    { url: url("/industries/") },
    { url: url("/rankings/") },
    { url: url("/disclosures/") },
    { url: url("/school/") },
    { url: url("/recruiting/") },
    ...RANKING_IDS.map((id) => ({ url: url(`/rankings/${id}/`) })),
    { url: url("/prefectures/") },
    { url: url("/features/") },
    { url: url("/articles/") },
    ...articles.map((a) => ({ url: url(`/articles/${a.id}/`), lastModified: a.updatedAt })),
    { url: url("/terms/") },
    { url: url("/about/") },
    { url: url("/data-quality/") },
    { url: url("/data-quality/metrics/") },
    { url: url("/premium/") },
    { url: url("/register/benefits/") },
    { url: url("/privacy/") },
    // JCE-232: figures-only pages (JCE-211) carry no written sections, so they stay live and linked but
    // out of the sitemap and the search index, like the app shells above.
    ...companies
      .filter((c) => !isFiguresOnlyReleased(c))
      .map((c) => ({ url: url(`/companies/${c.id}/`), lastModified: c.updatedAt })),
    ...industryPages.map((i) => ({ url: url(`/industries/${i.id}/`), lastModified: industryUpdated.get(i.id) })),
    ...PREFECTURES.filter((p) => isPrefectureIndexable(regions.counts[p.id] ?? 0)).map((p) => ({ url: url(`/prefectures/${p.id}/`) })),
    ...features.map((f) => ({ url: url(`/features/${f.id}/`), lastModified: f.updatedAt })),
  ];
}
