import type { StaticImageData } from "next/image";
import type { IndustryId } from "@/types/company";
import { INDUSTRY_IMAGES, STAGE_IMAGES } from "./index";

/**
 * Per-industry photograph pools (operator instruction 2026-12-08: 画像の
 * バラエティを大量に増やす). Each pool is the industry's own photograph plus
 * every structure-category photograph registered for that industry in
 * stages/index.ts — 20 industries, 119 photographs in total across the pools,
 * all Unsplash/Pexels with sources in SOURCES.md beside this file. The same
 * rules as the rest of src/assets/industries: the kind of work an industry
 * does, never a particular company's site, product, or brand.
 *
 * A company page picks from its primary industry's pool deterministically by
 * company id, so neighbouring companies in one industry do not all carry the
 * same header photograph, and the choice is stable across builds. Adding a
 * photograph to a pool is adding the file, its SOURCES.md row, and (for a
 * category photograph) its stages/index.ts entry; the pool follows.
 */
const stageImagesOf = (industryId: IndustryId): StaticImageData[] =>
  Object.entries(STAGE_IMAGES)
    .filter(([key]) => key.startsWith(`${industryId}/`))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, image]) => image)
    .filter((image): image is StaticImageData => Boolean(image));

export const INDUSTRY_IMAGE_POOLS: Record<IndustryId, StaticImageData[]> =
  Object.fromEntries(
    (Object.keys(INDUSTRY_IMAGES) as IndustryId[]).map((industryId) => [
      industryId,
      [INDUSTRY_IMAGES[industryId], ...stageImagesOf(industryId)],
    ]),
  ) as Record<IndustryId, StaticImageData[]>;

/** FNV-1a over the seed, so the pick is stable and spreads across the pool. */
function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Pick from the pool by seed. When the company's placed structure categories
 * are known, the candidates narrow to those categories' photographs plus the
 * industry photograph, so the header shows the kind of work this company
 * actually sits in — variety across companies, never a neighbouring
 * category's work standing in for it.
 */
export function pickIndustryImage(
  industryId: IndustryId,
  seed: string,
  placedCategoryKeys: readonly string[] = [],
): StaticImageData {
  const placed = placedCategoryKeys
    .map((key) => STAGE_IMAGES[key])
    .filter((image): image is StaticImageData => Boolean(image));
  const candidates =
    placed.length > 0
      ? [INDUSTRY_IMAGES[industryId], ...placed]
      : INDUSTRY_IMAGE_POOLS[industryId];
  return candidates[hashSeed(seed) % candidates.length];
}
