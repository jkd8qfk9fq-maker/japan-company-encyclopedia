import { describe, expect, it } from "vitest";
import {
  BS_ROLES,
  CF_ROLES,
  DEBT_ROLES,
  PL_ROLES,
  ROLE_ELEMENTS,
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
    expect(items.find((it: { role: string }) => it.role === "operatingIncome")?.amount).toBe(7_000_000_000);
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
    expect(op?.amount).toBe(-7_000_000_000);
    expect(op?.element).toBe("jppfs_cor:OperatingIncome");
  });

  describe("income-statement lines (PL 明細第2弾)", () => {
    const plRows = [
      row("jppfs_cor:CostOfSales", "CurrentYearDuration", "売上原価", "60000000000"),
      row("jppfs_cor:GrossProfit", "CurrentYearDuration", "売上総利益又は売上総損失（△）", "40000000000"),
      row("jppfs_cor:SellingGeneralAndAdministrativeExpenses", "CurrentYearDuration", "販売費及び一般管理費", "33000000000"),
      row("jppfs_cor:NonOperatingIncome", "CurrentYearDuration", "営業外収益", "1500000000"),
      row("jppfs_cor:NonOperatingExpenses", "CurrentYearDuration", "営業外費用", "500000000"),
      row("jppfs_cor:ExtraordinaryLoss", "CurrentYearDuration", "特別損失", "1000000000"),
      row("jppfs_cor:IncomeBeforeIncomeTaxes", "CurrentYearDuration", "税金等調整前当期純利益又は税金等調整前当期純損失（△）", "7000000000"),
      row("jppfs_cor:IncomeTaxesCurrent", "CurrentYearDuration", "法人税、住民税及び事業税", "2500000000"),
      row("jppfs_cor:IncomeTaxes", "CurrentYearDuration", "法人税等", "2000000000"),
      row("jpcrp_cor:ResearchAndDevelopmentExpensesIncludedInGeneralAndAdministrativeExpensesAndManufacturingCostForCurrentPeriod",
        "CurrentYearDuration", "一般管理費及び当期製造費用に含まれる研究開発費", "3000000000"),
      // Another definition of 研究開発費 (the 販管費内訳 line): not mapped.
      row("jppfs_cor:ResearchAndDevelopmentExpensesSGA", "CurrentYearDuration", "研究開発費、販売費及び一般管理費", "2000000000"),
    ];
    const roles = (items: { role: string }[]) => items.map((it) => it.role);

    it("reads the printed lines in PL order, with their labels, before the balance-sheet roles", () => {
      const parsed = new Map([["S100AAAA", parseStatementRows([...statementRows("7000000000"), ...plRows])]]);
      const out = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed);
      expect(out.periods).toHaveLength(1);
      const items = out.periods[0].items;
      expect(roles(items).slice(0, 10)).toEqual([
        "costOfSales", "grossProfit", "sellingGeneralAndAdministrativeExpenses", "operatingIncome",
        "nonOperatingIncome", "nonOperatingExpenses", "ordinaryIncome", "extraordinaryLosses",
        "incomeBeforeIncomeTaxes", "incomeTaxes",
      ]);
      expect(roles(items)[10]).toBe("researchAndDevelopmentExpenses");
      expect(roles(items)[11]).toBe("shortTermBorrowings");
      const tax = items.filter((it: { role: string }) => it.role === "incomeTaxes");
      // The 法人税等 total row only — never 法人税、住民税及び事業税 alongside it.
      expect(tax).toEqual([{ role: "incomeTaxes", element: "jppfs_cor:IncomeTaxes", label: "法人税等", amount: 2_000_000_000 }]);
      const rd = items.filter((it: { role: string }) => it.role === "researchAndDevelopmentExpenses");
      expect(rd).toHaveLength(1);
      expect(rd[0].amount).toBe(3_000_000_000);
    });

    it("leaves an unprinted line absent — never zero, never derived from the printed ones", () => {
      // 特別利益 not printed; 売上総利益 not printed although 売上高 and 売上原価 are.
      const rows = [...statementRows("7000000000"), ...plRows.filter((r) => r["要素ID"] !== "jppfs_cor:GrossProfit")];
      const parsed = new Map([["S100AAAA", parseStatementRows(rows)]]);
      const items = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed).periods[0].items;
      expect(roles(items)).not.toContain("extraordinaryIncome");
      expect(roles(items)).not.toContain("grossProfit");
    });

    it("takes no total from a breakdown printed without its 合計 row", () => {
      const rows = [
        ...statementRows("7000000000"),
        row("jppfs_cor:InterestIncomeNOI", "CurrentYearDuration", "受取利息、営業外収益", "100000000"),
        row("jppfs_cor:GainOnSalesOfNoncurrentAssetsEI", "CurrentYearDuration", "固定資産売却益、特別利益", "200000000"),
      ];
      const { contexts } = parseStatementRows(rows);
      const items = itemsFrom(contexts.CurrentYearDuration, contexts.CurrentYearInstant);
      expect(roles(items)).not.toContain("nonOperatingIncome");
      expect(roles(items)).not.toContain("extraordinaryIncome");
    });

    it("maps the IFRS lines it has and does not force 金融収益・その他の収益 onto 営業外", () => {
      const ifrs = [
        row("jpigp_cor:CostOfSalesIFRS", "CurrentYearDuration", "売上原価（IFRS）", "60000000000"),
        row("jpigp_cor:GrossProfitIFRS", "CurrentYearDuration", "売上総利益（IFRS）", "40000000000"),
        row("jpigp_cor:SellingGeneralAndAdministrativeExpensesIFRS", "CurrentYearDuration", "販売費及び一般管理費（IFRS）", "32000000000"),
        row("jpigp_cor:OtherIncomeIFRS", "CurrentYearDuration", "その他の収益（IFRS）", "500000000"),
        row("jpigp_cor:FinanceIncomeIFRS", "CurrentYearDuration", "金融収益（IFRS）", "300000000"),
        row("jpigp_cor:FinanceCostsIFRS", "CurrentYearDuration", "金融費用（IFRS）", "200000000"),
        row("jpigp_cor:ProfitLossBeforeTaxIFRS", "CurrentYearDuration", "税引前利益（IFRS）", "8000000000"),
        row("jpigp_cor:IncomeTaxExpenseIFRS", "CurrentYearDuration", "法人所得税費用（IFRS）", "2400000000"),
        row("jpigp_cor:ResearchAndDevelopmentExpenditureRecognizedAsExpenseDuringPeriodIFRS", "CurrentYearDuration",
          "当期に費用認識した研究開発費（IFRS）", "1000000000"),
      ];
      const { contexts } = parseStatementRows(ifrs);
      const items = itemsFrom(contexts.CurrentYearDuration, {});
      expect(roles(items)).toEqual([
        "costOfSales", "grossProfit", "sellingGeneralAndAdministrativeExpenses",
        "incomeBeforeIncomeTaxes", "incomeTaxes", "researchAndDevelopmentExpenses",
      ]);
      expect(items.some((it: { element: string }) => /FinanceIncome|FinanceCosts|OtherIncome/.test(it.element))).toBe(false);
    });

    it("keeps a bank's or insurer's 経常利益 apart, and never reads 経常収益 as operating income", () => {
      const bank = parseStatementRows([
        row("jppfs_cor:OrdinaryIncomeBNK", "CurrentYearDuration", "経常収益、銀行業", "50000000000"),
        row("jppfs_cor:OrdinaryIncome", "CurrentYearDuration", "経常利益又は経常損失（△）", "9000000000"),
        row("jppfs_cor:ExtraordinaryLoss", "CurrentYearDuration", "特別損失", "100000000"),
      ]);
      const bankItems = itemsFrom(bank.contexts.CurrentYearDuration, {});
      expect(roles(bankItems)).toEqual(["ordinaryIncomeFinancial", "extraordinaryLosses"]);
      const insurer = parseStatementRows([
        row("jppfs_cor:OperatingIncomeINS", "CurrentYearDuration", "経常収益、保険業", "80000000000"),
        row("jppfs_cor:OrdinaryIncome", "CurrentYearDuration", "経常利益又は経常損失（△）", "6000000000"),
      ]);
      expect(roles(itemsFrom(insurer.contexts.CurrentYearDuration, {}))).toEqual(["ordinaryIncomeFinancial"]);
      // A general-format column keeps ordinaryIncome.
      const general = parseStatementRows(statementRows("7000000000"));
      expect(roles(itemsFrom(general.contexts.CurrentYearDuration, {}))).toContain("ordinaryIncome");
    });

    it("holds a period whose restated PL line disagrees between two passing columns （鎖状照合）", () => {
      const sga = (v: string) => row("jppfs_cor:SellingGeneralAndAdministrativeExpenses", "CurrentYearDuration", "販売費及び一般管理費", v);
      const priorRows = [...statementRows("7000000000"), sga("33500000000")].map((r) => ({
        ...r, "コンテキストID": r["コンテキストID"].replace("CurrentYear", "Prior1Year"),
      }));
      const parsed = new Map([
        ["S100AAAA", parseStatementRows([...statementRows("7000000000"), sga("33000000000")])],
        ["S100BBBB", parseStatementRows(priorRows)],
      ]);
      const out = extractCompany(company, [
        meta("S100AAAA", "2026-03-31", "2026-06-25 15:00"),
        meta("S100BBBB", "2027-03-31", "2027-06-25 15:00"),
      ], parsed);
      expect(out.periods).toEqual([]);
      expect(out.holds[0].reason).toBe("chain-mismatch");
      expect(out.holds[0].chain?.[0].role).toBe("sellingGeneralAndAdministrativeExpenses");
    });

    it("never counts an income-statement role as debt", () => {
      expect(PL_ROLES.every((r: string) => r in ROLE_ELEMENTS)).toBe(true);
      expect(DEBT_ROLES.filter((r: string) => PL_ROLES.includes(r))).toEqual([]);
      expect(DEBT_ROLES).toContain("shortTermBorrowings");
      expect(DEBT_ROLES).not.toContain("accountsReceivable");
      // PL roles come first, in PL order, and the existing roles keep their relative order.
      expect(Object.keys(ROLE_ELEMENTS).slice(0, PL_ROLES.length)).toEqual(PL_ROLES);
    });
  });

  describe("balance-sheet totals (BS 明細)", () => {
    const roles = (items: { role: string }[]) => items.map((it) => it.role);
    const bsRows = (ctx: string) => [
      row("jppfs_cor:CashAndDeposits", ctx, "現金及び預金", "15000000000"),
      row("jppfs_cor:CurrentAssets", ctx, "流動資産", "80000000000"),
      row("jppfs_cor:PropertyPlantAndEquipment", ctx, "有形固定資産", "70000000000"),
      row("jppfs_cor:IntangibleAssets", ctx, "無形固定資産", "10000000000"),
      row("jppfs_cor:InvestmentsAndOtherAssets", ctx, "投資その他の資産", "40000000000"),
      row("jppfs_cor:NoncurrentAssets", ctx, "固定資産", "120000000000"),
      row("jppfs_cor:CurrentLiabilities", ctx, "流動負債", "50000000000"),
      row("jppfs_cor:NoncurrentLiabilities", ctx, "固定負債", "60000000000"),
      row("jppfs_cor:Liabilities", ctx, "負債", "110000000000"),
      row("jppfs_cor:ShareholdersEquity", ctx, "株主資本", "80000000000"),
      row("jppfs_cor:ValuationAndTranslationAdjustments", ctx, "評価・換算差額等", "6000000000"),
      row("jppfs_cor:NonControllingInterests", ctx, "非支配株主持分", "4000000000"),
      // Breakdown rows of the totals above: never taken alongside them, never summed.
      row("jppfs_cor:BuildingsAndStructuresNet", ctx, "建物及び構築物（純額）", "30000000000"),
      row("jppfs_cor:Goodwill", ctx, "のれん", "5000000000"),
      row("jppfs_cor:CapitalStock", ctx, "資本金", "10000000000"),
      // The cash-flow statement's ending balance: another definition, never read as 現金及び預金.
      row("jppfs_cor:CashAndCashEquivalents", ctx, "現金及び現金同等物の残高", "14000000000"),
    ];

    it("reads the printed totals after every earlier role, and only the totals", () => {
      const parsed = new Map([["S100AAAA", parseStatementRows([...statementRows("7000000000"), ...bsRows("CurrentYearInstant")])]]);
      const out = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed);
      const items = out.periods[0].items;
      const bs = items.filter((it: { role: string }) => BS_ROLES.includes(it.role));
      expect(roles(bs)).toEqual([
        "cashAndDeposits", "currentAssets", "propertyPlantAndEquipment", "intangibleAssets",
        "investmentsAndOtherAssets", "nonCurrentAssets", "currentLiabilities", "nonCurrentLiabilities",
        "totalLiabilities", "shareholdersEquity", "accumulatedOtherComprehensiveIncome", "nonControllingInterests",
        "totalNetAssets",
      ]);
      // The BS roles come after every earlier role.
      expect(roles(items).slice(-bs.length)).toEqual(roles(bs));
      expect(bs.find((it: { role: string }) => it.role === "cashAndDeposits")?.amount).toBe(15_000_000_000);
      expect(bs.find((it: { role: string }) => it.role === "totalNetAssets")).toEqual(
        { role: "totalNetAssets", element: "jppfs_cor:NetAssets", label: "純資産", amount: 90_000_000_000 });
      expect(items.some((it: { element: string }) => /Buildings|Goodwill|CapitalStock|:CashAndCashEquivalents$|:Assets$/.test(it.element)))
        .toBe(false);
      expect(roles(bs)).not.toContain("cashAndCashEquivalents");
    });

    it("leaves an unprinted total absent — never zero, never summed from the printed ones", () => {
      // 固定資産合計 and 負債合計 not printed, although every part of them is.
      const rows = bsRows("CurrentYearInstant").filter((r) => !/:(NoncurrentAssets|Liabilities)$/.test(r["要素ID"]));
      const { contexts } = parseStatementRows(rows);
      const items = itemsFrom({}, contexts.CurrentYearInstant, { consolidated: true });
      expect(roles(items)).not.toContain("nonCurrentAssets");
      expect(roles(items)).not.toContain("totalLiabilities");
    });

    it("maps 評価・換算差額等 only in a consolidated column, where it is the printed その他の包括利益累計額合計", () => {
      const cons = parseStatementRows(bsRows("CurrentYearInstant")).contexts.CurrentYearInstant;
      expect(roles(itemsFrom({}, cons, { consolidated: true }))).toContain("accumulatedOtherComprehensiveIncome");
      const single = parseStatementRows(bsRows("CurrentYearInstant_NonConsolidatedMember"))
        .contexts.CurrentYearInstant_NonConsolidatedMember;
      const singleItems = itemsFrom({}, single, { consolidated: false });
      expect(roles(singleItems)).not.toContain("accumulatedOtherComprehensiveIncome");
      expect(roles(singleItems)).toContain("shareholdersEquity");
      // Without a stated perimeter it is not mapped either.
      expect(roles(itemsFrom({}, cons))).not.toContain("accumulatedOtherComprehensiveIncome");
    });

    it("keeps the IFRS lines of another definition in their own roles", () => {
      const { contexts } = parseStatementRows([
        row("jpigp_cor:CashAndCashEquivalentsIFRS", "CurrentYearInstant", "現金及び現金同等物（IFRS）", "9000000000"),
        row("jpigp_cor:CurrentAssetsIFRS", "CurrentYearInstant", "流動資産（IFRS）", "50000000000"),
        row("jpigp_cor:PropertyPlantAndEquipmentIFRS", "CurrentYearInstant", "有形固定資産（IFRS）", "30000000000"),
        row("jpigp_cor:IntangibleAssetsIFRS", "CurrentYearInstant", "無形資産（IFRS）", "8000000000"),
        row("jpigp_cor:NonCurrentAssetsIFRS", "CurrentYearInstant", "非流動資産（IFRS）", "70000000000"),
        row("jpigp_cor:TotalCurrentLiabilitiesIFRS", "CurrentYearInstant", "流動負債（IFRS）", "40000000000"),
        row("jpigp_cor:NonCurrentLabilitiesIFRS", "CurrentYearInstant", "非流動負債（IFRS）", "20000000000"),
        row("jpigp_cor:LiabilitiesIFRS", "CurrentYearInstant", "負債（IFRS）", "60000000000"),
        row("jpigp_cor:OtherComponentsOfEquityIFRS", "CurrentYearInstant", "その他の資本の構成要素（IFRS）", "3000000000"),
        row("jpigp_cor:EquityAttributableToOwnersOfParentIFRS", "CurrentYearInstant", "親会社の所有者に帰属する持分（IFRS）", "57000000000"),
        row("jpigp_cor:NonControllingInterestsIFRS", "CurrentYearInstant", "非支配持分（IFRS）", "3000000000"),
        row("jpigp_cor:EquityIFRS", "CurrentYearInstant", "資本（IFRS）", "60000000000"),
      ]);
      const items = itemsFrom({}, contexts.CurrentYearInstant, { consolidated: true });
      expect(roles(items)).toEqual([
        "currentAssets", "propertyPlantAndEquipment", "nonCurrentAssets", "currentLiabilities",
        "nonCurrentLiabilities", "totalLiabilities", "nonControllingInterests",
        "cashAndCashEquivalents", "equityAttributableToOwnersOfParent", "totalEquity",
      ]);
      // 現金及び現金同等物 is not 現金及び預金, 親会社所有者帰属持分 is not 株主資本合計, 資本合計 is not 純資産合計,
      // and IFRS 無形資産 / その他の資本の構成要素 are not mapped onto the JGAAP totals.
      for (const r of ["cashAndDeposits", "shareholdersEquity", "totalNetAssets", "intangibleAssets", "accumulatedOtherComprehensiveIncome"]) {
        expect(roles(items)).not.toContain(r);
      }
    });

    it("maps no bank-format 流動/固定 totals and keeps 現金預け金 out of 現金及び預金", () => {
      const { contexts } = parseStatementRows([
        row("jppfs_cor:CashAndDueFromBanksAssetsBNK", "CurrentYearInstant", "現金預け金、資産の部、銀行業", "500000000000"),
        row("jppfs_cor:Assets", "CurrentYearInstant", "資産", "3000000000000"),
        row("jppfs_cor:Liabilities", "CurrentYearInstant", "負債", "2850000000000"),
        row("jppfs_cor:ShareholdersEquity", "CurrentYearInstant", "株主資本", "140000000000"),
        row("jppfs_cor:NetAssets", "CurrentYearInstant", "純資産", "150000000000"),
      ]);
      const items = itemsFrom({}, contexts.CurrentYearInstant, { consolidated: true });
      expect(roles(items)).toEqual(["totalLiabilities", "shareholdersEquity", "totalNetAssets"]);
    });

    it("never counts a balance-sheet total as debt or as an income-statement line", () => {
      expect(BS_ROLES.every((r: string) => r in ROLE_ELEMENTS)).toBe(true);
      expect(DEBT_ROLES.filter((r: string) => BS_ROLES.includes(r))).toEqual([]);
      expect(PL_ROLES.filter((r: string) => BS_ROLES.includes(r))).toEqual([]);
      // Appended after every earlier role, and before the cash-flow roles: the earlier roles keep their order.
      const keys = Object.keys(ROLE_ELEMENTS);
      expect(keys.slice(keys.indexOf("cashAndDeposits"), keys.indexOf("cashAndDeposits") + BS_ROLES.length)).toEqual(BS_ROLES);
    });
  });

  describe("cash-flow lines (CF 明細)", () => {
    const roles = (items: { role: string }[]) => items.map((it) => it.role);
    const cfRows = (ctx: string) => [
      row("jppfs_cor:DepreciationAndAmortizationOpeCF", ctx, "減価償却費、営業活動によるキャッシュ・フロー", "4000000000"),
      row("jppfs_cor:AmortizationOfGoodwillOpeCF", ctx, "のれん償却額、営業活動によるキャッシュ・フロー", "500000000"),
      row("jppfs_cor:DepreciationOfSoftwareOpeCF", ctx, "ソフトウエア償却費、営業活動によるキャッシュ・フロー", "300000000"),
      row("jppfs_cor:PurchaseOfPropertyPlantAndEquipmentInvCF", ctx, "有形固定資産の取得による支出、投資活動によるキャッシュ・フロー", "-6000000000"),
      row("jppfs_cor:PurchaseOfIntangibleAssetsInvCF", ctx, "無形固定資産の取得による支出、投資活動によるキャッシュ・フロー", "-800000000"),
      row("jppfs_cor:ProceedsFromLongTermLoansPayableFinCF", ctx, "長期借入れによる収入、財務活動によるキャッシュ・フロー", "5000000000"),
      row("jppfs_cor:RepaymentOfLongTermLoansPayableFinCF", ctx, "長期借入金の返済による支出、財務活動によるキャッシュ・フロー", "-3000000000"),
      row("jppfs_cor:ProceedsFromIssuanceOfBondsFinCF", ctx, "社債の発行による収入、財務活動によるキャッシュ・フロー", "10000000000"),
      row("jppfs_cor:RedemptionOfBondsFinCF", ctx, "社債の償還による支出、財務活動によるキャッシュ・フロー", "-2000000000"),
      row("jppfs_cor:PurchaseOfTreasuryStockFinCF", ctx, "自己株式の取得による支出、財務活動によるキャッシュ・フロー", "-1000000000"),
      row("jppfs_cor:CashDividendsPaidFinCF", ctx, "配当金の支払額、財務活動によるキャッシュ・フロー", "-1500000000"),
      // Other lines: never mixed into a role, never summed into one.
      row("jppfs_cor:DividendsPaidToNonControllingInterestsFinCF", ctx, "非支配株主への配当金の支払額、財務活動によるキャッシュ・フロー", "-200000000"),
      row("jppfs_cor:NetIncreaseDecreaseInShortTermLoansPayableFinCF", ctx, "短期借入金の純増減額（△は減少）、財務活動によるキャッシュ・フロー", "700000000"),
      row("jppfs_cor:ProceedsFromIssuanceOfBondsWithSubscriptionRightsToSharesFinCF", ctx, "新株予約権付社債の発行による収入、財務活動によるキャッシュ・フロー", "3000000000"),
      row("jppfs_cor:ProceedsFromDisposalOfTreasuryStockFinCF", ctx, "自己株式の処分による収入、財務活動によるキャッシュ・フロー", "100000000"),
      row("jppfs_cor:PurchaseOfNoncurrentAssetsInvCF", ctx, "固定資産の取得による支出、投資活動によるキャッシュ・フロー", "-9000000000"),
      row("jppfs_cor:NetCashProvidedByUsedInFinancingActivities", ctx, "財務活動によるキャッシュ・フロー", "7000000000"),
      row("jppfs_cor:NetCashProvidedByUsedInInvestmentActivities", ctx, "投資活動によるキャッシュ・フロー", "-6800000000"),
    ];

    it("reads the printed lines after every earlier role, in statement order, signed as printed", () => {
      const parsed = new Map([["S100AAAA", parseStatementRows([...statementRows("7000000000"), ...cfRows("CurrentYearDuration")])]]);
      const out = extractCompany(company, [meta("S100AAAA", "2026-03-31", "2026-06-25 15:00")], parsed);
      const items = out.periods[0].items;
      const cf = items.filter((it: { role: string }) => CF_ROLES.includes(it.role));
      expect(roles(cf)).toEqual([
        "depreciationAndAmortization", "purchasesOfPropertyPlantAndEquipment", "purchasesOfIntangibleAssets",
        "proceedsFromLongTermBorrowings", "repaymentsOfLongTermBorrowings", "proceedsFromIssuanceOfBonds",
        "redemptionsOfBonds", "purchasesOfTreasuryStock", "dividendsPaid",
      ]);
      expect(roles(items).slice(-cf.length)).toEqual(roles(cf));
      const amount = (r: string) => cf.find((it: { role: string }) => it.role === r)?.amount;
      // Outflows stay negative; never made absolute.
      expect(amount("purchasesOfPropertyPlantAndEquipment")).toBe(-6_000_000_000);
      expect(amount("repaymentsOfLongTermBorrowings")).toBe(-3_000_000_000);
      expect(amount("dividendsPaid")).toBe(-1_500_000_000);
      expect(amount("purchasesOfTreasuryStock")).toBe(-1_000_000_000);
      expect(amount("proceedsFromLongTermBorrowings")).toBe(5_000_000_000);
      // 減価償却費 alone: のれん償却額 and ソフトウエア償却費 are not added to it.
      expect(amount("depreciationAndAmortization")).toBe(4_000_000_000);
      expect(cf.find((it: { role: string }) => it.role === "dividendsPaid")).toEqual({
        role: "dividendsPaid", element: "jppfs_cor:CashDividendsPaidFinCF",
        label: "配当金の支払額、財務活動によるキャッシュ・フロー", amount: -1_500_000_000,
      });
      // One item per role: 非支配株主への配当・新株予約権付社債・自己株式の処分・固定資産の取得・CF totals are not read.
      expect(new Set(roles(cf)).size).toBe(cf.length);
      expect(items.some((it: { element: string }) =>
        /NonControlling|SubscriptionRights|Disposal|PurchaseOfNoncurrent|NetCashProvided|Goodwill|Software|ShortTermLoansPayableFinCF/.test(it.element)))
        .toBe(false);
    });

    it("keeps a sign printed against the line's direction as filed", () => {
      const { contexts } = parseStatementRows([
        row("jppfs_cor:PurchaseOfTreasuryStockFinCF", "CurrentYearDuration", "自己株式の取得による支出、財務活動によるキャッシュ・フロー", "1000000"),
        row("jppfs_cor:ProceedsFromLongTermLoansPayableFinCF", "CurrentYearDuration", "長期借入れによる収入、財務活動によるキャッシュ・フロー", "-2000000"),
        row("jppfs_cor:CashDividendsPaidFinCF", "CurrentYearDuration", "配当金の支払額、財務活動によるキャッシュ・フロー", "0"),
      ]);
      const items = itemsFrom(contexts.CurrentYearDuration, {}, { consolidated: true });
      expect(items.map((it: { amount: number }) => it.amount)).toEqual([-2_000_000, 1_000_000, 0]);
    });

    it("leaves an unprinted line absent — never zero, never netted from the printed ones", () => {
      const rows = cfRows("CurrentYearDuration").filter((r) => !/:(RedemptionOfBondsFinCF|PurchaseOfIntangibleAssetsInvCF)$/.test(r["要素ID"]));
      const items = itemsFrom(parseStatementRows(rows).contexts.CurrentYearDuration, {}, { consolidated: true });
      expect(roles(items)).not.toContain("redemptionsOfBonds");
      expect(roles(items)).not.toContain("purchasesOfIntangibleAssets");
      // A combined 固定資産の取得 line is never read as 有形固定資産の取得.
      const combined = itemsFrom(parseStatementRows([
        row("jppfs_cor:PurchaseOfNoncurrentAssetsInvCF", "CurrentYearDuration", "固定資産の取得による支出、投資活動によるキャッシュ・フロー", "-9000000000"),
        row("jppfs_cor:PurchaseOfPropertyPlantAndEquipmentAndIntangibleAssetsInvCF", "CurrentYearDuration", "有形及び無形固定資産の取得による支出、投資活動によるキャッシュ・フロー", "-9000000000"),
      ]).contexts.CurrentYearDuration ?? {}, {}, { consolidated: true });
      expect(combined).toEqual([]);
    });

    it("keeps the IFRS lines of another printed name in their own roles", () => {
      const { contexts } = parseStatementRows([
        row("jpigp_cor:DepreciationAndAmortizationOpeCFIFRS", "CurrentYearDuration", "減価償却費及び償却費、営業活動によるキャッシュ・フロー（IFRS）", "9000000000"),
        row("jpigp_cor:PurchaseOfPropertyPlantAndEquipmentInvCFIFRS", "CurrentYearDuration", "有形固定資産の取得による支出、投資活動によるキャッシュ・フロー（IFRS）", "-7000000000"),
        row("jpigp_cor:PurchaseOfIntangibleAssetsInvCFIFRS", "CurrentYearDuration", "無形資産の取得による支出、投資活動によるキャッシュ・フロー（IFRS）", "-1000000000"),
        row("jpigp_cor:RepaymentsOfLongTermBorrowingsFinCFIFRS", "CurrentYearDuration", "長期借入金の返済による支出、財務活動によるキャッシュ・フロー（IFRS）", "-4000000000"),
        row("jpigp_cor:PaymentsForPurchaseOfTreasurySharesFinCFIFRS", "CurrentYearDuration", "自己株式の取得による支出、財務活動によるキャッシュ・フロー（IFRS）", "-500000000"),
        row("jpigp_cor:DividendsPaidFinCFIFRS", "CurrentYearDuration", "配当金の支払額、財務活動によるキャッシュ・フロー（IFRS）", "-2000000000"),
        row("jpigp_cor:DividendsPaidToNonControllingInterestsFinCFIFRS", "CurrentYearDuration", "非支配持分への配当金の支払額、財務活動によるキャッシュ・フロー（IFRS）", "-100000000"),
        row("jpigp_cor:PurchaseOfPropertyPlantAndEquipmentAndIntangibleAssetsInvCFIFRS", "CurrentYearDuration", "有形固定資産及び無形資産の取得による支出、投資活動によるキャッシュ・フロー（IFRS）", "-8000000000"),
      ]);
      const items = itemsFrom(contexts.CurrentYearDuration, {}, { consolidated: true });
      expect(roles(items)).toEqual([
        "ifrsDepreciationAndAmortization", "purchasesOfPropertyPlantAndEquipment", "ifrsPurchasesOfIntangibleAssets",
        "repaymentsOfLongTermBorrowings", "purchasesOfTreasuryStock", "dividendsPaid",
      ]);
      // 減価償却費及び償却費 is not 減価償却費, 無形資産 is not 無形固定資産.
      expect(roles(items)).not.toContain("depreciationAndAmortization");
      expect(roles(items)).not.toContain("purchasesOfIntangibleAssets");
    });

    it("maps no bank-specific 劣後特約付 or 借用金 movement", () => {
      const { contexts } = parseStatementRows([
        row("jppfs_cor:IncreaseInSubordinatedBorrowingsFinCFBNK", "CurrentYearDuration", "劣後特約付借入れによる収入、財務活動によるキャッシュ・フロー、銀行業", "10000000000"),
        row("jppfs_cor:RedemptionOfSubordinatedBondsFinCFBNK", "CurrentYearDuration", "劣後特約付社債の償還による支出、財務活動によるキャッシュ・フロー、銀行業", "-10000000000"),
        row("jppfs_cor:NetIncreaseDecreaseInBorrowedMoneyExcludingSubordinatedBorrowingsOpeCFBNK", "CurrentYearDuration", "借用金（劣後特約付借入金を除く）の純増減（△）、営業活動によるキャッシュ・フロー、銀行業", "5000000000"),
        row("jppfs_cor:CashDividendsPaidFinCF", "CurrentYearDuration", "配当金の支払額、財務活動によるキャッシュ・フロー", "-3000000000"),
      ]);
      expect(roles(itemsFrom(contexts.CurrentYearDuration, {}, { consolidated: true }))).toEqual(["dividendsPaid"]);
    });

    it("holds a period whose restated CF line disagrees between two passing columns （鎖状照合）", () => {
      const own = parseStatementRows([...statementRows("7000000000"), ...cfRows("CurrentYearDuration")]);
      const next = parseStatementRows([
        ...statementRows("7000000000").map((r) => ({ ...r, "コンテキストID": r["コンテキストID"].replace("Current", "Prior1") })),
        ...cfRows("Prior1YearDuration").map((r) =>
          r["要素ID"].endsWith(":DepreciationAndAmortizationOpeCF") ? { ...r, "値": "4200000000" } : r),
      ]);
      const out = extractCompany(company, [
        meta("S100AAAA", "2026-03-31", "2026-06-25 15:00"), meta("S100BBBB", "2027-03-31", "2027-06-25 15:00"),
      ], new Map([["S100AAAA", own], ["S100BBBB", next]]));
      expect(out.periods).toEqual([]);
      expect(out.holds[0]?.reason).toBe("chain-mismatch");
      expect(out.holds[0]?.chain?.[0]?.role).toBe("depreciationAndAmortization");
    });

    it("never counts a cash-flow line as debt, an income-statement line or a balance-sheet total", () => {
      expect(CF_ROLES.every((r: string) => r in ROLE_ELEMENTS)).toBe(true);
      expect(DEBT_ROLES.filter((r: string) => CF_ROLES.includes(r))).toEqual([]);
      expect(PL_ROLES.filter((r: string) => CF_ROLES.includes(r))).toEqual([]);
      expect(BS_ROLES.filter((r: string) => CF_ROLES.includes(r))).toEqual([]);
      // Appended last: the earlier roles keep their order.
      expect(Object.keys(ROLE_ELEMENTS).slice(-CF_ROLES.length)).toEqual(CF_ROLES);
    });
  });
});
