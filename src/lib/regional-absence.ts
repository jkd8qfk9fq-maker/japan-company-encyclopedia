import type { RegionalRevenueAbsence } from "@/types/company";

/** What a page says where the filing prints no regional revenue (JCE-351). `short` stands in a figure's place. */
export const REGIONAL_ABSENCE: Record<RegionalRevenueAbsence["reason"], { short: string; shortEn: string; ja: string; en: string }> = {
  "mostly-home": {
    short: "国内が大部分のため記載省略",
    shortEn: "Omitted: mostly Japan",
    ja: "国内の売上が大部分を占めるため、有価証券報告書は地域別の売上の記載を省略しています。",
    en: "The filing omits revenue by region because sales in Japan make up most of the total.",
  },
  "home-only": {
    short: "国外の売上なし",
    shortEn: "No sales outside Japan",
    ja: "有価証券報告書は、国外の顧客への売上はないとしています。",
    en: "The filing states that there are no sales to customers outside Japan.",
  },
  "other-note": {
    short: "別の注記に記載（未登録）",
    shortEn: "In another note (not registered)",
    ja: "有価証券報告書は地域別の売上を別の注記に記載しており、このサイトではまだ登録していません。",
    en: "The filing gives revenue by region in another note, which this site has not registered yet.",
  },
};
