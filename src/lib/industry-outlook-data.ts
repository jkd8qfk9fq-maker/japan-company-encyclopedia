import { filingTopics } from "@/lib/filing-topics";
import { indicators } from "@/lib/indicators";
import { industryHalves, industryYears, type IndustryMeasure } from "@/lib/industry-year-growth";
import { forMonths, helpedOverall, outlook, regressors, yearChange, type Regressor, type YearValue } from "@/lib/industry-outlook";
import { isDifference, shiftMonths } from "@/lib/series-math";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";
import type { Company, IndustryId } from "@/types/company";

export type OutlookIndicator = Regressor & { name: string; nameEn: string; unit: string; unitEn: string; difference: boolean; /** The change over the very twelve months of each year. */ same: (number | null)[] };
export type OutlookIndustry = { id: IndustryId; years: YearValue[]; half: { value: number; companies: number } | null };
export type OutlookData = {
  target: string;
  months: string[];
  indicators: OutlookIndicator[];
  measures: Record<IndustryMeasure, { trusted: boolean; industries: OutlookIndustry[] }>;
  topics: { id: string; term: string; indicators: string[]; shares: Partial<Record<IndustryId, [mentions: number, companies: number]>> }[];
};

const round = (v: number) => Math.round(v * 1000) / 1000;

/** SERVER ONLY (build time): the page redraws itself from whatever filings and indicators the build holds. */
export function outlookData(companies: Company[]): OutlookData {
  const measures = (["revenue", "margin"] as const).map((measure) => ({ measure, industries: industryYears(companies, measure) }));
  const months = [...new Set(measures.flatMap((m) => m.industries.flatMap((i) => i.years.map((y) => y.month))))].sort();
  const target = shiftMonths(`${months.at(-1)!}-01`, 12).slice(0, 7);
  const readings = indicators.map((i) => ({ id: i.id, series: { frequency: i.frequency, unit: i.unit, points: i.observations } }));
  const byId = new Map(indicators.map((i, at) => [i.id, { i, series: readings[at]!.series }]));
  const x = regressors(readings, months, target);
  const en = (ja: string) => UI_DICTIONARY_EN[ja] ?? ja;
  return {
    target,
    months,
    indicators: x.map((r) => {
      const { i, series } = byId.get(r.id)!;
      return {
        id: r.id, gap: r.gap, changes: r.changes.map(round), next: round(r.next), name: i.name, nameEn: en(i.name), unit: i.unit, unitEn: en(i.unit), difference: isDifference(series),
        same: months.map((m) => { const c = yearChange(series, m, 0); return c === null ? null : round(c); }),
      };
    }),
    measures: Object.fromEntries(measures.map(({ measure, industries }) => {
      const halves = industryHalves(companies, target, measure);
      const whole = industries.map(({ id, years }) => ({ id, years, half: halves.get(id) ?? null }));
      const tried = whole.flatMap(({ years }) => outlook(years, forMonths(x, months, years.map((y) => y.month))) ?? []);
      return [measure, { trusted: helpedOverall(tried), industries: whole }];
    })) as OutlookData["measures"],
    topics: filingTopics.topics.filter((t) => t.indicators.length > 0).map((t) => ({
      id: t.id, term: t.term, indicators: t.indicators,
      shares: Object.fromEntries(Object.entries(filingTopics.base).map(([id, n]) => [id, [t.companies[id as IndustryId] ?? 0, n]])) as OutlookData["topics"][number]["shares"],
    })),
  };
}
