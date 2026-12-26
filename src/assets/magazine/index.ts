import type { StaticImageData } from "next/image";

/**
 * One magazine photograph as the pages use it: the address the static export serves it at
 * (src/app/magazine-images/[image]/route.ts) and its printed size. The JPEG itself travels
 * as a base64 text module under ./data because the repository push path carries UTF-8 text
 * only (the JCE-167 precedent); the route decodes it back into a file at build time, so the
 * hero and the og:image are ordinary image addresses, never data URIs.
 */
export type MagazineImage = StaticImageData;

function magazineImage(name: string): MagazineImage {
  return { src: `/magazine-images/${name}.jpg`, width: 1600, height: 640 };
}


/**
 * Photographs for the features and articles (operator instruction, 2026-12-09: 画像は毎回
 * 違うものを使って欲しい。以前教えたフリー画像を抽出できる場所を使ってください).
 *
 * Every piece carries its own photograph, fetched for this purpose from Pexels — one of the
 * free-image sources the site already uses (Unsplash / Pixabay / Pexels) — under the Pexels
 * License, which needs no credit line; provenance for every file is in SOURCES.md beside this
 * file. No photograph is shared between two pieces: each feature has a fixed assignment below,
 * and the recurring articles (the weekly earnings digest, the monthly indicators digest) draw
 * from a separate pool by their own id, so a new week or month comes out with a different
 * photograph from the last and never one a feature is using. A picture shows the kind of scene
 * a piece is about — an office for pay, a port for overseas sales — never a particular
 * company, product or brand, and carries no claim.
 *
 * Adding a feature means adding its own photograph here (fetch, SOURCES.md row, one entry);
 * tests/magazine-images.test.ts holds the no-reuse rule. Adding pool photographs is the same
 * three steps in ARTICLE_IMAGE_POOL.
 */
export const FEATURE_IMAGES: Record<string, MagazineImage> = {
  "working-conditions": magazineImage("feature-working-conditions"),
  "human-capital-disclosure": magazineImage("feature-human-capital-disclosure"),
  "average-salary-by-industry": magazineImage("feature-average-salary-by-industry"),
  "salary-and-tenure-by-industry": magazineImage("feature-salary-and-tenure-by-industry"),
  "average-tenure-by-industry": magazineImage("feature-average-tenure-by-industry"),
  "employees-by-industry": magazineImage("feature-employees-by-industry"),
  "employee-scale-distribution": magazineImage("feature-employee-scale-distribution"),
  "five-year-employee-growth": magazineImage("feature-five-year-employee-growth"),
  "five-year-revenue-growth": magazineImage("feature-five-year-revenue-growth"),
  "revenue-scale-distribution": magazineImage("feature-revenue-scale-distribution"),
  "industry-company-counts": magazineImage("feature-industry-company-counts"),
  "headquarters-concentration": magazineImage("feature-headquarters-concentration"),
  "founding-decades": magazineImage("feature-founding-decades"),
  "overseas-sales-geography": magazineImage("feature-overseas-sales-geography"),
  "segment-concentration": magazineImage("feature-segment-concentration"),
  "revenue-per-employee-by-industry": magazineImage("feature-revenue-per-employee-by-industry"),
  "capital-investment-and-depreciation": magazineImage("feature-capital-investment-and-depreciation"),
  "research-and-development-intensity": magazineImage("feature-research-and-development-intensity"),
  "equity-ratio-by-industry": magazineImage("feature-equity-ratio-by-industry"),
  "net-margin-and-loss-making": magazineImage("feature-net-margin-and-loss-making"),
  "how-many-companies-pay-dividends": magazineImage("feature-how-many-companies-pay-dividends"),
};

/** The features list's header band: its own photograph, not any feature's or pool entry's. */
export const FEATURES_HERO_IMAGE = magazineImage("features-hero");

/**
 * The recurring articles' pool. Kept apart from FEATURE_IMAGES so an article never wears a
 * feature's photograph, and picked by article id so consecutive weeks and months differ.
 */
export const ARTICLE_IMAGE_POOL: MagazineImage[] = [
  magazineImage("article-pool-01"),
  magazineImage("article-pool-02"),
  magazineImage("article-pool-03"),
  magazineImage("article-pool-04"),
  magazineImage("article-pool-05"),
  magazineImage("article-pool-06"),
  magazineImage("article-pool-07"),
  magazineImage("article-pool-08"),
  magazineImage("article-pool-09"),
  magazineImage("article-pool-10"),
  magazineImage("article-pool-11"),
  magazineImage("article-pool-12"),
];

/** FNV-1a over the seed, so the pick is stable across builds and spreads across the pool. */
function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * The photograph for one article: the same id always draws the same pool entry, and a dated
 * series never repeats back to back — a weekly id (…-2026-11-23) steps one pool entry per
 * week and a monthly id (…-2026-11) one per month, so consecutive issues always differ. An
 * undated id falls back to the hash.
 */
export function articleImageFor(articleId: string): MagazineImage {
  const weekly = articleId.match(/(\d{4})-(\d{2})-(\d{2})$/);
  if (weekly) {
    const days = Math.floor(Date.UTC(Number(weekly[1]), Number(weekly[2]) - 1, Number(weekly[3])) / 86_400_000);
    return ARTICLE_IMAGE_POOL[Math.floor(days / 7) % ARTICLE_IMAGE_POOL.length];
  }
  const monthly = articleId.match(/(\d{4})-(\d{2})$/);
  if (monthly) {
    const months = Number(monthly[1]) * 12 + Number(monthly[2]);
    return ARTICLE_IMAGE_POOL[months % ARTICLE_IMAGE_POOL.length];
  }
  return ARTICLE_IMAGE_POOL[hashSeed(articleId) % ARTICLE_IMAGE_POOL.length];
}
