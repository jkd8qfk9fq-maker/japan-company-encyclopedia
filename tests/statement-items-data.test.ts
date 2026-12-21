import { describe, expect, it } from "vitest";
import {
  BS_ROLES,
  CF_ROLES,
  CROSSCHECK_CF_ROLE_MAP,
  CROSSCHECK_ROLE_MAP,
  DEBT_ROLES,
  PL_ROLES,
  STATEMENT_ITEM_ROLES as SCRIPT_ROLES,
  convertCompany,
  crossCheck,
  isReleasedId,
  packShards,
} from "../scripts/research/register-statement-items.mjs";
import { loadStatementItems, statementItemsOf } from "@/lib/statement-items-data";
import { STATEMENT_ITEM_ROLES } from "@/types/statement-items";
import {
  BS_ROLES as EXTRACTOR_BS_ROLES,
  CF_ROLES as EXTRACTOR_CF_ROLES,
  ROLE_ELEMENTS,
} from "../scripts/research/statement-items.mjs";

/**
 * JCE-327 (仮): the statement-items registration layer. Printed components only — absence is not
 * zero, no total is stored, an unreleased company never enters, and a value that disagrees with
 * the registered financialStatements beyond 百万円 rounding is held out, never overwritten.
 * The layer is not in src/data yet and no display reads it.
 */

const datasetCompany = (overrides: Record<string, unknown> = {}) => ({
  id: "acme",
  code: "1234",
  edinetCode: "E00001",
  name: "アクメ",
  industries: ["machinery"],
  registeredPeriods: 2,
  periods: [
    {
      fiscalYear: "2026年3月期",
      periodEnd: "2026-03-31",
      accountingStandard: "jgaap",
      consolidated: true,
      basisSource: "overlap-identity",
      docId: "S100ABCD",
      docTypeCode: "120",
      submittedAt: "2026-06-25",
      column: "Current",
      sourceKind: "statement",
      overlap: "pass",
      overlapFields: ["revenue", "totalAssets"],
      industryCodeDEI: "cte",
      items: [
        { role: "operatingIncome", element: "jppfs_cor:OperatingIncome", label: "営業利益", amount: 8_000_000_000 },
        { role: "shortTermBorrowings", element: "jppfs_cor:ShortTermLoansPayable", label: "短期借入金", amount: 3_000_000_000 },
        // A filer-extension element with no 項目名 in the CSV.
        { role: "accountsReceivable", element: "jpcrp030000-asr_E00001-000:AccountsReceivableTradeAndContractAssets", label: "", amount: 1_200_000_000 },
      ],
    },
  ],
  holds: [],
  ...overrides,
});

