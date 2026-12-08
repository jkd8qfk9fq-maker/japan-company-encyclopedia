import type { Disclosure } from "@/types/disclosure";

/** One filing on the 直近の開示 entrance page (JCE-244), tied to the company that filed it. */
export interface RecentDisclosure extends Disclosure {
  companyId: string;
}

/**
 * The filings shown on the entrance page: every company's list flattened, newest first,
 * capped so the page stays one screen of scanning. Ties break by company id then docId so
 * the order is stable between builds. Nothing is filtered by kind — 有報・半期・臨時 and
 * their corrections all appear, as EDINET lists them; the page labels each kind.
 */
export function recentDisclosures(
  companies: Record<string, Disclosure[]>,
  limit = 200,
): RecentDisclosure[] {
  const all: RecentDisclosure[] = [];
  for (const [companyId, filings] of Object.entries(companies)) {
    for (const filing of filings) all.push({ companyId, ...filing });
  }
  all.sort(
    (a, b) =>
      b.submittedAt.localeCompare(a.submittedAt) ||
      a.companyId.localeCompare(b.companyId) ||
      a.docId.localeCompare(b.docId),
  );
  return all.slice(0, limit);
}

/** Consecutive filings sharing a submitted date, for the date-headed list. */
export function groupByDate(
  filings: RecentDisclosure[],
): { date: string; filings: RecentDisclosure[] }[] {
  const groups: { date: string; filings: RecentDisclosure[] }[] = [];
  for (const filing of filings) {
    const last = groups[groups.length - 1];
    if (last && last.date === filing.submittedAt) last.filings.push(filing);
    else groups.push({ date: filing.submittedAt, filings: [filing] });
  }
  return groups;
}
