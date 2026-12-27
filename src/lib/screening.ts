/**
 * Financial screening (JCE-060): the conditions and their rules. Nothing but its own field list and the formula reader is imported — the browser runs this, and
 * src/lib/site.ts must never reach client code (tests/client-imports.test.ts).
 *
 * Every figure is one the entries already print or one the site already computes from printed figures: latest
 * revenue and employees as printed, 純利益率 and 海外売上高比率 (JCE-038), 5期の売上高の伸び (latest ÷ five years
 * earlier, JCE-041/043). Nothing new is estimated. A company without the figure a condition asks about is left out of
 * that result and counted as 「データなし」 — never treated as zero or as passing.
 *
 * JCE-344 adds conditions with the reader's own numbers over every figure below, joined by AND or OR and each
 * reversible by NOT. They are judged in three values (met / not met / cannot be said), so a missing figure passes
 * neither a condition nor its NOT. A financial company's top line (経常収益, 保険料等収入 …) is not a 売上高: it is
 * shown under its own name and never compared or ranked as one.
 */
import { MORE_FIELD_IDS, MORE_FIELDS, MORE_FIELDS_EN, type MoreFieldId } from "@/lib/screening-more";
import { evaluate, parseFormula } from "@/lib/formula";
import type { RegionalRevenueAbsence } from "@/types/company";

export type ScreeningRow = {
  id: string;
  name: string;
  /** Industry ids, the primary first. */
  industries: string[];
  prefecture: string | null;
  fiscalYear: string | null;
  /** Months the latest year covers, only when not twelve (fiscal-period.ts). */
  months?: number;
  /** Latest printed revenue, yen. */
  revenue: number | null;
  /** Latest ÷ five years earlier (×). */
  growth5y: number | null;
  /** 純利益 ÷ 売上高, percent. */
  netMargin: number | null;
  /** Overseas share of regional revenue, percent. */
  overseas: number | null;
  overseasAbsence?: RegionalRevenueAbsence["reason"];
  employees: number | null;
  /** The filing's own name for the top line, only when it is not a 売上高; null otherwise. */
  topLine: string | null;
  /** 営業利益 ÷ 売上高, percent (company-metrics, JCE-260's definition). */
  operatingMargin: number | null;
  /** 純資産 ÷ 総資産, percent (same). */
  equityRatio: number | null;
  /** 営業活動によるキャッシュ・フロー of the latest year, yen. */
  operatingCashFlow: number | null;
  /** Years in a row, back from the latest, that the top line rose on one basis (screening-index.ts). */
  growthStreak: number | null;
  /** 平均年間給与 of the 提出会社, yen. */
  salary: number | null;
  /** 受注残高 at the year-end, yen: the printed total, or the only row (JCE-370). */
  backlog: number | null;
  /** The day the report of the latest year was filed (JCE-441). */
  filed?: string;
  /** The latest year rests on a 訂正有価証券報告書. */
  amended?: true;
  /** Why a figure is null, where the entry says so; a null without a reason here is one this site has not got. */
  why?: Partial<Record<FieldId, "absent" | "na">>;
  /** The statement figures (JCE-393), put in by `withMore` in the browser; the file keeps them in columns. */
  more?: Partial<Record<MoreFieldId, number>>;
};

export type ScreeningIndex = {
  asOf: string;
  industries: { id: string; name: string }[];
  rows: ScreeningRow[];
  /** JCE-393: one column per statement figure, in the order of `rows`. */
  more?: Record<MoreFieldId, (number | null)[]>;
};

/** Gives each row its statement figures; a figure that could not be computed is simply not there. */
export function withMore(index: ScreeningIndex): ScreeningIndex {
  const columns = index.more;
  if (!columns) return index;
  return { ...index, rows: index.rows.map((r, i) => ({ ...r, more: Object.fromEntries(MORE_FIELD_IDS.flatMap((id) => { const v = columns[id]?.[i]; return v == null ? [] : [[id, v]]; })) })) };
}

