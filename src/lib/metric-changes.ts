import type { FieldId } from "@/lib/screening";

/**
 * Every change to how a figure is computed since the definitions were first published (JCE-411). A figure's version is
 * one more than its changes. tests/metric-changes.test.ts keeps the formulas as last published and fails when one is
 * reworded or a figure added without its line here.
 */
export type MetricChange = { on: string; fields: FieldId[]; what: { ja: string; en: string } };

export const METRIC_CHANGES: MetricChange[] = [
  {
    on: "2026-12-25",
    fields: ["receivableDays", "inventoryDays", "cashCycle"],
    what: {
      ja: "中心になる行（売掛金など）を読めていない会社では計算しないことにした。貸借対照表の行と注記の内訳を二重に足していた会社も直した。計算式は同じ。",
      en: "No longer computed where the main line, such as accounts receivable, was not read. Companies whose balance-sheet line had been added to its own breakdown in the notes were corrected. The formula is the same.",
    },
  },
];

export const changesOf = (field: FieldId): MetricChange[] => METRIC_CHANGES.filter((c) => c.fields.includes(field));
export const versionOf = (field: FieldId): number => changesOf(field).length + 1;

/** The same for figures only the analysis report shows. */
export const REPORT_CHANGES: { on: string; name: { ja: string; en: string }; what: MetricChange["what"] }[] = [
  {
    on: "2026-12-25",
    name: { ja: "増分ROIC（分析レポート）", en: "Incremental ROIC (analysis report)" },
    what: {
      ja: "借入金と社債を、貸借対照表の行の合計ではなく、有報の借入金等明細表と社債明細表の合計から取ることにした。以前は、読めていない借入を0円として計算していた会社があった。両方の明細表を読めない会社では表示しない。",
      en: "Borrowings and bonds now come from the totals of the report’s own schedules, not from the balance-sheet lines added up. For some companies a loan that had not been read used to count as zero. It is not shown where the two schedules could not both be read.",
    },
  },
];