describe("convertCompany", () => {
  it("copies printed components with provenance and drops identity fields", () => {
    const block = convertCompany(datasetCompany(), "acme");
    expect(block?.periods).toHaveLength(1);
    const period = block!.periods[0];
    expect(period.sourceClass).toBe("edinet-filing");
    expect(period.docId).toBe("S100ABCD");
    expect(period.items.map((i: { role: string }) => i.role)).toEqual([
      "operatingIncome",
      "shortTermBorrowings",
      "accountsReceivable",
    ]);
    // No 項目名 in the CSV stays null — a label is never invented.
    expect(period.items[2].label).toBeNull();
    expect(period).not.toHaveProperty("industryCodeDEI");
  });

  it("returns null for a company with no accepted period", () => {
    expect(convertCompany(datasetCompany({ periods: [] }), "acme")).toBeNull();
  });

  it("omits a null docTypeCode instead of storing it", () => {
    const company = datasetCompany();
    (company.periods[0] as Record<string, unknown>).docTypeCode = null;
    expect(convertCompany(company, "acme")!.periods[0]).not.toHaveProperty("docTypeCode");
  });

  it("refuses an unknown role and a gate that does not include revenue or total assets", () => {
    const badRole = datasetCompany();
    (badRole.periods[0].items[0] as Record<string, unknown>).role = "totalDebt";
    expect(() => convertCompany(badRole, "acme")).toThrow(/未知の role/);
    const badGate = datasetCompany();
    (badGate.periods[0] as Record<string, unknown>).overlapFields = ["profit", "netIncome"];
    expect(() => convertCompany(badGate, "acme")).toThrow(/ゲート条件/);
  });

  it("restates exactly the type layer's roles, in the extractor's order", () => {
    expect(SCRIPT_ROLES).toEqual([...STATEMENT_ITEM_ROLES]);
    expect(Object.keys(ROLE_ELEMENTS)).toEqual([...STATEMENT_ITEM_ROLES]);
  });

  it("never counts an income-statement role as debt", () => {
    expect(PL_ROLES).toEqual([
      "costOfSales", "grossProfit", "sellingGeneralAndAdministrativeExpenses", "operatingIncome",
      "nonOperatingIncome", "nonOperatingExpenses", "ordinaryIncome", "ordinaryIncomeFinancial",
      "extraordinaryIncome", "extraordinaryLosses", "incomeBeforeIncomeTaxes", "incomeTaxes",
      "researchAndDevelopmentExpenses",
    ]);
    for (const role of PL_ROLES) expect(DEBT_ROLES.has(role)).toBe(false);
    expect(DEBT_ROLES.has("bankBorrowedMoney")).toBe(true);
    expect(DEBT_ROLES.has("inventories")).toBe(false);
  });

  it("copies PL lines as printed: a missing line stays missing, nothing is derived", () => {
    const company = datasetCompany();
    company.periods[0].items = [
      { role: "costOfSales", element: "jppfs_cor:CostOfSales", label: "売上原価", amount: 60_000_000_000 },
      { role: "ordinaryIncomeFinancial", element: "jppfs_cor:OrdinaryIncome", label: "経常利益", amount: 9_000_000_000 },
      { role: "researchAndDevelopmentExpenses",
        element: "jpcrp_cor:ResearchAndDevelopmentExpensesIncludedInGeneralAndAdministrativeExpensesAndManufacturingCostForCurrentPeriod",
        label: "一般管理費及び当期製造費用に含まれる研究開発費", amount: 3_000_000_000 },
    ];
    const block = convertCompany(company, "acme")!;
    expect(block.periods[0].items.map((i: { role: string }) => i.role)).toEqual([
      "costOfSales", "ordinaryIncomeFinancial", "researchAndDevelopmentExpenses",
    ]);
    // The layer validates the new roles through the schema as well.
    const data = loadStatementItems([{ source: "有価証券報告書の印字値", generatedAt: "2026-12-21", companies: { acme: block } }]);
    expect(statementItemsOf(data, "acme")?.periods[0].items).toHaveLength(3);
  });

  it("keeps the role list in step with the type layer", () => {
    const company = datasetCompany();
    for (const role of STATEMENT_ITEM_ROLES) {
      company.periods[0].items = [
        { role, element: "jppfs_cor:OperatingIncome", label: "項目", amount: 1 },
      ] as (typeof company.periods)[0]["items"];
      expect(convertCompany(company, "acme")!.periods[0].items[0].role).toBe(role);
    }
  });
});

describe("crossCheck", () => {
  const entry = (operatingIncome: number) => ({
    financialStatements: [
      {
        periodEnd: "2026-03-31",
        incomeStatement: [{ role: "operating-income", label: "営業利益", amount: operatingIncome }],
        balanceSheet: [],
      },
    ],
  });

  it("keeps an exact match and a 百万円-rounding difference (recorded)", () => {
    const block = convertCompany(datasetCompany(), "acme")!;
    const exact = crossCheck("acme", block, entry(8_000_000_000));
    expect(exact.records).toMatchObject({ compared: 1, matched: 1 });
    const rounding = crossCheck("acme", block, entry(8_000_400_000));
    expect(rounding.records.rounding).toHaveLength(1);
    expect(rounding.block!.periods[0].items).toHaveLength(3);
  });

  it("holds out a disagreement beyond rounding and records it", () => {
    const block = convertCompany(datasetCompany(), "acme")!;
    const held = crossCheck("acme", block, entry(7_400_000_000));
    expect(held.records.held).toHaveLength(1);
    expect(held.records.held[0]).toMatchObject({ role: "operatingIncome", registeredAmount: 7_400_000_000 });
    expect(held.block!.periods[0].items.map((i: { role: string }) => i.role)).not.toContain("operatingIncome");
  });
});