export const REVENUE_BANDS = [
  { id: "1-cho", name: "1兆円以上", nameEn: "¥1 trillion or more", min: 1e12, max: Infinity },
  { id: "1000-oku", name: "1,000億〜1兆円", nameEn: "¥100 billion to ¥1 trillion", min: 1e11, max: 1e12 },
  { id: "100-oku", name: "100億〜1,000億円", nameEn: "¥10 billion to ¥100 billion", min: 1e10, max: 1e11 },
  { id: "under-100-oku", name: "100億円未満", nameEn: "Under ¥10 billion", min: -Infinity, max: 1e10 },
] as const;

export type Conditions = {
  industries: string[];
  prefecture: string | null;
  revenueBand: string | null;
  growthMin: number | null;
  marginMin: number | null;
  overseasMin: number | null;
  employeesMin: number | null;
  /** JCE-344. Absent in conditions saved before it, which read as none. */
  rules?: Rule[];
  /** How the rules join each other; the choices above always apply as well. */
  join?: "all" | "any";
  /** Filed on this day or later (JCE-441). */
  filedSince?: string | null;
  /** Only companies whose latest year rests on a corrected report. */
  amended?: boolean;
};

/**
 * `of: "industry"`: the value is a place, not a figure — the share (0–100) of the companies with the same main industry
 * that are at or below this one. `formula`: the reader's own arithmetic, `field` being its first figure (JCE-441).
 */
export type Rule = { field: FieldId; op: "gte" | "lte"; value: number; not?: boolean; of?: "industry"; formula?: string };
export const MAX_RULES = 10;

export const EMPTY_CONDITIONS: Conditions = {
  industries: [],
  prefecture: null,
  revenueBand: null,
  growthMin: null,
  marginMin: null,
  overseasMin: null,
  employeesMin: null,
};

/** The figures a reader can put a number on, sort by or show (JCE-344). `scale`: what one unit of the input is in the stored figure. */
const BASE_FIELD_IDS = ["revenue", "growth5y", "growthStreak", "netMargin", "operatingMargin", "equityRatio", "operatingCashFlow", "overseas", "employees", "salary", "backlog"] as const;
type BaseFieldId = (typeof BASE_FIELD_IDS)[number];
export type FieldId = BaseFieldId | MoreFieldId;
export const FIELD_IDS: readonly FieldId[] = [...BASE_FIELD_IDS, ...MORE_FIELD_IDS];
export const isMore = (field: FieldId): field is MoreFieldId => field in MORE_FIELDS;

/** The figure as the row holds it, under whatever name its line has. */
export const figureOf = (row: ScreeningRow, field: FieldId): number | null => (isMore(field) ? (row.more?.[field] ?? null) : row[field]);
type FieldText = { label: string; short: string; unit: string; scale: number; missing: string; formula?: string };
export const FIELDS: Record<FieldId, FieldText> = {
  revenue: { label: "売上高", short: "売上高", unit: "億円", scale: 1e8, missing: "売上高の行がない（銀行・保険などの経常収益・保険料等収入は売上高として扱わない）か、最新期の数値が未登録" },
  growth5y: { label: "5期の売上高の伸び", short: "5期の伸び", unit: "倍", scale: 1, missing: "5期分の数値がそろっていない", formula: "最新期の売上高 ÷ 5期前の売上高" },
  growthStreak: { label: "連続増収", short: "連続増収", unit: "期", scale: 1, missing: "同じ基準で比べられる前の期がない", formula: "最新期から数えて、同じ基準で前の期を上回った期の数" },
  netMargin: { label: "純利益率", short: "純利益率", unit: "%", scale: 1, missing: "最新期の売上高か純利益が未登録", formula: "純利益 ÷ 売上高" },
  operatingMargin: { label: "営業利益率", short: "営業利益率", unit: "%", scale: 1, missing: "最新期の財務諸表が未登録か、営業利益の行がない", formula: "営業利益 ÷ 売上高" },
  equityRatio: { label: "自己資本比率（純資産 ÷ 総資産）", short: "自己資本比率", unit: "%", scale: 1, missing: "最新期の純資産か総資産が未登録", formula: "純資産 ÷ 総資産" },
  operatingCashFlow: { label: "営業キャッシュ・フロー", short: "営業CF", unit: "億円", scale: 1e8, missing: "最新期のキャッシュ・フロー計算書が未登録" },
  overseas: { label: "海外売上高比率", short: "海外", unit: "%", scale: 1, missing: "有価証券報告書が地域別の売上の記載を省略しているか、このサイトに未登録", formula: "国内以外の地域の売上 ÷ 地域別の売上の合計" },
  employees: { label: "従業員数（連結）", short: "従業員", unit: "人", scale: 1, missing: "最新期の従業員数が未登録" },
  salary: { label: "平均年間給与（提出会社）", short: "平均年間給与", unit: "万円", scale: 1e4, missing: "平均年間給与が未登録" },
  backlog: { label: "受注残高", short: "受注残高", unit: "億円", scale: 1e8, missing: "有価証券報告書に受注残高の記載がないか、表を読み取れていない" },
  ...MORE_FIELDS,
};

