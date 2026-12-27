import type { CompanyYear, CompanyYears } from "@/lib/company-years";

/**
 * An industry over the years, company by company (JCE-443). Browser-safe. 年度 is April to March: the year of a closing
 * in January to March is the one before. A company takes part only where every year between the two compared is one
 * measure; the rest are counted, never estimated. Shares are of the companies compared, not of a market.
 */
export const fiscalYearOf = (end: string) => Number(end.slice(0, 4)) - (Number(end.slice(5, 7)) <= 3 ? 1 : 0);

type Known = CompanyYear & { revenue: number };

/** The company's record in `from` and `to`, or null when either is missing or the measure changed in between. */
function span(c: Pick<CompanyYears, "years">, from: number, to: number): [Known, Known] | null {
  const start = c.years.findIndex((y) => fiscalYearOf(y.end) === from);
  const stop = c.years.findIndex((y) => fiscalYearOf(y.end) === to);
  if (start < 0 || stop <= start || stop - start !== to - from) return null;
  if (c.years.slice(start + 1, stop + 1).some((y) => !y.same)) return null;
  const [a, b] = [c.years[start]!, c.years[stop]!];
  return a.revenue !== null && b.revenue !== null && a.revenue > 0 ? [a as Known, b as Known] : null;
}

/**
 * The years to offer, oldest first: at least `least` companies, and three in ten of the fullest year. The newest year
 * otherwise holds only the few that close early in it, and would stand for an industry it does not.
 */
export function yearsHeld(rows: CompanyYears[], least = 5): number[] {
  const count = new Map<number, number>();
  for (const c of rows) for (const y of c.years) if (y.revenue !== null) count.set(fiscalYearOf(y.end), (count.get(fiscalYearOf(y.end)) ?? 0) + 1);
  const enough = Math.max(least, Math.max(0, ...count.values()) * 0.3);
  return [...count].filter(([, n]) => n >= enough).map(([y]) => y).sort((a, b) => a - b);
}

export type Mover = { id: string; name: string; before: number; after: number; rankBefore: number; rankAfter: number; shareBefore: number; shareAfter: number; /** Points of the group's own growth that came from this company. */ contribution: number };
export type Movement = { rows: Mover[]; before: number; after: number; growth: number; left: number; /** The largest of those left out, so that a missing leader is not taken for a small one. */ leftLargest: { id: string; name: string }[] };

export function movement(all: CompanyYears[], from: number, to: number): Movement {
  const held = all.flatMap((c) => { const s = span(c, from, to); return s ? [{ id: c.id, name: c.name, before: s[0].revenue, after: s[1].revenue }] : []; });
  const [before, after] = [held.reduce((n, r) => n + r.before, 0), held.reduce((n, r) => n + r.after, 0)];
  // Equal revenues share a rank.
  const rank = (values: number[]) => { const sorted = [...values].sort((a, b) => b - a); return (v: number) => sorted.indexOf(v) + 1; };
  const [was, is] = [rank(held.map((r) => r.before)), rank(held.map((r) => r.after))];
  return {
    before, after, growth: before > 0 ? (after / before - 1) * 100 : 0, left: all.length - held.length,
    leftLargest: all.filter((c) => !held.some((h) => h.id === c.id)).sort((a, b) => (b.years.at(-1)!.revenue ?? 0) - (a.years.at(-1)!.revenue ?? 0)).slice(0, 5).map(({ id, name }) => ({ id, name })),
    rows: held.map((r) => ({ ...r, rankBefore: was(r.before), rankAfter: is(r.after), shareBefore: (r.before / before) * 100, shareAfter: (r.after / after) * 100, contribution: ((r.after - r.before) / before) * 100 })).sort((a, b) => b.after - a.after),
  };
}

export type Fall = { id: string; name: string; revenue: number; change: number; /** Years after the fall until revenue was back at the level before it; null while it is not. */ back: number | null; /** False where the record ends or changes measure before it was back. */ known: boolean };
export type Falls = { rows: Fall[]; compared: number; left: number };

/** Every company's change in `year`, and how many years the ones that fell took to regain the year before. */
export function falls(all: CompanyYears[], year: number): Falls {
  let compared = 0;
  const latest = Math.max(...yearsHeld(all));
  const rows = all.flatMap((c): Fall[] => {
    const pair = span(c, year - 1, year);
    if (!pair) return [];
    compared += 1;
    const [before, now] = pair;
    if (now.revenue >= before.revenue) return [];
    const at = c.years.indexOf(now);
    let [back, reached] = [null as number | null, year];
    for (let i = at + 1; i < c.years.length && c.years[i]!.same; i++) {
      const { end, revenue } = c.years[i]!;
      if (revenue === null) break;
      reached = fiscalYearOf(end);
      if (revenue >= before.revenue) { back = reached - year; break; }
    }
    return [{ id: c.id, name: c.name, revenue: before.revenue, change: (now.revenue / before.revenue - 1) * 100, back, known: back !== null || reached >= latest }];
  });
  return { rows: rows.sort((a, b) => b.revenue - a.revenue), compared, left: all.length - compared };
}
