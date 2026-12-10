import { describe, expect, it } from "vitest";
import { financialRows } from "../scripts/research/financial-rows.mjs";

/**
 * JCE-264: the two shapes held in the Step 4 proof. ヤマハ発動機 prints both
 * bases for the overlap year, with the IFRS top line tagged blank; クエスト's
 * oldest column prints only the balance sheet. Neither may produce a row the
 * gates then hold — a blank series must not claim the row, and a required
 * label must never be null.
 */

const series = (element: string, label: string, years: [string, number | null][]) => ({
  element,
  label,
  years: years.map(([fiscalYearEnd, yen]) => ({ fiscalYearEnd, yen })),
});

describe("financialRows (JCE-264)", () => {
  it("follows the basis that prints a value in the overlap year, not the blank one", () => {
    const figures = {
      revenue: [
        series("jpcrp_cor:RevenueIFRSSummaryOfBusinessResults", "売上収益", [
          ["2022-12-31", null],
          ["2023-12-31", 2414759000000],
        ]),
        series("jpcrp_cor:NetSalesSummaryOfBusinessResults", "売上高", [
          ["2022-12-31", 2248456000000],
          ["2023-12-31", 2414759000000],
        ]),
      ],
      profit: [series("OrdinaryIncomeLossSummaryOfBusinessResults", "経常利益", [["2022-12-31", 239293000000]])],
      netIncome: [
        series("jpcrp_cor:ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults", "親会社株主に帰属する当期純利益", [
          ["2022-12-31", 174439000000],
          ["2023-12-31", 160164000000],
        ]),
        series("jpcrp_cor:ProfitLossAttributableToOwnersOfParentIFRSSummaryOfBusinessResults", "親会社の所有者に帰属する当期利益", [
          ["2023-12-31", 158421000000],
        ]),
      ],
      totalAssets: [
        series("TotalAssetsSummaryOfBusinessResults", "総資産額", [["2022-12-31", 2183291000000]]),
        series("TotalAssetsIFRSSummaryOfBusinessResults", "資産合計", [
          ["2022-12-31", 2181499000000],
          ["2023-12-31", 2563561000000],
        ]),
      ],
      netAssets: [series("NetAssetsSummaryOfBusinessResults", "純資産額", [["2022-12-31", 1054298000000]])],
      employees: [series("NumberOfEmployees", "従業員数", [["2022-12-31", 52554]])],
      nonConsolidated: false,
    };
    const { financials } = financialRows(figures, { deiStandard: "ifrs", sourceId: "yuho-2025" });
    const y2022 = financials.find((r) => r.periodEnd === "2022-12-31");
    // The J-GAAP table is the one that prints 2022's top line, so the whole
    // row is J-GAAP — revenue present, labels and standard agreeing.
    expect(y2022.revenue).toBe(2248456000000);
    expect(y2022.revenueLabel).toBe("売上高");
    expect(y2022.totalAssets).toBe(2183291000000);
    expect(y2022.accountingStandard).toBe("jgaap");
    const y2023 = financials.find((r) => r.periodEnd === "2023-12-31");
    expect(y2023.revenueLabel).toBe("売上収益");
    expect(y2023.accountingStandard).toBe("ifrs");
  });

  it("keeps the printed label with a null value when the oldest column is balance-sheet only", () => {
    const figures = {
      revenue: [
        series("jpcrp_cor:NetSalesSummaryOfBusinessResults", "売上高", [
          ["2022-03-31", null],
          ["2023-03-31", 14201993000],
        ]),
      ],
      profit: [series("OrdinaryIncomeLossSummaryOfBusinessResults", "経常利益", [["2023-03-31", 1033500000]])],
      netIncome: [
        series("jpcrp_cor:ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults", "親会社株主に帰属する当期純利益", [
          ["2023-03-31", 690292000],
        ]),
      ],
      totalAssets: [
        series("TotalAssetsSummaryOfBusinessResults", "総資産額", [
          ["2022-03-31", 8257246000],
          ["2023-03-31", 9042101000],
        ]),
      ],
      netAssets: [
        series("NetAssetsSummaryOfBusinessResults", "純資産額", [
          ["2022-03-31", 5722946000],
          ["2023-03-31", 6265887000],
        ]),
      ],
      employees: [
        series("NumberOfEmployees", "従業員数", [
          ["2022-03-31", 920],
          ["2023-03-31", 940],
        ]),
      ],
      nonConsolidated: false,
    };
    const { financials } = financialRows(figures, { deiStandard: "jgaap", sourceId: "yuho-2026" });
    const y2022 = financials.find((r) => r.periodEnd === "2022-03-31");
    expect(y2022.revenue).toBeNull();
    expect(y2022.revenueLabel).toBe("売上高");
    expect(y2022.netIncome).toBeNull();
    // Schema-required text: never null, even when the series starts a year later.
    expect(y2022.netIncomeLabel).toBe("親会社株主に帰属する当期純利益");
    expect(y2022.totalAssets).toBe(8257246000);
  });
});
