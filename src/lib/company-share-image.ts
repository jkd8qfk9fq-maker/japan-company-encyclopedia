import { latestRecord } from "./home";
import { toPlainText } from "./rich-text";
import { BASE_PATH, SITE_NAME } from "./site";
import type { Company } from "@/types/company";

/**
 * The companies whose page has a share image of its own (JCE-476). Five to begin with: the operator compares their
 * posts with posts that carry the site's common image before deciding on every company.
 */
export const SHARE_IMAGE_COMPANIES: readonly string[] = [
  "nisshinbo-holdings",
  "advantest",
  "kabuki-za",
  "pan-pacific-international-holdings",
  "nippon-rad",
];

export const SHARE_IMAGE_TAGLINE = "何をしている会社かがわかる";
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

/** Everything the image says, all of it from the entry; null when the entry has no written summary to show. */
export function companyShareText(company: Company) {
  const record = latestRecord(company);
  if (!company.description || !record) return null;
  const amounts = new Map(company.segmentRevenue?.items.map((i) => [i.businessId, i.amount]));
  const businesses = company.businesses
    .toSorted((a, b) => (amounts.get(b.id) ?? -1) - (amounts.get(a.id) ?? -1))
    .slice(0, 3)
    .map((b) => b.shortName ?? b.name);
  return {
    name: company.name,
    summary: toPlainText(company.description),
    businesses,
    source: `出典：有価証券報告書（${record.fiscalYear}）ほか`,
  };
}

export const companyShareImages = (company: Company) =>
  SHARE_IMAGE_COMPANIES.includes(company.id)
    ? [{ url: `${BASE_PATH}/share-images/${company.id}.png`, ...SHARE_IMAGE_SIZE, alt: `${company.name}とは？｜${SITE_NAME}` }]
    : null;
