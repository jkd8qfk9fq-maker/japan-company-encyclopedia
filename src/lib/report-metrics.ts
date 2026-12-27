import { changeBetween } from "@/lib/financial-summary";
import { median, quantile, revenueGrowth5y } from "@/lib/industry-figures";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { STATEMENT_METRICS, type StatementMetricGroup } from "@/lib/statement-metrics";
import { remember } from "@/lib/utils/per-company";
import type { Company, FinancialRecord, IndustryId } from "@/types/company";

/**
 * The premium report's computed layer (JCE-073): figures computed from printed figures only, each labelled
 * 計算値 with its formula, beside the distribution of the company's own industry — median, quartiles, rank and
 * percentile over every released company of that industry under the one definition this site uses.
 *
 * The family rule is the one JCE-038/043/044 already keep: a metric whose inputs are not all printed is left
 * out, never approximated; a position is a position, never a verdict (invariant 4 — nothing from a
 * market). The metrics that need the full statements, ROE and ROA among them, come from `statement-metrics.ts` (JCE-347). The three ratios of JCE-038 live in prose; the wider set lives here, in a table. This layer
 * is built so /compare (JCE-061) can reuse the same metrics and positions rather than growing a second set.
 */

export type MetricUnit = "percent" | "percent-change" | "points" | "times" | "yen-per-person" | "yen" | "days";

/** "basic" rests on the five-year summary alone; the others need the statements or the longer history. */
export type MetricGroup = "basic" | StatementMetricGroup;

/** Where one value sits in a list of values: the distribution the report prints beside a computed figure. */
export type IndustryPosition = {
  median: number;
  /** First quartile (25th percentile), by the same interpolation as the median. */
  q1: number;
  /** Third quartile (75th percentile). */
  q3: number;
  /** 1 = highest value; ties share the higher rank. */
  rank: number;
  /** How many companies the distribution rests on, this company included. */
  members: number;
  /** The share of the industry's companies below this value, 0–100: a position, not a score. */
  percentile: number;
};

export type ReportMetric = {
  key: string;
  group: MetricGroup;
  title: string;
  formula: string;
  unit: MetricUnit;
  /** The company's own value: a fraction for percent units (0.1 = 10%), a ratio for times, yen for yen-per-person. */
  value: number;
  fiscalYear: string;
  /** The sources of the records this value rests on, so the figure can be traced like any other on the site. */
  sourceIds: string[];
  /** Null when the industry has too few companies printing the figure for a distribution to mean anything. */
  industry: IndustryPosition | null;
  /** Why the distribution's set is narrower than the industry, when it is. */
  note?: string;
  /** False for an amount whose size only says how large the company is: shown without a position, by design. */
  positioned: boolean;
};

export type ReportMetrics = {
  industryId: IndustryId | null;
  industryName: string | null;
  /** Released companies of the industry, this company included. */
  industryMembers: number;
  /** Of those, the ones whose latest year is close enough to compare (PEER_WINDOW_DAYS). */
  comparableMembers: number;
  metrics: ReportMetric[];
};

/** Below this many values a quartile is noise dressed as a distribution; the metric then stands on its own. */
export const MIN_DISTRIBUTION = 5;

export function industryPosition(own: number, unsorted: number[]): IndustryPosition | null {
  if (unsorted.length < MIN_DISTRIBUTION) return null;
  // Sorted once here: the three readings below each sort their own copy, which costs little on a sorted list.
  const values = [...unsorted].sort((a, b) => a - b);
  const med = median(values);
  const q1 = quantile(values, 0.25);
  const q3 = quantile(values, 0.75);
  if (med === null || q1 === null || q3 === null) return null;
  return {
    median: med,
    q1,
    q3,
    rank: values.filter((v) => v > own).length + 1,
    members: values.length,
    percentile: Math.round((values.filter((v) => v < own).length / values.length) * 100),
  };
}

const byPeriod = remember((records: FinancialRecord[]): readonly FinancialRecord[] => [...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)));
const latestOf = (c: Company): FinancialRecord | undefined => byPeriod(c.financials).at(-1);

function primaryIndustry(company: Company): IndustryId | null {
  return (company.industries.find((ref) => ref.primary) ?? company.industries[0])?.industryId ?? null;
}

