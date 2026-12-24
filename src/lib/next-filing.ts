import type { Disclosure } from "@/types/disclosure";

/**
 * 次に出る書類 (JCE-358): which periodic report follows the last one a company filed, from the periods EDINET prints in
 * the filing titles. The one date computed is the 有価証券報告書's statutory limit — three months after the fiscal year
 * (金融商品取引法 第24条第1項). A half-year report has two limits, 45 or 60 days by kind of company (第24条の5), which
 * the list does not tell apart, so only last year's date is given. Nobody's announcement date is guessed.
 */
export type NextFiling = {
  kind: "120" | "160";
  /** YYYY-MM-DD, the last day of the year or the half the report will cover. */
  periodEnd: string;
  /** The statutory limit for the 有価証券報告書; null for a half-year report. */
  deadline: string | null;
  /** When the same report was filed a year earlier, where the list reaches that far. */
  lastYear: string | null;
};

/** Last day of the month `months` after the month of `iso`. */
const monthEnd = (iso: string, months: number) => new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) + months, 0)).toISOString().slice(0, 10);
const daysAfter = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

/** The fiscal year in a title such as 「半期報告書－第23期(2026/05/01－2027/04/30)」; null unless it is twelve months to a month end. */
function fiscalYearEnd(title: string): string | null {
  const m = /[(（](\d{4})\/(\d\d)\/(\d\d)[－-](\d{4})\/(\d\d)\/(\d\d)[)）]$/.exec(title);
  if (!m) return null;
  const [start, end] = [`${m[1]}-${m[2]}-${m[3]}`, `${m[4]}-${m[5]}-${m[6]}`];
  return start.endsWith("-01") && monthEnd(start, 11) === end ? end : null;
}

/** A report still missing this long after its limit is not "next": the company was delisted, or was granted more time. */
const GRACE_DAYS = 7;
const HALF_LIMIT_DAYS = 60;

export function nextFiling(filings: Disclosure[], asOf: string): NextFiling | null {
  const reports = filings
    .filter((f): f is Disclosure & { docTypeCode: "120" | "160" } => f.docTypeCode === "120" || f.docTypeCode === "160")
    .flatMap((f) => {
      const year = fiscalYearEnd(f.title);
      return year ? [{ kind: f.docTypeCode, filed: f.submittedAt, end: f.docTypeCode === "120" ? year : monthEnd(year, -6) }] : [];
    })
    .sort((a, b) => b.end.localeCompare(a.end));
  const latest = reports[0];
  if (!latest) return null;
  // The newest period among reports with no period in the title is unknown, so nothing is said about what follows it.
  if (filings.some((f) => (f.docTypeCode === "120" || f.docTypeCode === "160") && f.submittedAt > latest.filed)) return null;

  const kind = latest.kind === "120" ? "160" : "120";
  const periodEnd = monthEnd(latest.end, 6);
  const deadline = kind === "120" ? monthEnd(periodEnd, 3) : null;
  if (asOf > daysAfter(deadline ?? daysAfter(periodEnd, HALF_LIMIT_DAYS), GRACE_DAYS)) return null;
  const previous = reports.find((r) => r.kind === kind && r.end === monthEnd(periodEnd, -12));
  // A company that filed later than three months last year works to another limit (a foreign company, an extension).
  if (deadline && previous && previous.filed > daysAfter(monthEnd(previous.end, 3), GRACE_DAYS)) return null;
  return { kind, periodEnd, deadline, lastYear: previous?.filed ?? null };
}