/** The same in English (JCE-355), with the units an English reader types in; a rule stores the plain figure, so both read it alike. */
export const FIELDS_EN: Record<FieldId, FieldText> = {
  revenue: { label: "Revenue", short: "Revenue", unit: "¥ billion", scale: 1e9, missing: "The filing has no sales line (ordinary revenue of banks and insurers is not treated as sales), or the latest year's figure is not registered" },
  growth5y: { label: "Five-year revenue growth", short: "5-year growth", unit: "×", scale: 1, missing: "Figures for all five years are not available", formula: "latest year's revenue ÷ revenue at the start of the five years" },
  growthStreak: { label: "Consecutive years of revenue growth", short: "Growth streak", unit: "years", scale: 1, missing: "No earlier year on the same basis to compare with", formula: "years counted back from the latest in which revenue exceeded the year before on the same basis" },
  netMargin: { label: "Net profit margin", short: "Net margin", unit: "%", scale: 1, missing: "The latest year's revenue or net income is not registered", formula: "net income ÷ revenue" },
  operatingMargin: { label: "Operating margin", short: "Operating margin", unit: "%", scale: 1, missing: "The latest year's financial statements are not registered, or have no operating income line", formula: "operating income ÷ revenue" },
  equityRatio: { label: "Equity ratio (net assets ÷ total assets)", short: "Equity ratio", unit: "%", scale: 1, missing: "The latest year's net assets or total assets are not registered", formula: "net assets ÷ total assets" },
  operatingCashFlow: { label: "Operating cash flow", short: "Operating CF", unit: "¥ billion", scale: 1e9, missing: "The latest year's cash flow statement is not registered" },
  overseas: { label: "Overseas sales ratio", short: "Overseas", unit: "%", scale: 1, missing: "The annual securities report omits revenue by region, or it is not registered on this site", formula: "revenue from regions other than Japan ÷ total revenue by region" },
  employees: { label: "Employees (consolidated)", short: "Employees", unit: "people", scale: 1, missing: "The latest year's number of employees is not registered" },
  salary: { label: "Average annual salary (filing company)", short: "Average salary", unit: "¥ million", scale: 1e6, missing: "The average annual salary is not registered" },
  backlog: { label: "Order backlog", short: "Backlog", unit: "¥ billion", scale: 1e9, missing: "The filing states no order backlog, or its table could not be read" },
  ...MORE_FIELDS_EN,
};

/** What a condition or the order may read: a top line that is not a 売上高 is no 売上高 figure. */
export function valueOf(row: ScreeningRow, field: FieldId): number | null {
  return field === "revenue" && row.topLine !== null ? null : figureOf(row, field);
}

export type SortKey = FieldId;
export type SortDirection = "desc" | "asc";

/** The figure each numeric condition reads; a company without it cannot be said to meet the condition. */
const NEEDS: { key: keyof Conditions; field: FieldId }[] = [
  { key: "revenueBand", field: "revenue" },
  { key: "growthMin", field: "growth5y" },
  { key: "marginMin", field: "netMargin" },
  { key: "overseasMin", field: "overseas" },
  { key: "employeesMin", field: "employees" },
];

/** true / false, or null when the figure is missing: NOT of an unknown is still unknown. */
function judge(row: ScreeningRow, rule: Rule, read: (row: ScreeningRow) => number | null): boolean | null {
  const value = read(row);
  if (value === null) return null;
  const met = rule.op === "gte" ? value >= rule.value : value <= rule.value;
  return rule.not ? !met : met;
}