const ratio = (num: number | null, den: number | null) => (num !== null && den !== null && den > 0 ? num / den : null);

/**
 * Which line the filing's profit row is, read from its own label: the same line is worded many ways (経常利益,
 * 経常利益又は経常損失（△）, 経常損失(△), 連結経常利益 …), and a company in loss prints the loss wording of the
 * same line. Only the same kind of line is compared; null when the label names none of them. (All-company audit
 * of the report, 2026-11-19: matched on exact wording, loss-makers fell out of their peers entirely.)
 */
export function profitLineKind(label: string | null | undefined): "経常利益" | "税引前利益" | "営業利益" | null {
  if (!label) return null;
  if (/経常/.test(label)) return "経常利益";
  if (/税引前|税金等調整前/.test(label)) return "税引前利益";
  if (/営業/.test(label)) return "営業利益";
  return null;
}

/** A peer's latest year counts only when it ends within this many days of the company's own latest year. */
export const PEER_WINDOW_DAYS = 400;

/**
 * 純利益率 can only be read when the two lines cover the same perimeter: where a filing prints revenue without
 * a business its net income still includes (Sony's financial business, `netIncomeBasis`), the ratio of the two
 * is not a margin and is left out — the same distinction the five-year table's notes draw.
 */
function marginReadable(r: FinancialRecord): boolean {
  return r.netIncomeBasis === undefined || r.netIncomeBasis === r.revenueBasis;
}

/** 最新期 ÷ 前期 − 1 under the free summary's comparability rule (JCE-047): same standard, same revenue scope. */
function changeOf(c: Company, pick: (r: FinancialRecord) => number | null): number | null {
  const records = byPeriod(c.financials);
  const latest = records.at(-1);
  const previous = records.at(-2);
  if (!latest || !previous) return null;
  if (previous.accountingStandard !== latest.accountingStandard || previous.revenueBasis !== latest.revenueBasis) return null;
  return changeBetween(pick(latest), pick(previous));
}

function overseasOf(c: Company): number | null {
  const regional = c.regionalRevenue;
  if (!regional || regional.items.filter((i) => i.domestic).length !== 1) return null;
  const total = regional.items.reduce((acc, i) => acc + i.amount, 0);
  if (total <= 0) return null;
  return regional.items.filter((i) => !i.domestic).reduce((acc, i) => acc + i.amount, 0) / total;
}

type Def = {
  key: string;
  group?: MetricGroup;
  positioned?: boolean;
  unit: MetricUnit;
  title: (c: Company) => string;
  formula: (c: Company) => string;
  read: (c: Company) => number | null;
  fiscalYear: (c: Company) => string | null;
  sourceIds: (c: Company) => string[];
  /** Narrows the distribution's peers to the companies this metric is comparable with. */
  narrow?: (company: Company) => ((c: Company) => boolean) | null;
  /** Why the distribution's set is narrower than the industry, when it is. */
  note?: (company: Company) => string | null;
};

const latestYear = (c: Company) => latestOf(c)?.fiscalYear ?? null;
const latestSources = (c: Company) => latestOf(c)?.sourceIds ?? [];