describe("crossCheck of income-statement lines", () => {
  it("holds out a PL line that disagrees with the registered statement, keeps the rest", () => {
    const company = datasetCompany();
    company.periods[0].items = [
      { role: "costOfSales", element: "jppfs_cor:CostOfSales", label: "売上原価", amount: 60_000_000_000 },
      { role: "incomeTaxes", element: "jppfs_cor:IncomeTaxes", label: "法人税等", amount: 2_000_000_000 },
      { role: "ordinaryIncomeFinancial", element: "jppfs_cor:OrdinaryIncome", label: "経常利益", amount: 9_000_000_000 },
    ];
    const block = convertCompany(company, "acme")!;
    const entry = {
      financialStatements: [{
        periodEnd: "2026-03-31",
        incomeStatement: [
          { role: "cost-of-sales", label: "売上原価", amount: 60_000_000_000 },
          { role: "income-taxes", label: "法人税等合計", amount: 2_500_000_000 },
          // A bank's 経常利益 has no same-definition registered line: never compared.
          { role: "ordinary-income", label: "経常利益", amount: 1 },
        ],
        balanceSheet: [],
      }],
    };
    const { block: checked, records } = crossCheck("acme", block, entry);
    expect(records).toMatchObject({ compared: 2, matched: 1 });
    expect(records.held[0]).toMatchObject({ role: "incomeTaxes", amount: 2_000_000_000, registeredAmount: 2_500_000_000 });
    expect(checked!.periods[0].items.map((i: { role: string }) => i.role)).toEqual(["costOfSales", "ordinaryIncomeFinancial"]);
  });
});

describe("balance-sheet totals (BS 明細)", () => {
  it("restates the extractor's BS roles and counts none of them as debt or as a PL line", () => {
    expect(BS_ROLES).toEqual(EXTRACTOR_BS_ROLES);
    expect(BS_ROLES).toHaveLength(16);
    for (const role of BS_ROLES) {
      expect(DEBT_ROLES.has(role)).toBe(false);
      expect(PL_ROLES).not.toContain(role);
    }
    // The IFRS roles of another definition are never cross-checked against a JGAAP registered line.
    for (const role of ["cashAndCashEquivalents", "equityAttributableToOwnersOfParent", "totalEquity", "nonControllingInterests"]) {
      expect(role in CROSSCHECK_ROLE_MAP).toBe(false);
    }
  });

  it("copies the printed totals as they are: a missing total stays missing, nothing is summed", () => {
    const company = datasetCompany();
    company.periods[0].items = [
      { role: "currentAssets", element: "jppfs_cor:CurrentAssets", label: "流動資産", amount: 80_000_000_000 },
      { role: "propertyPlantAndEquipment", element: "jppfs_cor:PropertyPlantAndEquipment", label: "有形固定資産", amount: 70_000_000_000 },
      { role: "investmentsAndOtherAssets", element: "jppfs_cor:InvestmentsAndOtherAssets", label: "投資その他の資産", amount: 40_000_000_000 },
      { role: "totalNetAssets", element: "jppfs_cor:NetAssets", label: "純資産", amount: 90_000_000_000 },
      { role: "totalEquity", element: "jpigp_cor:EquityIFRS", label: "資本（IFRS）", amount: 91_000_000_000 },
    ];
    const block = convertCompany(company, "acme")!;
    const roles = block.periods[0].items.map((i: { role: string }) => i.role);
    expect(roles).toEqual(["currentAssets", "propertyPlantAndEquipment", "investmentsAndOtherAssets", "totalNetAssets", "totalEquity"]);
    // No 固定資産合計 / 無形固定資産合計 is made from the printed parts.
    expect(roles).not.toContain("nonCurrentAssets");
    expect(roles).not.toContain("intangibleAssets");
    const data = loadStatementItems([{ source: "有価証券報告書の印字値", generatedAt: "2026-12-21", companies: { acme: block } }]);
    expect(statementItemsOf(data, "acme")?.periods[0].items).toHaveLength(5);
  });

  it("holds out a BS total that disagrees with the registered balance sheet, keeps the rest", () => {
    const company = datasetCompany();
    company.periods[0].items = [
      { role: "currentAssets", element: "jppfs_cor:CurrentAssets", label: "流動資産", amount: 80_000_000_000 },
      { role: "totalNetAssets", element: "jppfs_cor:NetAssets", label: "純資産", amount: 90_000_000_000 },
      { role: "nonControllingInterests", element: "jppfs_cor:NonControllingInterests", label: "非支配株主持分", amount: 4_000_000_000 },
    ];
    const block = convertCompany(company, "acme")!;
    const entry = {
      financialStatements: [{
        periodEnd: "2026-03-31",
        // The registered non-controlling-interests line is the income statement's: never compared.
        incomeStatement: [{ role: "non-controlling-interests", label: "非支配株主に帰属する当期純利益", amount: 1 }],
        balanceSheet: [
          { role: "total-current-assets", label: "流動資産合計", amount: 80_000_000_000 },
          { role: "total-net-assets", label: "純資産合計", amount: 91_000_000_000 },
        ],
      }],
    };
    const { block: checked, records } = crossCheck("acme", block, entry);
    expect(records).toMatchObject({ compared: 2, matched: 1 });
    expect(records.held[0]).toMatchObject({ role: "totalNetAssets", registeredAmount: 91_000_000_000 });
    expect(checked!.periods[0].items.map((i: { role: string }) => i.role)).toEqual(["currentAssets", "nonControllingInterests"]);
  });
});

