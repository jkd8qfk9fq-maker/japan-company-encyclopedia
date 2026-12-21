import { describe, expect, it } from "vitest";
import {
  evaluateOverlap,
  extractCompany,
  itemsFrom,
  parseStatementRows,
} from "../scripts/research/statement-items.mjs";

/**
 * JCE-327（番号仮）: operating income, interest-bearing-debt components and
 * working-capital components are read from the statements only where the filing
 * column agrees with the registered record on the overlapping figures. Absence
 * is absence (never zero), components stay separate, and a disagreement between
 * two passing columns holds the period.
 */

const row = (element: string, ctx: string, label: string, value: string) => ({
  "要素ID": element,
  "コンテキストID": ctx,
  "単位": "円",
  "値": value,
  "項目名": label,
});

const rec = {
  fiscalYear: "2026年3月期",
  periodEnd: "2026-03-31",
  revenue: 100_000_000_000,
  revenueLabel: "売上高",
  profit: 8_000_000_000,
  profitLabel: "経常利益",
  netIncome: 5_000_000_000,
  netIncomeLabel: "親会社株主に帰属する当期純利益",
  totalAssets: 200_000_000_000,
  totalAssetsLabel: "総資産額",
  netAssets: 90_000_000_000,
  netAssetsLabel: "純資産額",
  accountingStandard: "jgaap",
};

const statementRows = (operatingIncome: string) => [
  row("jppfs_cor:NetSales", "CurrentYearDuration", "売上高", "100000000000"),
  row("jppfs_cor:OperatingIncome", "CurrentYearDuration", "営業利益又は営業損失（△）", operatingIncome),
  row("jppfs_cor:OrdinaryIncome", "CurrentYearDuration", "経常利益又は経常損失（△）", "8000000000"),
  row("jppfs_cor:ProfitLossAttributableToOwnersOfParent", "CurrentYearDuration",
    "親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）", "5000000000"),
  row("jppfs_cor:Assets", "CurrentYearInstant", "資産", "200000000000"),
  row("jppfs_cor:NetAssets", "CurrentYearInstant", "純資産", "90000000000"),
  row("jppfs_cor:NotesAndAccountsReceivableTrade", "CurrentYearInstant", "受取手形及び売掛金", "12000000000"),
  row("jppfs_cor:MerchandiseAndFinishedGoods", "CurrentYearInstant", "商品及び製品", "6000000000"),
  row("jppfs_cor:WorkInProcess", "CurrentYearInstant", "仕掛品", "2000000000"),
  row("jppfs_cor:NotesAndAccountsPayableTrade", "CurrentYearInstant", "支払手形及び買掛金", "9000000000"),
  row("jppfs_cor:ShortTermLoansPayable", "CurrentYearInstant", "短期借入金", "10000000000"),
  row("jppfs_cor:CurrentPortionOfLongTermLoansPayable", "CurrentYearInstant", "１年内返済予定の長期借入金", "3000000000"),
  row("jppfs_cor:BondsPayable", "CurrentYearInstant", "社債", "20000000000"),
  row("jppfs_cor:LongTermLoansPayable", "CurrentYearInstant", "長期借入金", "40000000000"),
];

const company = { id: "example", code: "0000", edinetCode: "E00000", name: "例", industries: [], financials: [rec], sources: [] };
const meta = (docID: string, periodEnd: string, submitDateTime: string) => ({
  docID, parentDocID: null, docTypeCode: "120", secCode: "00000", edinetCode: "E00000", periodEnd, submitDateTime,
});

