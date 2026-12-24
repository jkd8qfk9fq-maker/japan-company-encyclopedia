import type { Company } from "@/types/company";

/**
 * 四半期の動き (JCE-049): the current fiscal year's cumulative figures — 第1四半期, 中間期 (第2四半期), 第3四半期 — each
 * beside the same period a year earlier, and the previous fiscal year's full year as the end of its line.
 *
 * Q1 and Q3 are EDINET DB's structured 決算短信; the first half is the 半期報告書 from EDINET; the full year is the
 * 有価証券報告書. Two lines only — 売上 and 純利益 — because the profit line between them differs by source (営業利益 in
 * 決算短信, the filing's own line in the 半期報告書) and a column mixing them would compare different things.
 * 前年同期比 is computed (今期 ÷ 前年同期 − 1), never over a base of zero or a loss. Nothing is annualised or forecast.
 */

export type QuarterlySource = "edinet-db" | "hanki" | "yuho";

export type QuarterlyPoint = {
  key: "q1" | "h1" | "q3" | "fy";
  label: string;
  revenue: number | null;
  netIncome: number | null;
  priorRevenue: number | null;
  priorNetIncome: number | null;
  revenueChange: number | null;
  netIncomeChange: number | null;
  source: QuarterlySource | null;
  priorSource: QuarterlySource | null;
  sourceIds: string[];
};

export type QuarterlyView = {
  /** e.g. "2027年3月期" — the fiscal year in progress. */
  fiscalYear: string;
  priorFiscalYear: string;
  points: QuarterlyPoint[];
  /** True when any figure on the view came from EDINET DB: the attribution and its disclaimer must then be shown. */
  usesEdinetDb: boolean;
};

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
const fiscalLabel = (index: number) => `${Math.floor(index / 12)}年${(index % 12) + 1}月期`;

export function changeOf(current: number | null, prior: number | null): number | null {
  if (current === null || prior === null || prior <= 0) return null;
  return current / prior - 1;
}

export function quarterlyView(company: Company): QuarterlyView | null {
  const quarters = company.quarterlyEarnings ?? [];
  // A half alone is enough: before the first quarters arrive, the section is the 半期報告書's half and last year's.
  if (quarters.length === 0 && (company.interimFinancials ?? []).length === 0) return null;
  // Fiscal years are keyed by the month index of their end: a half ending in September belongs to the year ending March.
  const q = (fyEnd: number, quarter: 1 | 3) => quarters.find((r) => monthIndex(r.fiscalYearEnd) === fyEnd && r.quarter === quarter) ?? null;
  const h = (fyEnd: number) => (company.interimFinancials ?? []).find((r) => monthIndex(r.periodEnd) + 6 === fyEnd) ?? null;
  const fy = (fyEnd: number) => company.financials.find((r) => monthIndex(r.periodEnd) === fyEnd) ?? null;

  const ends = [...quarters.map((r) => monthIndex(r.fiscalYearEnd)), ...(company.interimFinancials ?? []).map((r) => monthIndex(r.periodEnd) + 6)];
  // The year in progress: the latest year with a quarter or a half, and no full year yet.
  const current = Math.max(...ends);
  if (fy(current)) return null;
  const prior = current - 12;

  type Row = { revenue: number | null; netIncome: number | null; sourceIds: string[] } | null;
  const point = (key: QuarterlyPoint["key"], label: string, now: Row, before: Row, source: QuarterlySource, priorSource: QuarterlySource): QuarterlyPoint => ({
    key,
    label,
    revenue: now?.revenue ?? null,
    netIncome: now?.netIncome ?? null,
    priorRevenue: before?.revenue ?? null,
    priorNetIncome: before?.netIncome ?? null,
    revenueChange: changeOf(now?.revenue ?? null, before?.revenue ?? null),
    netIncomeChange: changeOf(now?.netIncome ?? null, before?.netIncome ?? null),
    source: now ? source : null,
    priorSource: before ? priorSource : null,
    sourceIds: [...new Set([...(now?.sourceIds ?? []), ...(before?.sourceIds ?? [])])],
  });
  const points = [
    point("q1", "第1四半期", q(current, 1), q(prior, 1), "edinet-db", "edinet-db"),
    point("h1", "中間期", h(current), h(prior), "hanki", "hanki"),
    point("q3", "第3四半期", q(current, 3), q(prior, 3), "edinet-db", "edinet-db"),
    point("fy", "通期", null, fy(prior), "yuho", "yuho"),
  ].filter((p) => p.revenue !== null || p.priorRevenue !== null);
  if (!points.some((p) => p.revenue !== null)) return null;
  return {
    fiscalYear: fiscalLabel(current),
    priorFiscalYear: fiscalLabel(prior),
    points,
    usesEdinetDb: points.some((p) => p.source === "edinet-db" || p.priorSource === "edinet-db"),
  };
}