describe("cash-flow lines (CF 明細)", () => {
  it("restates the extractor's CF roles and counts none of them as debt, a PL line or a BS total", () => {
    expect(CF_ROLES).toEqual(EXTRACTOR_CF_ROLES);
    expect(CF_ROLES).toHaveLength(11);
    for (const role of CF_ROLES) {
      expect(DEBT_ROLES.has(role)).toBe(false);
      expect(PL_ROLES).not.toContain(role);
      expect(BS_ROLES).not.toContain(role);
    }
    // The BS slice stops where the CF roles begin.
    expect(BS_ROLES.at(-1)).toBe("totalEquity");
    expect(STATEMENT_ITEM_ROLES.slice(-CF_ROLES.length)).toEqual(CF_ROLES);
    for (const role of CF_ROLES) expect(role in CROSSCHECK_ROLE_MAP).toBe(false);
  });

  it("copies the printed lines with their filed sign: no absolute value, no netting, no total", () => {
    const company = datasetCompany();
    company.periods[0].items = [
      { role: "depreciationAndAmortization", element: "jppfs_cor:DepreciationAndAmortizationOpeCF", label: "減価償却費、営業活動によるキャッシュ・フロー", amount: 4_000_000_000 },
      { role: "purchasesOfPropertyPlantAndEquipment", element: "jppfs_cor:PurchaseOfPropertyPlantAndEquipmentInvCF", label: "有形固定資産の取得による支出、投資活動によるキャッシュ・フロー", amount: -6_000_000_000 },
      { role: "proceedsFromLongTermBorrowings", element: "jppfs_cor:ProceedsFromLongTermLoansPayableFinCF", label: "長期借入れによる収入、財務活動によるキャッシュ・フロー", amount: 5_000_000_000 },
      { role: "repaymentsOfLongTermBorrowings", element: "jppfs_cor:RepaymentOfLongTermLoansPayableFinCF", label: "長期借入金の返済による支出、財務活動によるキャッシュ・フロー", amount: -3_000_000_000 },
      // A sign printed against the line's direction stays as filed.
      { role: "purchasesOfTreasuryStock", element: "jppfs_cor:PurchaseOfTreasuryStockFinCF", label: "自己株式の取得による支出、財務活動によるキャッシュ・フロー", amount: 1_000_000 },
      { role: "dividendsPaid", element: "jppfs_cor:CashDividendsPaidFinCF", label: "配当金の支払額、財務活動によるキャッシュ・フロー", amount: 0 },
    ];
    const block = convertCompany(company, "acme")!;
    const items = block.periods[0].items;
    expect(items.map((i: { amount: number }) => i.amount)).toEqual([4_000_000_000, -6_000_000_000, 5_000_000_000, -3_000_000_000, 1_000_000, 0]);
    // 社債の発行・償還 were not printed: absent, not zero, and no net borrowing figure appears.
    const roles = items.map((i: { role: string }) => i.role);
    expect(roles).not.toContain("proceedsFromIssuanceOfBonds");
    expect(roles).not.toContain("redemptionsOfBonds");
    expect(items).toHaveLength(6);
    const data = loadStatementItems([{ source: "有価証券報告書の印字値", generatedAt: "2026-12-21", companies: { acme: block } }]);
    expect(statementItemsOf(data, "acme")?.periods[0].items[1].amount).toBe(-6_000_000_000);
  });

  it("cross-checks a CF line only against a registered line of the same printed name", () => {
    expect(CROSSCHECK_CF_ROLE_MAP).toEqual({
      depreciationAndAmortization: ["depreciation", "減価償却費"],
      ifrsDepreciationAndAmortization: ["depreciation", "減価償却費及び償却費"],
      purchasesOfPropertyPlantAndEquipment: ["capital-expenditure", "有形固定資産の取得による支出"],
    });
    const company = datasetCompany();
    company.periods[0].items = [
      { role: "depreciationAndAmortization", element: "jppfs_cor:DepreciationAndAmortizationOpeCF", label: "減価償却費、営業活動によるキャッシュ・フロー", amount: 4_000_000_000 },
      { role: "purchasesOfPropertyPlantAndEquipment", element: "jppfs_cor:PurchaseOfPropertyPlantAndEquipmentInvCF", label: "有形固定資産の取得による支出、投資活動によるキャッシュ・フロー", amount: -6_000_000_000 },
    ];
    const block = convertCompany(company, "acme")!;
    const statements = (capexLabel: string, capex: number) => ({
      financialStatements: [{
        periodEnd: "2026-03-31", incomeStatement: [], balanceSheet: [],
        cashFlowStatement: [
          { role: "depreciation", label: "減価償却費", amount: 4_000_000_000 },
          { role: "capital-expenditure", label: capexLabel, amount: capex },
        ],
      }],
    });
    // A registered 固定資産の取得による支出 is another line: not compared, the item stays.
    const other = crossCheck("acme", block, statements("固定資産の取得による支出", -9_000_000_000));
    expect(other.records).toMatchObject({ compared: 1, matched: 1, held: [] });
    expect(other.block!.periods[0].items).toHaveLength(2);
    // The same printed line disagreeing beyond rounding is held out; the registered value is not touched.
    const entry = statements("有形固定資産の取得による支出", -6_500_000_000);
    const same = crossCheck("acme", block, entry);
    expect(same.records).toMatchObject({ compared: 2, matched: 1 });
    expect(same.records.held[0]).toMatchObject({ role: "purchasesOfPropertyPlantAndEquipment", amount: -6_000_000_000, registeredAmount: -6_500_000_000 });
    expect(same.block!.periods[0].items.map((i: { role: string }) => i.role)).toEqual(["depreciationAndAmortization"]);
    expect(entry.financialStatements[0].cashFlowStatement[1].amount).toBe(-6_500_000_000);
  });
});

