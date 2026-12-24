import type { Company } from "@/types/company";

/**
 * How many months the newest year on file covers, when it is not twelve (決算期の変更); under a month counts as 0. Read
 * from the period the filing prints in its own title — 有価証券報告書－第27期(2025/04/01－2025/12/31) — never guessed from the
 * gap to the year before, which is also wide when a year is simply missing. The period must begin the day after the
 * year before ends: the first report of a new holding company also prints a short period, while its figures usually
 * cover the whole year of the company it took over. Null otherwise.
 */
export function oddPeriodMonths(company: Pick<Company, "financials" | "sources">): number | null {
  const [before, latest] = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-2);
  if (!latest) return null;
  for (const id of latest.sourceIds) {
    const m = /\((\d{4})\/(\d{2})\/(\d{2})[－-](\d{4})\/(\d{2})\/(\d{2})\)/.exec(company.sources.find((s) => s.id === id)?.title ?? "");
    if (!m || `${m[4]}-${m[5]}-${m[6]}` !== latest.periodEnd) continue;
    const start = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    if (Date.parse(before.periodEnd) + 86_400_000 !== start) return null;
    // The day after the end, so that 4/1–12/31 is nine whole months; a year may also run from the 21st to the 20th.
    const end = new Date(Date.UTC(+m[4], +m[5] - 1, +m[6] + 1));
    const months = (end.getUTCFullYear() - +m[1]) * 12 + end.getUTCMonth() - (+m[2] - 1) - (end.getUTCDate() < +m[3] ? 1 : 0);
    return months === 12 ? null : months;
  }
  return null;
}

/** 「9か月の決算」 beside a fiscal year, in both languages. Browser-safe. */
export const oddPeriodNote = (months: number) => ({
  ja: months === 0 ? "1か月未満の決算" : `${months}か月の決算`,
  en: months === 0 ? "less than 1 month" : `${months} ${months === 1 ? "month" : "months"}`,
});