describe("statement-items extractor", () => {
  it("accepts a column that agrees on every overlapping figure, components separate", () => {
    const parsed = new Map([["S100AAAA", parseStatementRows(statementRows("7000000000"))]]);
    const out = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed);
    expect(out.holds).toEqual([]);
    expect(out.periods).toHaveLength(1);
    const p = out.periods[0];
    expect(p.docId).toBe("S100AAAA");
    expect(p.submittedAt).toBe("2026-06-25");
    expect(p.consolidated).toBe(true);
    expect(p.overlapFields).toEqual(["revenue", "profit", "netIncome", "totalAssets", "netAssets"]);
    const byRole = Object.fromEntries(p.items.map((it: { role: string; amount: number }) => [it.role, it.amount]));
    expect(byRole.operatingIncome).toBe(7_000_000_000);
    expect(byRole.shortTermBorrowings).toBe(10_000_000_000);
    expect(byRole.currentPortionOfLongTermBorrowings).toBe(3_000_000_000);
    expect(byRole.bonds).toBe(20_000_000_000);
    expect(byRole.longTermBorrowings).toBe(40_000_000_000);
    // inventory components are two printed items, not a summed total
    expect(p.items.filter((it: { role: string }) => it.role === "inventories")).toHaveLength(2);
    // a component the filing does not print is absent, never zero
    expect(p.items.some((it: { role: string }) => it.role === "commercialPaper")).toBe(false);
  });

  it("holds a period whose overlapping figures disagree", () => {
    const rows = statementRows("7000000000").map((r) =>
      r["要素ID"] === "jppfs_cor:Assets" ? { ...r, "値": "201000000000" } : r);
    const parsed = new Map([["S100AAAA", parseStatementRows(rows)]]);
    const out = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed);
    expect(out.periods).toEqual([]);
    expect(out.holds[0].reason).toBe("overlap-mismatch");
  });

  it("holds a period when two passing columns disagree on an item （鎖状照合）", () => {
    const priorRows = statementRows("6500000000").map((r) => ({
      ...r,
      "コンテキストID": r["コンテキストID"].replace("CurrentYear", "Prior1Year"),
    }));
    const parsed = new Map([
      ["S100AAAA", parseStatementRows(statementRows("7000000000"))],
      ["S100BBBB", parseStatementRows(priorRows)],
    ]);
    const out = extractCompany(company, [
      meta("S100AAAA", "2026-03-31", "2026-06-25 15:00"),
      meta("S100BBBB", "2027-03-31", "2027-06-25 15:00"),
    ], parsed);
    expect(out.periods).toEqual([]);
    expect(out.holds[0].reason).toBe("chain-mismatch");
  });

  it("classifies an uncached filing as a cache gap, not an extraction failure", () => {
    const out = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], new Map());
    expect(out.holds[0].reason).toBe("filing-not-cached");
  });

  it("reads operating income from the summary element where statements are untagged (US-GAAP)", () => {
    const usRec = {
      ...rec, accountingStandard: "usgaap", profitLabel: "税引前利益又は税引前損失（△）（US GAAP）",
      netIncomeLabel: "当社株主に帰属する純利益又は純損失（△）（US GAAP）", netAssetsLabel: "純資産額（US GAAP）",
    };
    const rows = [
      row("jpcrp_cor:RevenuesUSGAAPSummaryOfBusinessResults", "CurrentYearDuration", "売上高（US GAAP）、経営指標等", "100000000000"),
      row("jpcrp_cor:OperatingIncomeLossUSGAAPSummaryOfBusinessResults", "CurrentYearDuration",
        "営業利益又は営業損失（△）（US GAAP）、経営指標等", "7000000000"),
      row("jpcrp_cor:ProfitLossBeforeTaxUSGAAPSummaryOfBusinessResults", "CurrentYearDuration",
        "税引前利益又は税引前損失（△）（US GAAP）、経営指標等", "8000000000"),
      row("jpcrp_cor:NetIncomeLossAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults", "CurrentYearDuration",
        "当社株主に帰属する純利益又は純損失（△）（US GAAP）、経営指標等", "5000000000"),
      row("jpcrp_cor:TotalAssetsUSGAAPSummaryOfBusinessResults", "CurrentYearDuration", "総資産額（US GAAP）、経営指標等", "200000000000"),
      row("jpcrp_cor:EquityIncludingPortionAttributableToNonControllingInterestUSGAAPSummaryOfBusinessResults",
        "CurrentYearDuration", "純資産額（US GAAP）、経営指標等", "90000000000"),
    ];
    const parsed = new Map([["S100AAAA", parseStatementRows(rows)]]);
    const out = extractCompany({ ...company, financials: [usRec] },
      [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed);
    expect(out.periods).toHaveLength(1);
    expect(out.periods[0].sourceKind).toBe("summary");
    expect(out.periods[0].items).toEqual([
      expect.objectContaining({ role: "operatingIncome", amount: 7_000_000_000 }),
    ]);
  });

  it("never mixes consolidated and non-consolidated columns", () => {
    const rows = [
      ...statementRows("7000000000"),
      row("jppfs_cor:OperatingIncome", "CurrentYearDuration_NonConsolidatedMember",
        "営業利益又は営業損失（△）", "1000000000"),
      row("jppfs_cor:ShortTermLoansPayableToSubsidiariesAndAffiliates", "CurrentYearInstant_NonConsolidatedMember",
        "関係会社短期借入金", "500000000"),
    ];
    const parsed = new Map([["S100AAAA", parseStatementRows(rows)]]);
    const out = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed);
    const items = out.periods[0].items;
    expect(items.find((it: { role: string }) => it.role === "operatingIncome").amount).toBe(7_000_000_000);
    expect(items.some((it: { element: string }) => it.element.includes("SubsidiariesAndAffiliates"))).toBe(false);
  });

  it("evaluateOverlap requires at least two checkable figures including revenue or total assets", () => {
    const dur = { NetSales: { element: "jppfs_cor:NetSales", label: "売上高", amount: rec.revenue } };
    expect(evaluateOverlap(rec, dur, {}).status).toBe("insufficient");
    const inst = { Assets: { element: "jppfs_cor:Assets", label: "資産", amount: rec.totalAssets } };
    expect(evaluateOverlap(rec, dur, inst).status).toBe("pass");
  });

  it("itemsFrom keeps printed labels and elements", () => {
    const { contexts } = parseStatementRows(statementRows("-7000000000"));
    const items = itemsFrom(contexts.CurrentYearDuration, contexts.CurrentYearInstant);
    const op = items.find((it: { role: string }) => it.role === "operatingIncome");
    expect(op.amount).toBe(-7_000_000_000);
    expect(op.element).toBe("jppfs_cor:OperatingIncome");
  });
});