describe("release line and sharding", () => {
  it("mirrors isReleased: published, listed needs-attention/figures-only only", () => {
    const lists = {
      withNotes: new Set(["noted"]),
      withPrintedBlanks: new Set(["blank"]),
      figuresOnly: new Set(["figures"]),
    };
    expect(isReleasedId("any", "published", lists)).toBe(true);
    expect(isReleasedId("noted", "needs-attention", lists)).toBe(true);
    expect(isReleasedId("blank", "needs-attention", lists)).toBe(true);
    expect(isReleasedId("other", "needs-attention", lists)).toBe(false);
    expect(isReleasedId("figures", "figures-only", lists)).toBe(true);
    expect(isReleasedId("other", "figures-only", lists)).toBe(false);
  });

  it("packs shards within the byte budget, deterministically", () => {
    const entries: [string, unknown][] = Array.from({ length: 10 }, (_, i) => [
      `c${i}`,
      { periods: [{ fiscalYear: "2026年3月期", items: [{ amount: i }] }] },
    ]);
    const serialize = (companies: Record<string, unknown>) => JSON.stringify({ companies });
    const shards = packShards(entries, serialize, 200);
    expect(shards.length).toBeGreaterThan(1);
    for (const shard of shards) {
      expect(Buffer.byteLength(serialize(shard), "utf8")).toBeLessThanOrEqual(200);
    }
    expect(packShards(entries, serialize, 200)).toEqual(shards);
  });
});

describe("loadStatementItems", () => {
  const shard = (companies: Record<string, unknown>) => ({
    source: "有価証券報告書の印字値",
    generatedAt: "2026-12-21",
    companies,
  });
  const block = () => convertCompany(datasetCompany(), "acme");

  it("merges shards and reads one company", () => {
    const data = loadStatementItems([shard({ acme: block() }), shard({})]);
    expect(statementItemsOf(data, "acme")?.periods[0].items[0].amount).toBe(8_000_000_000);
    expect(statementItemsOf(data, "missing")).toBeUndefined();
  });

  it("refuses duplicate company ids and a malformed shard", () => {
    expect(() => loadStatementItems([shard({ acme: block() }), shard({ acme: block() })])).toThrow(/duplicate/);
    const bad = shard({ acme: { periods: [{ fiscalYear: "2026年3月期" }] } });
    expect(() => loadStatementItems([bad])).toThrow(/statement-items-0\.json/);
  });
});
