import type { IndustryId } from "@/types/company";

/**
 * An economic-indicator snapshot (JCE-078, spec §4): one public statistic, held as repo content so
 * the static site never fetches at runtime. Values are the publisher's own, without transformation:
 * the US series, the USD/JPY reference rate and the Cabinet Office's GDP come from FRED (the public
 * aggregator the spec allows) — a monthly-average conversion, where one is used, is FRED's own
 * published conversion and is named in the unit — and the remaining Japanese series come from the
 * publisher's own distribution (Statistics Bureau, Bank of Japan, METI, and the MHLW / MOF files on
 * e-Stat; JCE-107). Nothing here is a forecast (the estimates of JCE-449 are computed on their own page, never stored), and no observation is ever filled in by hand.
 */
export type Indicator = {
  id: string;
  name: string;
  source: { name: string; url: string };
  unit: string;
  frequency: "monthly" | "quarterly";
  observations: { date: string; value: number }[];
  updatedAt: string;
};

/**
 * What a link rests on (JCE-468). `filing-risk`: companies of the industry write the topic in 事業等のリスク — the count is
 * src/data/filing-topics.json's. `public-statistic`: the statistic itself covers this industry; `covers` names its own
 * category. `editorial`: neither, the site's choice, and the page says so.
 */
export type IndicatorBasis = { kind: "filing-risk"; topic: string } | { kind: "public-statistic"; covers: string } | { kind: "editorial" };

/** One industry → indicator link of the mapping table, with its structural (never causal) note. */
export type IndustryIndicatorLink = {
  industryId: IndustryId;
  indicatorId: string;
  note: string;
  /** The note in English, for one written in the admin app; the older notes' English is in the UI dictionary. */
  noteEn?: string;
  basis: IndicatorBasis;
};

export type IndustryIndicators = {
  links: IndustryIndicatorLink[];
};
