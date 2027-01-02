import { indicators } from "@/data/indicators";
import revisionsData from "@/data/indicators/revisions.json";
import industryIndicatorsData from "@/data/industry-indicators.json";
import { industryIndicatorsSchema, parseContent } from "@/lib/content/schemas";
import { topicShareOf, topicStands } from "@/lib/filing-topics";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";
import { z } from "zod";
import type { Indicator, IndicatorBasis, IndustryIndicatorLink } from "@/types/indicator";
import type { IndustryId } from "@/types/company";
import type { IndexSeries } from "@/lib/industry-figures";

/**
 * Reading the indicator snapshots and the industry mapping (JCE-078 §4). The mapping is editorial
 * content: each link carries one structural sentence about why the two are shown side by side, and
 * never a claim that the indicator moves the industry (causality is not this site's to assert).
 */

export { indicators };

/**
 * Whether a link that rests on the filings still does (JCE-468). Checked here and not by a failing test: the counts are
 * refreshed from new filings without a person, and a link that lost its ground should go, not stop the refresh.
 */
export function stands({ industryId, basis }: Pick<IndustryIndicatorLink, "industryId" | "basis">): boolean {
  if (basis.kind !== "filing-risk") return true;
  const share = topicShareOf(basis.topic, industryId);
  return share !== null && topicStands(share);
}

const links: IndustryIndicatorLink[] = parseContent(
  industryIndicatorsSchema,
  industryIndicatorsData,
  "src/data/industry-indicators.json",
).links.filter(stands);

const byId = new Map(indicators.map((i) => [i.id, i]));

export function getIndicator(id: string): Indicator | null {
  return byId.get(id) ?? null;
}

type Note = { ja: string; en: string };
const noteOf = (l: IndustryIndicatorLink): Note => ({ ja: l.note, en: l.noteEn ?? UI_DICTIONARY_EN[l.note] ?? l.note });

export function indicatorsForIndustry(industryId: IndustryId): { indicator: Indicator; note: Note; basis: IndicatorBasis }[] {
  return links
    .filter((l) => l.industryId === industryId)
    .map((l) => ({ indicator: byId.get(l.indicatorId)!, note: noteOf(l), basis: l.basis }))
    .filter((x) => x.indicator !== undefined);
}

export function industriesForIndicator(indicatorId: string): { industryId: IndustryId; note: Note; basis: IndicatorBasis }[] {
  return links.filter((l) => l.indicatorId === indicatorId).map((l) => ({ industryId: l.industryId, note: noteOf(l), basis: l.basis }));
}

export function latestObservation(indicator: Indicator): { date: string; value: number } | null {
  return indicator.observations.at(-1) ?? null;
}

export function previousObservation(indicator: Indicator): { date: string; value: number } | null {
  return indicator.observations.at(-2) ?? null;
}

/** "2026年10月" for a monthly point; "2026年7〜9月期" for a quarterly one (the date is the quarter's first day). */
export function observationPeriodLabel(indicator: Indicator, date: string): string {
  const [year, month] = date.split("-").map(Number);
  if (indicator.frequency === "monthly") return `${year}年${month}月`;
  return `${year}年${month}〜${month! + 2}月期`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function observationPeriodLabelEn(indicator: Indicator, date: string): string {
  const [year, month] = date.split("-").map(Number);
  return indicator.frequency === "monthly" ? `${MONTHS[month! - 1]} ${year}` : `${MONTHS[month! - 1]}–${MONTHS[month! + 1]} ${year}`;
}

export type IndicatorChange = { kind: "percent" | "points" | "difference"; value: number };

/**
 * The latest value against the one before it (JCE-402). A rate or a DI moves by points — 2.0％ → 2.1％ is not "+5％" — and a
 * balance that has been at or below zero has no meaningful percentage, so it is given as the plain difference.
 */
export function changeFromPrevious(indicator: Indicator): IndicatorChange | null {
  const [latest, previous] = [latestObservation(indicator), previousObservation(indicator)];
  if (!latest || !previous) return null;
  if (/％/.test(indicator.unit)) return { kind: "points", value: latest.value - previous.value };
  if (indicator.observations.some((o) => o.value <= 0)) return { kind: "difference", value: latest.value - previous.value };
  return { kind: "percent", value: (latest.value / previous.value - 1) * 100 };
}

export type IndicatorRevision = { date: string; before: number; after: number; seenOn: string };

/** Values the publisher changed after this site first held them (JCE-402), written by scripts/indicators/validate-indicator-update.py. */
const revisions = parseContent(
  z.record(z.string(), z.array(z.object({ date: z.iso.date(), before: z.number(), after: z.number(), seenOn: z.iso.date() }))),
  revisionsData,
  "src/data/indicators/revisions.json",
);

/** Newest first. */
export function revisionsOf(id: string): IndicatorRevision[] {
  return [...(revisions[id] ?? [])].sort((a, b) => b.seenOn.localeCompare(a.seenOn) || b.date.localeCompare(a.date));
}

/** Snapshot values as printed by the publisher: thousands grouped, no rounding beyond two decimals. */
export function formatIndicatorValue(indicator: Indicator, value: number): string {
  void indicator;
  return value.toLocaleString("ja-JP", { maximumFractionDigits: 2 });
}

/**
 * An indicator set beside an industry's five-year revenue index (JCE-366): the average of its observations over the
 * twelve months ending with the closing month most of those companies share, set to 100 at the oldest year. A year
 * without all its observations is not averaged, and then there is no line at all rather than a line with a guess in it.
 * Rates and balances (％, a DI, a current account) are left out: 0.5％ → 1.0％ drawn as 100 → 200 would say nothing true.
 */
export function indicatorIndex(indicator: Indicator, series: IndexSeries): IndexSeries | null {
  if (/％/.test(indicator.unit) || indicator.observations.some((o) => o.value <= 0)) return null;
  const needed = indicator.frequency === "monthly" ? 12 : 4;
  const averages = series.ends.map((end) => {
    const month = end.slice(0, 7);
    const after = `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;
    const inside = indicator.observations.filter((o) => o.date.slice(0, 7) > after && o.date.slice(0, 7) <= month);
    return inside.length === needed ? inside.reduce((sum, o) => sum + o.value, 0) / needed : null;
  });
  const base = averages[0];
  if (averages.length !== 5 || base == null || averages.some((v) => v === null)) return null;
  return { ...series, name: indicator.name, values: averages.map((v) => (v! / base) * 100) };
}
