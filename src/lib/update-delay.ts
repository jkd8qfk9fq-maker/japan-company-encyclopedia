import { median } from "@/lib/industry-figures";
import type { Revision } from "@/types/revision";

/**
 * How long a newly filed 有価証券報告書 waits before its figures are in the entry (JCE-374), read from the revision
 * records: each says the day it was made and the filing's own date. By the month of filing, so a slow month stays
 * visible, and from the first full month of the daily check (JCE-024) — older filings came in as a backfill, whose
 * delay says nothing about the daily work. A filing not taken in yet has no record and cannot be counted here.
 */
const SINCE = "2026-11";
const FILED = /docID \w+、提出 (\d{4}-\d{2})-(\d{2})）/;

export type UpdateDelay = { month: string; filings: number; median: number; withinWeek: number; longest: number };

export function updateDelays(revisions: Revision[]): UpdateDelay[] {
  const byMonth = new Map<string, number[]>();
  for (const r of revisions) {
    if (!/-financials-refreshed(-\d+)?$/.test(r.id)) continue;
    const filed = FILED.exec(r.summary);
    if (!filed || filed[1] < SINCE) continue;
    const days = (Date.parse(r.changedAt) - Date.parse(`${filed[1]}-${filed[2]}`)) / 86_400_000;
    byMonth.set(filed[1], [...(byMonth.get(filed[1]) ?? []), days]);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 6)
    .map(([month, days]) => ({ month, filings: days.length, median: median(days)!, withinWeek: days.filter((d) => d <= 7).length, longest: Math.max(...days) }));
}