/**
 * 直近12か月 (JCE-357): last full year − last year's cumulative total + this year's cumulative total at the same point,
 * from figures as filed. Nothing is annualised. It is left out, not adjusted, whenever the three figures do not measure
 * the same thing: another accounting standard, another revenue line, consolidated against non-consolidated, a full year
 * whose scope the entry had to qualify, a last year that was not twelve months long, or a cumulative total above the full
 * year it belongs to.
 */
export type TrailingYear = {
  point: "q1" | "h1" | "q3";
  /** YYYY-MM-DD, the last day of the twelve months. */
  end: string;
  revenue: number;
  netIncome: number | null;
  revenueLabel: string;
};

const NON_CONSOLIDATED = "提出会社単体";

export function trailingYear(company: Company): TrailingYear | null {
  const view = quarterlyView(company);
  if (!view) return null;
  const year = company.financials.find((r) => fiscalLabel(monthIndex(r.periodEnd)) === view.priorFiscalYear);
  if (!year || year.revenue === null) return null;
  const end = monthIndex(year.periodEnd);
  if (!company.financials.some((r) => monthIndex(r.periodEnd) === end - 12)) return null;
  const alone = year.revenueBasis?.startsWith(NON_CONSOLIDATED) ?? year.consolidated === false;
  if (year.revenueBasis && !alone) return null;

  const latest = view.points.filter((p) => p.key !== "fy" && p.revenue !== null).at(-1);
  if (!latest || latest.key === "fy" || latest.revenue === null || latest.priorRevenue === null || latest.priorRevenue > year.revenue) return null;
  if (latest.key === "h1") {
    const halves = (company.interimFinancials ?? []).filter((r) => [end + 6, end - 6].includes(monthIndex(r.periodEnd)));
    if (!halves.every((r) => r.accountingStandard === year.accountingStandard && r.revenueLabel === year.revenueLabel && Boolean(r.note?.startsWith(NON_CONSOLIDATED)) === alone)) return null;
  } else {
    const quarter = latest.key === "q1" ? 1 : 3;
    const pair = (company.quarterlyEarnings ?? []).filter((r) => r.quarter === quarter && [end + 12, end].includes(monthIndex(r.fiscalYearEnd)));
    if (!pair.every((r) => r.consolidated === !alone && r.accountingStandard === year.accountingStandard)) return null;
  }
  const months = { q1: 3, h1: 6, q3: 9 }[latest.key];
  const net = [year.netIncome, latest.priorNetIncome, latest.netIncome];
  return {
    point: latest.key,
    end: monthEndIso(end + months),
    revenue: year.revenue - latest.priorRevenue + latest.revenue,
    netIncome: net.some((v) => v === null) ? null : net[0]! - net[1]! + net[2]!,
    revenueLabel: year.revenueLabel,
  };
}

/**
 * 四半期ごとの推移 (JCE-184): standalone quarters for the snapshot chart, differenced from the cumulative printed
 * figures — Q1 is its cumulative total as printed, Q2 is the half minus Q1, Q3 is the Q3 cumulative minus the
 * half, Q4 is the full year minus the Q3 cumulative. Every value is therefore a computed value (計算値), labelled
 * where the chart is drawn and never stored. Cumulative figures are never charted as quarters: the Q4 bar would
 * carry the full-year total and read as a surge that never happened.
 *
 * A company qualifies only when the trailing run of consecutive standalone quarters with revenue reaches four,
 * and only when its quarterly records agree on one basis (consolidated or not) — differencing cumulative totals
 * of different perimeters would invent a quarter. A negative differenced revenue marks the year's cumulative
 * totals as disagreeing with each other (a restatement artefact, not a quarter with negative sales), and that
 * fiscal year is cut off there. At most the latest eight quarters are returned.
 */

