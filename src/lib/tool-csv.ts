import type { CompareRow } from "@/lib/compare";
import { toCsv, toJson, type CsvCell } from "@/lib/csv";
import { oddPeriodNote } from "@/lib/fiscal-period";
import { figureOf, type FieldId, type ScreeningRow } from "@/lib/screening";
import { toXlsx, type Sheet } from "@/lib/xlsx";
import { isYen, MORE_FIELD_IDS, MORE_FIELDS, MORE_FIELDS_EN } from "@/lib/screening-more";

/**
 * The comparison and the screening result as a file (JCE-356): the rows on the screen and nothing more, made in the
 * browser. Every figure is the unrounded one the page holds, its unit and 計算値 in the column's name, and each row carries
 * the page it can be checked on. EDINET DB's quarterly figures are never in these rows (its terms do not cover export).
 * A screening result is cut at CSV_MAX_ROWS: the terms of use do not allow the listing to be copied as a whole.
 */
export const CSV_MAX_ROWS = 200;
const SITE = "https://kigyo-hyakka.com";

const SCREENING_COLUMNS: Record<FieldId, [ja: string, en: string]> = {
  revenue: ["売上高（円）", "Revenue (yen)"],
  growth5y: ["5期の売上高の伸び（倍・計算値）", "Five-year revenue growth (×, computed)"],
  growthStreak: ["連続増収（期・計算値）", "Consecutive years of revenue growth (computed)"],
  netMargin: ["純利益率（%・計算値）", "Net profit margin (%, computed)"],
  operatingMargin: ["営業利益率（%・計算値）", "Operating margin (%, computed)"],
  equityRatio: ["自己資本比率（%・計算値）", "Equity ratio (%, computed)"],
  operatingCashFlow: ["営業キャッシュ・フロー（円）", "Operating cash flow (yen)"],
  overseas: ["海外売上高比率（%・計算値）", "Overseas sales ratio (%, computed)"],
  employees: ["従業員数（人・連結）", "Employees (consolidated)"],
  salary: ["平均年間給与（円・提出会社）", "Average annual salary (yen, filing company)"],
  backlog: ["受注残高（円）", "Order backlog (yen)"],
  ...(Object.fromEntries(
    MORE_FIELD_IDS.map((id) => {
      const [ja, en] = [MORE_FIELDS[id], MORE_FIELDS_EN[id]];
      return [id, [`${ja.label}（${[isYen(id) ? "円" : ja.unit, "計算値"].filter(Boolean).join("・")}）`, `${en.label} (${[isYen(id) ? "yen" : en.unit, "computed"].filter(Boolean).join(", ")})`]];
    }),
  ) as Record<(typeof MORE_FIELD_IDS)[number], [string, string]>),
};

export type CsvText = {
  en: boolean;
  company: (id: string, name: string) => string;
  label: (ja: string) => string;
  f: (text: string) => string;
};

/** The fiscal year, with its length when it is not twelve months. */
const yearOf = (r: { fiscalYear: string | null; months?: number }, x: CsvText): string | null =>
  r.fiscalYear && (r.months === undefined ? x.f(r.fiscalYear) : x.f(`${r.fiscalYear}（${oddPeriodNote(r.months).ja}）`));

const heading = (x: CsvText, asOf: string): CsvCell[] => [
  x.en
    ? `Encyclopedia of Japanese Companies. Figures from annual securities reports (EDINET) and values computed from them, as listed on ${asOf}. Blank: no figure on this site.`
    : `日本企業百科事典。有価証券報告書（EDINET）の数値と、そこから計算した値。${asOf} 時点の掲載データ。空欄は、このサイトに数値がないもの。`,
];

export function screeningTable(rows: ScreeningRow[], fields: readonly FieldId[], names: Map<string, string>, asOf: string, x: CsvText): CsvCell[][] {
  const c = x.en ? 1 : 0;
  const top = fields.includes("revenue");
  return [
    heading(x, asOf),
    [
      ...[["企業", "Company"], ["業界", "Industries"], ["本社の都道府県", "Prefecture"], ["決算期", "Fiscal year"]].map((h) => h[c]),
      // A bank's 経常収益 is not a 売上高: its own name stands beside the figure, so a spreadsheet does not mix them.
      ...(top ? [["売上高でない場合の項目名", "Line name when not revenue"][c]] : []),
      ...fields.map((f) => SCREENING_COLUMNS[f][c]),
      ["ページ", "Page"][c],
    ],
    ...rows.slice(0, CSV_MAX_ROWS).map((r) => [
      x.company(r.id, r.name),
      r.industries.map((id) => names.get(id) ?? id).join(x.en ? "; " : "・"),
      r.prefecture && x.label(r.prefecture),
      yearOf(r, x),
      ...(top ? [r.topLine && x.label(r.topLine)] : []),
      ...fields.map((f) => figureOf(r, f)),
      `${SITE}/companies/${r.id}/`,
    ]),
  ];
}

/** One line per figure, one column per company, as on the page. `rows` arrive already in the reader's language. */
export function compareTable(companies: CompareRow[], rows: { label: string; note: string; values: (number | null)[] }[], asOf: string, x: CsvText): CsvCell[][] {
  return [
    heading(x, asOf),
    [x.en ? "Item" : "項目", x.en ? "Line name / computed" : "行名・計算値", ...companies.map((r) => x.company(r.id, r.name))],
    [x.en ? "Fiscal year" : "決算期", "", ...companies.map((r) => yearOf(r, x))],
    ...rows.map((r) => [r.label, r.note, ...r.values]),
    [x.en ? "Source" : "出典", "", ...companies.map((r) => r.source?.url)],
    [x.en ? "Page" : "ページ", "", ...companies.map((r) => `${SITE}/companies/${r.id}/`)],
  ];
}

export type TableFormat = "csv" | "json" | "xlsx";

/** Hands a file to the reader; nothing is sent anywhere. `more`: further sheets, which only Excel can hold. */
export function saveTable(name: string, format: TableFormat, table: CsvCell[][], more: Sheet[] = []) {
  const [body, type] =
    format === "csv" ? [toCsv(table), "text/csv;charset=utf-8"] as const
    : format === "json" ? [toJson(table), "application/json;charset=utf-8"] as const
    : [toXlsx([{ name, rows: table }, ...more]), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] as const;
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Tabs between cells: pasted into Excel or Sheets, each figure lands in its own cell. */
export const toTsv = (table: CsvCell[][]): string =>
  table.map((r) => r.map((v) => (v == null ? "" : typeof v === "string" ? v.replace(/[\t\r\n]+/g, " ").replace(/^(?=[=+\-@])/, "'") : String(v))).join("\t")).join("\n");
