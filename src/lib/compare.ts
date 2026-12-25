/**
 * 見比べ (JCE-061): two or three companies side by side. No imports — the browser runs this, and src/lib/site.ts
 * must never reach client code (tests/client-imports.test.ts).
 *
 * Each figure is one the company page already shows: the latest year's revenue, net income and employees as printed
 * (with the filing's own labels), the two ratios of JCE-038, and 5期の売上高の伸び (JCE-041/043). A figure the filing
 * does not give is shown as 「データなし」, never as zero. Facts side by side only — no verdict, no "which to buy".
 */
import type { RegionalRevenueAbsence } from "@/types/company";

export type CompareRow = {
  id: string;
  name: string;
  industry: string | null;
  fiscalYear: string | null;
  /** Months the latest year covers, only when not twelve (fiscal-period.ts). */
  months?: number;
  revenue: number | null;
  revenueLabel: string | null;
  netIncome: number | null;
  netIncomeLabel: string | null;
  /** 純利益 ÷ 売上高, percent, same year. */
  netMargin: number | null;
  /** Latest ÷ the oldest of five years (×), and the years it spans. */
  growth5y: number | null;
  growthFrom: string | null;
  /** Overseas share of regional revenue, percent. */
  overseas: number | null;
  /** The filing's own reason for printing no regional revenue (JCE-351), shown instead of 「データなし」. */
  overseasAbsence?: RegionalRevenueAbsence["reason"];
  employees: number | null;
  // 就活生モード (JCE-260): 【従業員の状況】of the 提出会社 as printed, never the group's.
  /** 平均年間給与（提出会社）, yen as printed. */
  salary: number | null;
  /** 平均勤続年数（提出会社）: total years for the bar, and the filing's own years/months for the label. */
  tenure: number | null;
  tenureYears: number | null;
  tenureMonths: number | null;
  /** 平均年齢（提出会社）(JCE-261): total years for the bar, the filing's own years/months for the label. */
  age: number | null;
  ageYears: number | null;
  ageMonths: number | null;
  /** 管理職に占める女性労働者の割合（提出会社）, percent as printed. */
  femaleManagerRatio: number | null;
  /** 男性労働者の育児休業取得率（提出会社）, percent as printed; the statutory basis differs by company. */
  maleChildcareLeaveRatio: number | null;
  /** 労働者の男女の賃金の差異（提出会社・全労働者）: women's average wage as a percent of men's, as printed. */
  genderWageGapRatio: number | null;
  /** 従業員数（提出会社）as printed. */
  parentEmployees: number | null;
  /** 提出会社の従業員 ÷ 連結の従業員, percent. Computed, formula stated on the page. */
  parentRatio: number | null;
  /** 売上高 ÷ 従業員数（連結）and 純利益 ÷ 従業員数（連結）, yen. Computed. */
  revenuePerEmployee: number | null;
  netIncomePerEmployee: number | null;
  // 投資家モード (JCE-260): the detailed statements of the latest year only — a statement of an older
  // year is never mixed into the latest year's row.
  /** 営業利益 as the income statement prints it, with the filer's own label. */
  operatingIncome: number | null;
  operatingIncomeLabel: string | null;
  /** 営業利益 ÷ 売上高, percent, same year. Computed. */
  operatingMargin: number | null;
  /** 営業キャッシュフロー as printed. */
  operatingCashFlow: number | null;
  /** 営業CF ＋ 投資CF. Computed from the two printed totals. */
  freeCashFlow: number | null;
  /** 純資産 ÷ 総資産, percent, same year. Computed; the net-assets label is the filer's own. */
  equityRatio: number | null;
  netAssetsLabel: string | null;
  /** 1株当たり配当額（提出会社）, yen as printed (JCE-066). Never a yield. */
  dividendPerShare: number | null;
  /** 研究開発費 ÷ 売上高（同じ期）, percent (JCE-307, the analysis layer's JCE-110 definition). Computed. */
  rdRatio: number | null;
  /** The filing the latest year's figures come from. */
  source: { title: string; url: string } | null;
};

/** The three readings of the same comparison (JCE-260): one screen, the figures re-ordered by purpose. */
export type CompareMode = "general" | "job" | "investor";

export type CompareMetricKey =
  | "revenue"
  | "netIncome"
  | "netMargin"
  | "growth5y"
  | "employees"
  | "overseas"
  | "salary"
  | "age"
  | "tenure"
  | "femaleManagerRatio"
  | "maleChildcareLeaveRatio"
  | "genderWageGapRatio"
  | "parentEmployees"
  | "parentRatio"
  | "revenuePerEmployee"
  | "netIncomePerEmployee"
  | "operatingIncome"
  | "operatingMargin"
  | "operatingCashFlow"
  | "freeCashFlow"
  | "equityRatio"
  | "dividendPerShare"
  | "rdRatio";

