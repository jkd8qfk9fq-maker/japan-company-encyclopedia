import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { INDUSTRY_IDS, type IndustryId } from "@/types/company";
import type { Industry } from "@/types/industry";

export type CategoryEntry = {
  industryId: IndustryId;
  industryName: string;
  industryNameEn: string;
  categoryId: string;
  categoryName: string;
  /** Companies placed in the category that are actually published (the ones the category card lists). */
  companyCount: number;
};

/**
 * JCE-239 (roadmap 42): every researched process/category across industries, in taxonomy order,
 * so a reader who knows the work ("部品をつくる", "前工程") but not a company or industry name
 * has an entrance. Counts only published placements, matching what the category card shows.
 */
export function buildCategoryIndex(industries: Industry[], publishedIds: ReadonlySet<string>): CategoryEntry[] {
  const byId = new Map(industries.map((i) => [i.id, i]));
  return INDUSTRY_IDS.flatMap((id) => {
    const industry = byId.get(id);
    if (!industry) return [];
    return industry.categories.map((category) => ({
      industryId: id,
      industryName: INDUSTRY_LABELS[id].name,
      industryNameEn: INDUSTRY_LABELS[id].nameEn,
      categoryId: category.id,
      categoryName: category.name,
      companyCount: category.companyIds.filter((companyId) => publishedIds.has(companyId)).length,
    }));
  });
}

/**
 * JCE-240 (roadmap 43): peers placed in the same category as the company first, the rest after,
 * each group keeping its existing order. Placement is the only reason — not a ranking.
 */
export function orderPeersByPlacement<T extends { id: string }>(peers: T[], sameCategoryIds: ReadonlySet<string>): T[] {
  return [...peers.filter((p) => sameCategoryIds.has(p.id)), ...peers.filter((p) => !sameCategoryIds.has(p.id))];
}