const DEFS: Def[] = [
  {
    key: "net-margin",
    unit: "percent",
    title: () => "純利益率",
    formula: (c) => {
      const r = latestOf(c)!;
      return `${r.netIncomeLabel} ÷ ${r.revenueLabel}`;
    },
    read: (c) => {
      const r = latestOf(c);
      return r && marginReadable(r) ? ratio(r.netIncome, r.revenue) : null;
    },
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "profit-margin",
    unit: "percent",
    title: (c) => `${profitLineKind(latestOf(c)?.profitLabel) ?? "利益"}率`,
    formula: (c) => {
      const r = latestOf(c)!;
      return `${r.profitLabel} ÷ ${r.revenueLabel}`;
    },
    // The line is read by meaning, not wording: a company printing 経常損失(△) belongs with the 経常利益
    // companies, and 経常利益 (J-GAAP) is never ranked beside 税引前利益 (IFRS, US GAAP) — different lines.
    read: (c) => {
      const r = latestOf(c);
      return r && profitLineKind(r.profitLabel) ? ratio(r.profit, r.revenue) : null;
    },
    narrow: (company) => {
      const kind = profitLineKind(latestOf(company)?.profitLabel);
      return kind ? (c) => profitLineKind(latestOf(c)?.profitLabel) === kind : null;
    },
    note: (company) => {
      const kind = profitLineKind(latestOf(company)?.profitLabel);
      return kind ? `${kind}を印字する会社だけで比べています` : null;
    },
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "equity-ratio",
    unit: "percent",
    title: () => "自己資本比率",
    formula: (c) => {
      const r = latestOf(c)!;
      return `${r.netAssetsLabel ?? "純資産"} ÷ ${r.totalAssetsLabel ?? "総資産"}`;
    },
    read: (c) => {
      const r = latestOf(c);
      return r ? ratio(r.netAssets, r.totalAssets) : null;
    },
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "asset-turnover",
    unit: "times",
    title: () => "総資産回転率",
    formula: (c) => {
      const r = latestOf(c)!;
      return `${r.revenueLabel} ÷ ${r.totalAssetsLabel ?? "総資産"}`;
    },
    read: (c) => {
      const r = latestOf(c);
      return r ? ratio(r.revenue, r.totalAssets) : null;
    },
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "revenue-per-employee",
    unit: "yen-per-person",
    title: () => "従業員1人あたり売上高",
    formula: (c) => `${latestOf(c)!.revenueLabel} ÷ 従業員数（連結）`,
    read: (c) => {
      const r = latestOf(c);
      return r ? ratio(r.revenue, r.employees) : null;
    },
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "net-income-per-employee",
    unit: "yen-per-person",
    title: () => "従業員1人あたり純利益",
    formula: (c) => `${latestOf(c)!.netIncomeLabel} ÷ 従業員数（連結）`,
    read: (c) => {
      const r = latestOf(c);
      return r && r.employees !== null && r.employees > 0 && r.netIncome !== null ? r.netIncome / r.employees : null;
    },
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "overseas-ratio",
    unit: "percent",
    title: () => "海外売上高比率",
    formula: (c) => {
      const regional = c.regionalRevenue!;
      const domestic = regional.items.find((i) => i.domestic)!;
      return `${domestic.region}以外の${regional.label} ÷ 地域別の${regional.label}の合計`;
    },
    read: overseasOf,
    fiscalYear: (c) => c.regionalRevenue?.fiscalYear ?? null,
    sourceIds: (c) => c.regionalRevenue?.sourceIds ?? [],
  },
  {
    key: "revenue-growth-1y",
    unit: "percent-change",
    title: () => "売上高の前期比",
    formula: (c) => `最新期の${latestOf(c)!.revenueLabel} ÷ 前期の${latestOf(c)!.revenueLabel} − 1`,
    read: (c) => changeOf(c, (r) => r.revenue),
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "net-income-growth-1y",
    unit: "percent-change",
    title: () => "純利益の前期比",
    formula: (c) => `最新期の${latestOf(c)!.netIncomeLabel} ÷ 前期の${latestOf(c)!.netIncomeLabel} − 1`,
    read: (c) => changeOf(c, (r) => r.netIncome),
    fiscalYear: latestYear,
    sourceIds: latestSources,
  },
  {
    key: "revenue-growth-5y",
    unit: "percent-change",
    title: () => "売上高の5期の伸び",
    formula: () => "最新期の売上高 ÷ 5期前の売上高 − 1",
    read: (c) => {
      const growth = revenueGrowth5y(c);
      return growth === null ? null : growth - 1;
    },
    fiscalYear: latestYear,
    sourceIds: (c) => {
      const records = byPeriod(c.financials);
      return [...new Set([...(records.at(-5)?.sourceIds ?? []), ...(records.at(-1)?.sourceIds ?? [])])];
    },
  },
  ...STATEMENT_METRICS.map((m) => ({ ...m, read: remember(m.read) })).map((m): Def => ({
    key: m.key,
    group: m.group,
    positioned: m.positioned,
    unit: m.unit,
    title: () => m.title,
    formula: () => m.formula,
    read: (c) => m.read(c)?.value ?? null,
    fiscalYear: (c) => m.read(c)?.fiscalYear ?? null,
    sourceIds: (c) => m.read(c)?.sourceIds ?? [],
    ...(m.sameStandard
      ? {
          narrow: (company: Company) => {
            const standard = latestOf(company)?.accountingStandard;
            return (c: Company) => latestOf(c)?.accountingStandard === standard;
          },
          note: () => "会計基準が同じ会社だけで比べています",
        }
      : {}),
  })),
];