/** Fewer companies than this do not make a distribution to stand in: the place is then unknown, like a missing figure. */
export const MIN_INDUSTRY = 20;

/** What a rule compares with its number: the figure, the reader's formula, or either one's place in the industry. */
export function readerOf(rule: Rule, rows: ScreeningRow[]): (row: ScreeningRow) => number | null {
  const parsed = rule.formula === undefined ? null : parseFormula(rule.formula);
  const figure = (row: ScreeningRow) => (parsed === null ? valueOf(row, rule.field) : parsed.ok ? evaluate(parsed.node, row) : null);
  if (rule.of !== "industry") return figure;
  const groups = new Map<string, number[]>();
  for (const row of rows) {
    const [value, industry] = [figure(row), row.industries[0]];
    if (value !== null && industry) groups.set(industry, [...(groups.get(industry) ?? []), value]);
  }
  for (const values of groups.values()) values.sort((a, b) => a - b);
  return (row) => {
    const [value, values] = [figure(row), groups.get(row.industries[0] ?? "")];
    if (value === null || !values || values.length < MIN_INDUSTRY) return null;
    let [low, high] = [0, values.length];
    while (low < high) { const mid = (low + high) >> 1; if (values[mid]! <= value) low = mid + 1; else high = mid; }
    return (low / values.length) * 100;
  };
}

/** The figure to name when a rule cannot be judged: the first of the formula's figures this company lacks. */
function lacking(row: ScreeningRow, rule: Rule): FieldId {
  const parsed = rule.formula === undefined ? null : parseFormula(rule.formula);
  return (parsed?.ok ? parsed.fields.find((f) => valueOf(row, f) === null) : undefined) ?? rule.field;
}

/** 記載なし (the filing was read and does not state it), 対象外 (its format has no such line), 未取得 (this site has not got it). */
/** 計算できない: a statement figure whose lines are not all printed, or that has no comparable year before it. */
export type Reason = "absent" | "na" | "gap" | "uncomputed";
export const reasonOf = (row: ScreeningRow, field: FieldId): Reason => row.why?.[field] ?? (isMore(field) ? "uncomputed" : "gap");

export type ScreeningResult = { matches: ScreeningRow[]; withoutData: number; missing: Partial<Record<FieldId, Partial<Record<Reason, number>>>> };

export function applyConditions(rows: ScreeningRow[], c: Conditions): ScreeningResult {
  const band = REVENUE_BANDS.find((b) => b.id === c.revenueBand) ?? null;
  const active = NEEDS.filter(({ key }) => c[key] !== null).map(({ field }) => field);
  const rules = c.rules ?? [];
  const readers = rules.map((rule) => readerOf(rule, rows));
  const missing: ScreeningResult["missing"] = {};
  let withoutData = 0;
  const leaveOut = (row: ScreeningRow, fields: FieldId[]) => {
    withoutData++;
    for (const field of new Set(fields)) {
      const count = (missing[field] ??= isMore(field) ? {} : { absent: 0, na: 0, gap: 0 });
      const reason = reasonOf(row, field);
      count[reason] = (count[reason] ?? 0) + 1;
    }
    return false;
  };
  const matches = rows.filter((r) => {
    if (c.industries.length > 0 && !r.industries.some((id) => c.industries.includes(id))) return false;
    if (c.prefecture !== null && r.prefecture !== c.prefecture) return false;
    if (c.amended && !r.amended) return false;
    if (c.filedSince && !(r.filed !== undefined && r.filed >= c.filedSince)) return false;
    const verdicts = rules.map((rule, i) => judge(r, rule, readers[i]!));
    const unknownRules = rules.filter((_, i) => verdicts[i] === null).map((rule) => lacking(r, rule));
    // OR is settled by one condition that is met; AND needs every one.
    const undecided = c.join === "any" ? !verdicts.includes(true) && unknownRules.length > 0 : unknownRules.length > 0;
    const gaps = [...active.filter((field) => valueOf(r, field) === null), ...(undecided ? unknownRules : [])];
    if (gaps.length > 0) return leaveOut(r, gaps);
    if (band && !(r.revenue! >= band.min && r.revenue! < band.max)) return false;
    if (c.growthMin !== null && !(r.growth5y! >= c.growthMin)) return false;
    if (c.marginMin !== null && !(r.netMargin! >= c.marginMin)) return false;
    if (c.overseasMin !== null && !(r.overseas! >= c.overseasMin)) return false;
    if (c.employeesMin !== null && !(r.employees! >= c.employeesMin)) return false;
    if (rules.length > 0) return c.join === "any" ? verdicts.includes(true) : verdicts.every((v) => v === true);
    return true;
  });
  return { matches, withoutData, missing };
}