const MODE_METRICS: Record<CompareMode, CompareMetricKey[]> = {
  general: ["revenue", "netIncome", "netMargin", "growth5y", "employees", "overseas"],
  // 給与→勤続→提出会社／連結の従業員数→割合→1人あたり: scale paired with what it means for one person.
  // 給与→平均年齢→勤続のセットのあと、人的資本開示の各比率（JCE-261）を置く。
  job: ["salary", "age", "tenure", "femaleManagerRatio", "maleChildcareLeaveRatio", "genderWageGapRatio", "parentEmployees", "employees", "parentRatio", "revenuePerEmployee", "netIncomePerEmployee", "revenue", "netMargin", "rdRatio"],
  // 売上高→営業利益→営業利益率→純利益→純利益率→営業CF→フリーCF→自己資本比率→1株配当.
  investor: ["revenue", "operatingIncome", "operatingMargin", "netIncome", "netMargin", "operatingCashFlow", "freeCashFlow", "equityRatio", "dividendPerShare"],
};

/**
 * The rows one mode shows for these companies (JCE-260). 営業利益・営業CF and their derivatives
 * （営業利益率・フリーCF) come from the detailed statements, registered for about six in ten companies:
 * by the operator's decision they are shown only when every compared company has the figure, and the
 * whole row is left out otherwise — never a 「データなし」 cell that reads as the company's own gap.
 */
const ALL_PRESENT_ONLY: ReadonlySet<CompareMetricKey> = new Set([
  "operatingIncome",
  "operatingMargin",
  "operatingCashFlow",
  "freeCashFlow",
  // JCE-261: 平均年齢・人的資本開示の各比率も、印字の無い会社があるときは行ごと出さない
  // （「データなし」のセルを開示不足と誤読させない。人的資本開示は対象会社が限られる）。
  "age",
  "femaleManagerRatio",
  "maleChildcareLeaveRatio",
  "genderWageGapRatio",
  // JCE-307: 研究開発費率も、印字の無い会社があるときは行ごと出さない
  // （資格・語学の観点の指標。示していないことは、研究をしていないことを意味しない）。
  "rdRatio",
]);

export function visibleCompareMetrics(mode: CompareMode, rows: CompareRow[]): CompareMetricKey[] {
  return MODE_METRICS[mode].filter((key) => !ALL_PRESENT_ONLY.has(key) || rows.every((r) => r[key] !== null));
}

export type CompareIndex = { asOf: string; rows: CompareRow[] };

/** The light index the tool opens with: enough to search and to suggest peers, a fraction of the full rows. */
export type CompareLightRow = Pick<CompareRow, "id" | "name" | "industry" | "revenue">;
export type CompareLightIndex = { asOf: string; rows: CompareLightRow[] };

/** One shard of the full rows, holding every company whose id hashes to it. */
export type CompareShard = { asOf: string; rows: CompareRow[] };

/**
 * The full index is split into this many shards (JCE-149): the tool downloads only the shards holding the
 * companies being compared — two or three companies live in at most three shards — instead of every
 * company's row before anything can be shown. The hash is a plain string hash, identical on the server
 * that builds the shards and in the browser that asks for them; it must never change casually, or a shard
 * would silently hold the wrong companies (tests pin the distribution).
 */
export const COMPARE_SHARDS = 8;

export function compareShardOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % COMPARE_SHARDS;
}

/**
 * How many companies a reader can line up: before and after the free e-mail registration (operator decision
 * 2026-12-25, JCE-391). Registering is free, so the plan adds nothing here; a plan holder gets the registered number.
 */
export const COMPARE_LIMITS = { guest: 2, registered: 5 } as const;
export const COMPARE_MAX = COMPARE_LIMITS.registered;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** `?ids=a,b,c` → the distinct well-formed ids, in order, at most COMPARE_MAX. Unknown ids are dropped by the page. */
export function parseIds(param: string | null): string[] {
  if (!param) return [];
  const ids: string[] = [];
  for (const raw of param.split(",")) {
    const id = raw.trim();
    if (ID.test(id) && !ids.includes(id)) ids.push(id);
    if (ids.length === COMPARE_MAX) break;
  }
  return ids;
}

export const compareHref = (ids: string[]) => (ids.length > 0 ? `/compare?ids=${ids.join(",")}` : "/compare");

/**
 * Bar widths for one figure across the companies, as a share of the largest absolute value. A loss is drawn the same
 * length as a profit of the same size and marked by the page; a missing figure has no bar.
 */
export function barShares(values: (number | null)[]): (number | null)[] {
  const max = Math.max(0, ...values.filter((v): v is number => v !== null).map(Math.abs));
  return values.map((v) => (v === null ? null : max === 0 ? 0 : Math.abs(v) / max));
}