/**
 * The company's computed metrics with their industry positions. `companies` is the released population (the
 * repository's list); the industry is the company's primary one, the same roster 業界比較 (JCE-043) uses.
 */
export function reportMetrics(company: Company, companies: Company[]): ReportMetrics {
  const industryId = primaryIndustry(company);
  const members = industryId ? companies.filter((c) => primaryIndustry(c) === industryId) : [];
  if (industryId && !members.some((c) => c.id === company.id)) members.push(company);
  // Peers whose latest year is far from this company's would compare different times; they stay out of the
  // distributions (all-company audit, 2026-11-19: the oldest gap was 4.25 years).
  const ownEnd = latestOf(company)?.periodEnd;
  const comparable =
    ownEnd === undefined
      ? members
      : members.filter((c) => {
          const end = latestOf(c)?.periodEnd;
          return end !== undefined && Math.abs(Date.parse(end) - Date.parse(ownEnd)) <= PEER_WINDOW_DAYS * 86_400_000;
        });

  const metrics: ReportMetric[] = [];
  for (const def of DEFS) {
    const value = def.read(company);
    const fiscalYear = def.fiscalYear(company);
    if (value === null || fiscalYear === null) continue;
    const keep = def.narrow?.(company) ?? null;
    const peers = keep ? comparable.filter(keep) : comparable;
    const positioned = def.positioned ?? true;
    const values = positioned ? peers.map((c) => def.read(c)).filter((v): v is number => v !== null) : [];
    const industry = positioned ? industryPosition(value, values) : null;
    const note = def.note?.(company) ?? null;
    metrics.push({
      key: def.key,
      group: def.group ?? "basic",
      positioned,
      title: def.title(company),
      formula: def.formula(company),
      unit: def.unit,
      value,
      fiscalYear,
      sourceIds: def.sourceIds(company),
      industry,
      ...(note && industry ? { note } : {}),
    });
  }
  return {
    industryId,
    industryName: industryId ? INDUSTRY_LABELS[industryId].name : null,
    industryMembers: members.length,
    comparableMembers: comparable.length,
    metrics,
  };
}

/**
 * The named-company side-by-side table (report stage 2, candidate 1; decision number candidate
 * JCE-310): companies of the same primary industry whose latest printed revenue
 * is closest to this company's, shown by name beside the same computed metrics the chapter above
 * uses. The frame is factual — same classification, close revenue scale — and the table never
 * calls them competitors: same classification does not mean the companies compete, and the
 * selection criteria are printed beside the table so the reader can see exactly why these names
 * are here. A metric column appears only when every row can compute it (the all-values rule the
 * comparison modes already keep), so no cell is ever a blank dressed as a comparison.
 */

/** At most this many other companies beside this one: five rows in total. */
export const PEER_MAX = 4;
/** Below this many other companies there is no side-by-side to show; the table is absent whole. */
export const PEER_MIN = 2;
/**
 * A peer's latest revenue must sit within this multiple of this company's (and vice versa).
 * Without a bound, the "closest" company in a thin industry can be two orders of magnitude away
 * and "close in scale" would stop being a fact. Measured 2026-12-12 over the 3,702 released
 * companies with a primary industry and printed revenue: at 10x, 3,699 (99.9%) still have at
 * least two peers and 3,691 (99.7%) have the full four.
 */
export const PEER_REVENUE_RATIO_MAX = 10;

/** The metric columns the table may show, in reading order: a subset of the chapter's ten. */
const PEER_KEYS = [
  "net-margin",
  "profit-margin",
  "equity-ratio",
  "asset-turnover",
  "revenue-per-employee",
  "revenue-growth-1y",
] as const;

export type PeerColumn = { key: string; title: string; unit: MetricUnit };