/** The figures a rule rests on: one, or every one its formula names. */
export function fieldsIn(rule: Rule): FieldId[] {
  const parsed = rule.formula === undefined ? null : parseFormula(rule.formula);
  return parsed?.ok ? parsed.fields : [rule.field];
}

/**
 * What each condition costs (JCE-398): the number of companies left when that one alone is taken off. A reader with no
 * result sees which condition emptied it instead of guessing. `rule` is its place in the list.
 */
export type Relaxed = { key: "industries" | "prefecture" | "revenueBand" | "growthMin" | "marginMin" | "overseasMin" | "employeesMin" | "filedSince" | "amended" | "rule"; rule?: number; without: Conditions; count: number };
export function relaxed(rows: ScreeningRow[], c: Conditions): Relaxed[] {
  const keys = (["industries", "prefecture", "revenueBand", "growthMin", "marginMin", "overseasMin", "employeesMin", "filedSince", "amended"] as const).filter((key) => (key === "industries" ? c.industries.length > 0 : key === "amended" ? c.amended === true : (c[key] ?? null) !== null));
  const options: Omit<Relaxed, "count">[] = [
    ...keys.map((key) => ({ key, without: { ...c, [key]: EMPTY_CONDITIONS[key] } })),
    // Under OR, taking a rule off narrows the result, except when it is the only one.
    ...(c.join === "any" && (c.rules?.length ?? 0) > 1 ? [] : (c.rules ?? []).map((_, i) => ({ key: "rule" as const, rule: i, without: { ...c, rules: c.rules!.filter((__, j) => j !== i) } }))),
  ];
  return options.map((o) => ({ ...o, count: applyConditions(rows, o.without).matches.length })).sort((a, b) => b.count - a.count);
}

/** By the figure, in either direction; a company without it goes last both ways, then by name, so the order is stable. */
export function sortRows(rows: ScreeningRow[], key: SortKey, direction: SortDirection = "desc"): ScreeningRow[] {
  const sign = direction === "desc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = valueOf(a, key);
    const y = valueOf(b, key);
    if (x === null && y === null) return a.name.localeCompare(b.name, "ja");
    if (x === null) return 1;
    if (y === null) return -1;
    return sign * (y - x) || a.name.localeCompare(b.name, "ja");
  });
}

/** How many companies have each figure — the coverage the picker prints beside it. */
export function coverage(rows: ScreeningRow[]): Record<FieldId, number> {
  return Object.fromEntries(FIELD_IDS.map((f) => [f, rows.filter((r) => valueOf(r, f) !== null).length])) as Record<FieldId, number>;
}

/** Saved conditions per browser: free, and with the YUGENQ premium plan (P2-1, JCE-064). A setting, not a rule. */
export const SAVED_CONDITIONS_LIMITS = { free: 3, premium: 20 } as const;

export function isConditions(value: unknown): value is Conditions {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const num = (x: unknown) => x === null || (typeof x === "number" && Number.isFinite(x));
  return (
    Array.isArray(v.industries) &&
    v.industries.every((x) => typeof x === "string") &&
    (v.prefecture === null || typeof v.prefecture === "string") &&
    (v.revenueBand === null || REVENUE_BANDS.some((b) => b.id === v.revenueBand)) &&
    num(v.growthMin) &&
    num(v.marginMin) &&
    num(v.overseasMin) &&
    num(v.employeesMin) &&
    (v.rules === undefined || (Array.isArray(v.rules) && v.rules.length <= MAX_RULES && v.rules.every(isRule))) &&
    (v.filedSince === undefined || v.filedSince === null || (typeof v.filedSince === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.filedSince))) &&
    (v.amended === undefined || typeof v.amended === "boolean") &&
    (v.join === undefined || v.join === "all" || v.join === "any")
  );
}

