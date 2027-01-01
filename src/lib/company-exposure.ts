import { companyMetrics } from "@/lib/company-metrics";
import { figureEn } from "@/lib/figure-en";
import { REGIONAL_ABSENCE } from "@/lib/regional-absence";
import { formatYen } from "@/lib/utils/format";
import type { Company } from "@/types/company";

type Text = { ja: string; en: string };
/** `filing`: the company's own securities report says it. `none`: this site does not hold it — never filled with an industry's figure. */
export type Exposure = { key: "overseas" | "debt"; label: Text; kind: "filing" | "none"; text: Text; detail?: Text };

/**
 * How far a company's own filing shows it touching exchange rates and interest rates (JCE-468): printed figures and their
 * plain ratio, with no estimate of what a move would do to its results.
 */
export function companyExposures(company: Company): Exposure[] {
  const ratio = companyMetrics(company)?.overseasSalesRatio ?? null;
  const absence = company.regionalRevenueAbsence && REGIONAL_ABSENCE[company.regionalRevenueAbsence.reason];
  const overseasLabel = { ja: "海外で売る割合", en: "Share sold overseas" };
  const overseas: Exposure = ratio
    ? {
        key: "overseas", label: overseasLabel, kind: "filing",
        text: { ja: `${ratio.percent.toFixed(1)}%（計算値・${ratio.fiscalYear}）`, en: `${ratio.percent.toFixed(1)}% (computed; ${figureEn(ratio.fiscalYear)})` },
        detail: { ja: ratio.formula, en: "Revenue outside Japan ÷ total of revenue by region" },
      }
    : absence && company.regionalRevenueAbsence!.reason !== "other-note"
      ? { key: "overseas", label: overseasLabel, kind: "filing", text: { ja: absence.ja, en: absence.en } }
      : { key: "overseas", label: overseasLabel, kind: "none", text: absence ? { ja: absence.ja, en: absence.en } : { ja: "地域別の売上を、このサイトではまだ登録していません。", en: "This site has not registered revenue by region yet." } };

  const d = company.interestBearingDebt;
  const debtLabel = { ja: "借入金と社債の残高", en: "Borrowings and bonds outstanding" };
  return [
    overseas,
    d
      ? {
          key: "debt", label: debtLabel, kind: "filing",
          text: { ja: `借入金等 ${formatYen(d.borrowings.closing)}・社債 ${formatYen(d.bonds.closing)}（${d.fiscalYear}末）`, en: `Borrowings ${figureEn(formatYen(d.borrowings.closing))}, bonds ${figureEn(formatYen(d.bonds.closing))} (end of ${figureEn(d.fiscalYear)})` },
          detail: { ja: "有価証券報告書の借入金等明細表と社債明細表の合計", en: "Totals of the filing’s schedules of borrowings and of bonds" },
        }
      : { key: "debt", label: debtLabel, kind: "none", text: { ja: "借入金等明細表と社債明細表の両方を読み取れた会社だけに出します。", en: "Shown only where both the schedule of borrowings and the schedule of bonds could be read." } },
  ];
}