export type PeerRow = {
  id: string;
  name: string;
  isSelf: boolean;
  /** Latest printed revenue (the filing's top line, whatever its label), yen. */
  revenue: number;
  revenueLabel: string;
  fiscalYear: string;
  /** The sources of the latest record, so the row's figures trace like any other on the site. */
  sourceIds: string[];
  /** Computed values by column key; every shown column has a value in every row. */
  values: Record<string, number>;
};

export type PeerTable = {
  industryName: string;
  columns: PeerColumn[];
  /** This company and its peers, largest latest revenue first. */
  rows: PeerRow[];
};

export function peerTable(company: Company, companies: Company[]): PeerTable | null {
  const industryId = primaryIndustry(company);
  const own = latestOf(company);
  if (!industryId || !own || own.revenue === null || own.revenue <= 0) return null;

  // The scan runs over every released company on every report page, so the latest record is
  // picked by a single pass rather than latestOf's sort.
  const latestFast = (c: Company): FinancialRecord | undefined =>
    c.financials.reduce<FinancialRecord | undefined>(
      (best, r) => (best === undefined || r.periodEnd > best.periodEnd ? r : best),
      undefined,
    );
  const peers = companies
    .filter((c) => c.id !== company.id && primaryIndustry(c) === industryId)
    .map((c) => ({ c, latest: latestFast(c) }))
    .filter(
      (p): p is { c: Company; latest: FinancialRecord } =>
        p.latest !== undefined &&
        p.latest.revenue !== null &&
        p.latest.revenue > 0 &&
        Math.abs(Date.parse(p.latest.periodEnd) - Date.parse(own.periodEnd)) <= PEER_WINDOW_DAYS * 86_400_000 &&
        p.latest.revenue / own.revenue! <= PEER_REVENUE_RATIO_MAX &&
        own.revenue! / p.latest.revenue <= PEER_REVENUE_RATIO_MAX,
    )
    // Closeness of scale is a ratio, so distance is measured on the log scale: half and double
    // are equally close. Ties break by id so the selection is deterministic.
    .sort(
      (a, b) =>
        Math.abs(Math.log(a.latest.revenue! / own.revenue!)) - Math.abs(Math.log(b.latest.revenue! / own.revenue!)) ||
        a.c.id.localeCompare(b.c.id),
    )
    .slice(0, PEER_MAX)
    .map((p) => p.c);
  if (peers.length < PEER_MIN) return null;

  const members = [company, ...peers];
  const columns: PeerColumn[] = [];
  const valuesByKey = new Map<string, Map<string, number>>();
  for (const key of PEER_KEYS) {
    const def = DEFS.find((d) => d.key === key)!;
    // The profit line is compared only within its own kind (経常利益 beside 経常利益, never
    // beside 税引前利益): a mixed set drops the column rather than mixing lines in one column.
    if (key === "profit-margin") {
      const kinds = new Set(members.map((c) => profitLineKind(latestOf(c)?.profitLabel)));
      if (kinds.size !== 1 || kinds.has(null)) continue;
    }
    const values = new Map<string, number>();
    for (const c of members) {
      const v = def.read(c);
      if (v === null) break;
      values.set(c.id, v);
    }
    if (values.size !== members.length) continue;
    columns.push({ key, title: def.title(company), unit: def.unit });
    valuesByKey.set(key, values);
  }
  // Revenue alone is not a comparison table; with fewer than three computed columns the
  // section stays absent rather than thin.
  if (columns.length < 3) return null;

  const rows: PeerRow[] = members
    .map((c) => {
      const latest = latestOf(c)!;
      return {
        id: c.id,
        name: c.name,
        isSelf: c.id === company.id,
        revenue: latest.revenue!,
        revenueLabel: latest.revenueLabel,
        fiscalYear: latest.fiscalYear,
        sourceIds: latest.sourceIds,
        values: Object.fromEntries(columns.map((col) => [col.key, valuesByKey.get(col.key)!.get(c.id)!])),
      };
    })
    .sort((a, b) => b.revenue - a.revenue || a.id.localeCompare(b.id));

  return { industryName: INDUSTRY_LABELS[industryId].name, columns, rows };
}