function isRule(value: unknown): value is Rule {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    FIELD_IDS.includes(v.field as FieldId) &&
    (v.op === "gte" || v.op === "lte") &&
    typeof v.value === "number" &&
    Number.isFinite(v.value) &&
    (v.not === undefined || typeof v.not === "boolean") &&
    (v.of === undefined || v.of === "industry") &&
    (v.formula === undefined || (typeof v.formula === "string" && v.formula.length <= 200 && parseFormula(v.formula).ok))
  );
}

/**
 * A link that opens the same conditions. They go in the #fragment, which browsers never send to a server, so sharing
 * keeps this page's promise that what a reader looks for stays on their device.
 */
export type SharedView = { c: Conditions; sort: SortKey; direction: SortDirection };

export function encodeView(view: SharedView): string {
  return `#q=${encodeURIComponent(JSON.stringify(view))}`;
}

export function decodeView(hash: string): SharedView | null {
  if (!hash.startsWith("#q=")) return null;
  try {
    const v = JSON.parse(decodeURIComponent(hash.slice(3))) as Partial<SharedView> | null;
    if (!v || !isConditions(v.c) || !FIELD_IDS.includes(v.sort as FieldId) || (v.direction !== "asc" && v.direction !== "desc")) return null;
    return { c: v.c, sort: v.sort as SortKey, direction: v.direction };
  } catch {
    return null; // a cut or edited link opens the page without conditions
  }
}

/**
 * Questions a reader can open with one press (JCE-393): ordinary conditions, so every one can be read, changed and
 * shared. Each names what the figures did, never what it means for the company.
 */
export const PRESETS: { id: string; name: string; nameEn: string; rules: Rule[]; sort: FieldId }[] = [
  { id: "sales-up-margin-down", name: "売上高が伸び、営業利益率が下がった", nameEn: "Revenue rose, operating margin fell", sort: "marginChange", rules: [{ field: "revenueChange", op: "gte", value: 0.1 }, { field: "marginChange", op: "lte", value: -0.1 }] },
  { id: "profit-up-cash-down", name: "営業利益が増え、営業CFが減った", nameEn: "Operating income rose, operating cash flow fell", sort: "operatingCashChange", rules: [{ field: "operatingIncomeChange", op: "gte", value: 0.1 }, { field: "operatingCashChange", op: "lte", value: -1 }] },
  { id: "research-and-acceleration", name: "研究開発費率が5%以上で、売上高の伸びが加速", nameEn: "R&D of 5% or more, with faster revenue growth", sort: "revenueAcceleration", rules: [{ field: "rdRatio", op: "gte", value: 5 }, { field: "revenueAcceleration", op: "gte", value: 0.1 }] },
  { id: "equity-rich-low-return", name: "自己資本比率が70%以上で、ROEが5%以下", nameEn: "Equity ratio of 70% or more, ROE of 5% or less", sort: "equityRatio", rules: [{ field: "equityRatio", op: "gte", value: 70 }, { field: "roe", op: "lte", value: 5 }] },
  { id: "growth-beyond-staff", name: "売上高の伸びが、従業員数の伸びを10ポイント以上上回る", nameEn: "Revenue grew 10 points or more faster than headcount", sort: "employeeGap", rules: [{ field: "employeeGap", op: "gte", value: 10 }] },
  { id: "capex-below-depreciation", name: "設備投資が減価償却費を下回る", nameEn: "Capital expenditure below depreciation", sort: "capexToDepreciation", rules: [{ field: "capexToDepreciation", op: "lte", value: 0.99 }] },
  { id: "receivables-ahead", name: "売上債権の伸びが、売上高の伸びを20ポイント以上上回る", nameEn: "Receivables grew 20 points or more faster than revenue", sort: "receivablesGap", rules: [{ field: "receivablesGap", op: "gte", value: 20 }] },
  { id: "inventory-ahead", name: "棚卸資産の伸びが、売上高の伸びを20ポイント以上上回る", nameEn: "Inventories grew 20 points or more faster than revenue", sort: "inventoryGap", rules: [{ field: "inventoryGap", op: "gte", value: 20 }] },
];
