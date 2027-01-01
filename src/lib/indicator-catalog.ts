import { z } from "zod";
import catalogData from "@/data/indicators/catalog.json";
import firstSeenData from "@/data/indicators/first-seen.json";
import provenanceData from "@/data/indicators/provenance.json";
import { parseContent } from "@/lib/content/schemas";

/**
 * Where each indicator comes from (JCE-462): the publisher's own series id and definition, kept by hand in
 * catalog.json, beside what the fetchers wrote about the file they read (provenance.json) and the day this site first
 * held each reading (first-seen.json). A base year or an adjustment is stated only where the publisher states it.
 */
export const INDICATOR_PROVIDERS = {
  boj: { ja: "日本銀行 時系列統計データ検索サイト", en: "Bank of Japan Time-Series Data Search" },
  "e-stat": { ja: "政府統計の総合窓口（e-Stat）", en: "e-Stat, Portal Site of Official Statistics of Japan" },
  "cabinet-office": { ja: "内閣府 経済社会総合研究所", en: "Economic and Social Research Institute, Cabinet Office" },
  meti: { ja: "経済産業省", en: "Ministry of Economy, Trade and Industry" },
  fred: { ja: "FRED（セントルイス連邦準備銀行）", en: "FRED, Federal Reserve Bank of St. Louis" },
} as const;

const series = z.strictObject({
  provider: z.enum(["boj", "e-stat", "cabinet-office", "meti", "fred"]),
  seriesId: z.string().min(1),
  /** null: the publisher does not say. */
  seasonallyAdjusted: z.boolean().nullable(),
  baseYear: z.number().int().nullable(),
  /** FRED states a copyright class for each series; the other publishers' terms cover everything they publish. */
  /** A warning the publisher itself gives about reading the series over time. */
  note: z.strictObject({ ja: z.string().min(1), en: z.string().min(1) }).optional(),
  rights: z.enum(["public-domain-citation-requested", "copyrighted-citation-required"]).optional(),
});
export type IndicatorCatalogEntry = z.infer<typeof series>;

const fetched = z.strictObject({
  fetchedAt: z.iso.datetime({ offset: true }),
  files: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  publishedOn: z.iso.date().optional(),
});

export const indicatorCatalog = parseContent(z.record(z.string(), series), catalogData, "src/data/indicators/catalog.json");
export const indicatorProvenance = parseContent(z.record(z.string(), fetched), provenanceData, "src/data/indicators/provenance.json");
export const indicatorFirstSeen = parseContent(z.record(z.string(), z.record(z.iso.date(), z.iso.date())), firstSeenData, "src/data/indicators/first-seen.json");