export type QuarterlyTrendPoint = {
  /** e.g. "2026年8月期" — the fiscal year the quarter belongs to. */
  fiscalYear: string;
  quarter: 1 | 2 | 3 | 4;
  /** YYYY-MM-DD, the last day of the quarter (the fiscal-year end for Q4). */
  quarterEnd: string;
  revenue: number;
  /** Null where either cumulative bounding the quarter prints no net income (JCE-049 keeps some quarters without it). */
  netIncome: number | null;
};

export type QuarterlyTrend = {
  points: QuarterlyTrendPoint[];
  /** The revenue label of the fiscal year the latest quarter belongs to, as the filer prints it. */
  revenueLabel: string;
};

const MIN_TREND_QUARTERS = 4;
const MAX_TREND_QUARTERS = 8;

const monthEndIso = (index: number) => {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

export function quarterlyTrend(company: Company): QuarterlyTrend | null {
  const quarters = company.quarterlyEarnings ?? [];
  if (quarters.length === 0) return null;
  if (new Set(quarters.map((r) => r.consolidated)).size > 1) return null;

  type Cum = { revenue: number | null; netIncome: number | null };
  const years = new Map<number, { q1?: Cum; h1?: Cum; q3?: Cum; fy?: Cum }>();
  const slot = (fyEnd: number) => {
    let y = years.get(fyEnd);
    if (!y) years.set(fyEnd, (y = {}));
    return y;
  };
  for (const r of quarters) slot(monthIndex(r.fiscalYearEnd))[r.quarter === 1 ? "q1" : "q3"] = { revenue: r.revenue, netIncome: r.netIncome };
  for (const r of company.interimFinancials ?? []) slot(monthIndex(r.periodEnd) + 6).h1 = { revenue: r.revenue, netIncome: r.netIncome };
  for (const r of company.financials) slot(monthIndex(r.periodEnd)).fy = { revenue: r.revenue, netIncome: r.netIncome };

  const diff = (before: Cum | undefined, after: Cum | undefined, pick: (c: Cum) => number | null): number | null => {
    if (!before || !after) return null;
    const a = pick(before);
    const b = pick(after);
    return a === null || b === null ? null : b - a;
  };

  const slots: (QuarterlyTrendPoint | null)[] = [];
  for (const fyEnd of [...years.keys()].sort((a, b) => a - b)) {
    const y = years.get(fyEnd)!;
    const bounds: (Cum | undefined)[] = [{ revenue: 0, netIncome: 0 }, y.q1, y.h1, y.q3, y.fy];
    // A negative differenced revenue means the year's cumulative totals disagree with each other (a
    // restatement or a change of perimeter): the rest of that year's differences share the broken
    // cumulative, so the year is cut there rather than drawing a quarter the filings do not support.
    let broken = false;
    for (let i = 1; i <= 4; i++) {
      const revenue = broken ? null : diff(bounds[i - 1], bounds[i], (c) => c.revenue);
      if (revenue === null || revenue < 0) {
        if (revenue !== null) broken = true;
        slots.push(null);
        continue;
      }
      slots.push({
        fiscalYear: fiscalLabel(fyEnd),
        quarter: i as 1 | 2 | 3 | 4,
        quarterEnd: monthEndIso(fyEnd - (4 - i) * 3),
        revenue,
        netIncome: diff(bounds[i - 1], bounds[i], (c) => c.netIncome),
      });
    }
  }

  let last = -1;
  slots.forEach((p, i) => {
    if (p) last = i;
  });
  if (last < 0) return null;
  let start = last;
  while (start > 0 && slots[start - 1]) start--;
  const run = slots.slice(start, last + 1).filter((p): p is QuarterlyTrendPoint => p !== null);
  if (run.length < MIN_TREND_QUARTERS) return null;
  const points = run.slice(-MAX_TREND_QUARTERS);
  const latest = points.at(-1)!;
  const annual = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const revenueLabel = (annual.find((r) => r.fiscalYear === latest.fiscalYear) ?? annual.at(-1))?.revenueLabel ?? "売上高";
  return { points, revenueLabel };
}
