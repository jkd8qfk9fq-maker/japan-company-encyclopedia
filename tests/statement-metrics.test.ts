import { describe, expect, it } from "vitest";
import { reportMetrics } from "../src/lib/report-metrics";
import { STATEMENT_METRICS } from "../src/lib/statement-metrics";
import { figureEn } from "../src/lib/figure-en";
import { UI_DICTIONARY_EN } from "../src/lib/ui-dictionary-en";
import type { Company, FinancialRecord, FinancialStatements } from "../src/types/company";
import nintendo from "../src/data/companies/nintendo.json";

/**
 * The statement metrics (JCE-347): each is arithmetic on printed rows, and one missing or ambiguous row leaves the
 * metric out — a wrong ROE beside a real company name is worse than none.
 */

const line = (role: string, amount: number, label: string = role) => ({ role, label, amount });
type Lines = Record<string, number>;
const IS: Lines = { revenue: 1000, "cost-of-sales": 600, "operating-income": 100, "net-income-attributable-to-parent": 60 };
const BS: Lines = {
  "accounts-receivable": 100, inventories: 60, "accounts-payable": 30, "cash-and-deposits": 300, "total-current-assets": 500, "total-current-liabilities": 250,
  "total-assets": 1200, "total-liabilities": 500, "total-shareholders-equity": 600, "accumulated-other-comprehensive-income": 40,
  "non-controlling-interests": 60, "total-net-assets": 700,
};
const CF: Lines = { "operating-cash-flow": 90, "investing-cash-flow": -40, "capital-expenditure": -30 };
const M = 1_000_000;
const NAMES: Record<string, string> = { "accounts-receivable": "売掛金", "accounts-payable": "買掛金" };
const rows = (o: Lines) => Object.entries(o).filter(([, v]) => !Number.isNaN(v)).map(([k, v]) => line(k, v * M, NAMES[k]));

const year = (y: number, over: { is?: Lines; bs?: Lines; cf?: Lines } = {}) =>
  ({
    fiscalYear: `${y}年3月期`, periodEnd: `${y}-03-31`, sourceIds: ["s"],
    incomeStatement: rows({ ...IS, ...over.is }), balanceSheet: rows({ ...BS, ...over.bs }), cashFlowStatement: rows({ ...CF, ...over.cf }),
  }) as unknown as FinancialStatements;
const record = (y: number, over: Partial<FinancialRecord> = {}) =>
  ({
    fiscalYear: `${y}年3月期`, periodEnd: `${y}-03-31`, revenue: 1000 * M, revenueLabel: "売上高", profit: 100 * M, profitLabel: "経常利益",
    netIncome: 60 * M, netIncomeLabel: "当期純利益", totalAssets: 1200 * M, netAssets: 700 * M, employees: 10, currency: "JPY",
    accountingStandard: "jgaap", sourceIds: ["s"], ...over,
  }) as FinancialRecord;
const company = (statements: FinancialStatements[], financials = [record(2025), record(2026)], id = "c") =>
  ({ id, name: id, industries: [{ industryId: "retail", primary: true }], financials, financialStatements: statements, businesses: [], sources: [] }) as unknown as Company;

const read = (c: Company, key: string) => STATEMENT_METRICS.find((m) => m.key === key)!.read(c)?.value ?? null;

describe("statement metrics", () => {
  const plain = company([year(2025, { bs: { "total-shareholders-equity": 500, "total-net-assets": 600 } }), year(2026)]);

  it("computes on the printed rows, with the average of two year-ends for ROE and ROA", () => {
    expect(read(plain, "roe")).toBeCloseTo(60 / ((640 + 540) / 2));
    expect(read(plain, "roa")).toBeCloseTo(60 / 1200);
    expect(read(plain, "operating-margin")).toBeCloseTo(0.1);
    expect(read(plain, "fcf")).toBe(50 * M);
    expect(read(plain, "current-ratio")).toBeCloseTo(2);
    expect(read(plain, "liabilities-to-equity")).toBeCloseTo(500 / 640);
    expect(read(plain, "cash-conversion-cycle")).toBeCloseTo((100 / 1000 + 60 / 600 - 30 / 600) * 365);
  });

  it("does not take the minority's share of profit for the minority's share of equity: both rows carry one role", () => {
    const c = company([year(2025, { is: { "non-controlling-interests": 5 } }), year(2026, { is: { "non-controlling-interests": 5 } })]);
    expect(read(c, "roe")).toBeCloseTo(60 / 640);
  });

  it("reads Nintendo's ROE as its own balance sheets give it", () => {
    expect(read(nintendo as unknown as Company, "roe")).not.toBeNull();
  });

  it("leaves ROE out when the parts of net assets do not add up, or the year before is missing", () => {
    expect(read(company([year(2025), year(2026, { bs: { "total-net-assets": 730 } })]), "roe")).toBeNull();
    expect(read(company([year(2026)]), "roe")).toBeNull();
    expect(read(company([year(2025), year(2026)], [record(2025, { accountingStandard: "ifrs" }), record(2026)]), "roe")).toBeNull();
  });

  it("leaves a metric out when its row is absent, and when the statements do not reach the newest year", () => {
    expect(read(company([year(2025), year(2026, { cf: { "investing-cash-flow": NaN } })]), "fcf")).toBeNull();
    expect(read(company([year(2024), year(2025)]), "roa")).toBeNull();
  });

  it("computes ROIC and net debt from the two schedules, and nothing where they were not read (JCE-407)", () => {
    const is = { "income-before-income-taxes": 100, "income-taxes": 30 };
    const debt = (periodEnd: string) => ({ interestBearingDebt: { fiscalYear: "f", periodEnd, borrowings: { opening: 200 * M, closing: 250 * M }, bonds: { opening: 100 * M, closing: 50 * M }, sourceIds: ["d"] } });
    const base = company([year(2025), year(2026, { is, cf: { depreciation: 20 } })]);
    const c = { ...base, ...debt("2026-03-31") } as Company;
    expect(read(c, "roic")).toBeCloseTo(70 / 1000);
    expect(read(c, "interest-bearing-debt")).toBe(300 * M);
    expect(read(c, "net-debt")).toBe(0);
    expect(read(c, "debt-to-ebitda")).toBeCloseTo(300 / 120);
    expect(STATEMENT_METRICS.find((m) => m.key === "roic")!.read(c)!.sourceIds).toEqual(["s", "d"]);
    for (const other of [base, { ...base, ...debt("2025-03-31") } as Company, { ...c, industries: [{ industryId: "finance", primary: true }] } as Company])
      for (const key of ["roic", "interest-bearing-debt", "net-debt", "debt-to-ebitda", "borrowing-cost"]) expect(read(other, key), key).toBeNull();
    const oneOff = { ...company([year(2025), year(2026, { is: { ...is, "income-taxes": 90 } })]), ...debt("2026-03-31") } as Company;
    expect(read(oneOff, "roic")).toBeNull();
  });

  it("divides net debt by equity and takes the tax off the interest, and gives neither where a part is missing (JCE-469)", () => {
    const statements = (over: Lines = {}, equity: Lines = {}) => {
      const s = year(2026, { is: { "income-before-income-taxes": 100, "income-taxes": 30, ...over }, bs: equity });
      return [year(2025), { ...s, incomeStatement: [...s.incomeStatement, line("non-operating-expense-item", 6 * M, "支払利息")] } as FinancialStatements];
    };
    const debt = { interestBearingDebt: { fiscalYear: "f", periodEnd: "2026-03-31", borrowings: { opening: 200 * M, closing: 400 * M }, bonds: { opening: 0, closing: 0 }, sourceIds: ["d"] } };
    const c = { ...company(statements()), ...debt } as Company;
    expect(read(c, "net-debt-to-equity")).toBeCloseTo((400 - 300) / 640);
    expect(read(c, "borrowing-cost-after-tax")).toBeCloseTo((6 / 300) * 0.7);
    // More cash than debt is a minus, not a gap; equity below zero is no base for a ratio.
    expect(read({ ...company(statements({}, { "cash-and-deposits": 500 })), ...debt } as Company, "net-debt-to-equity")).toBeCloseTo(-100 / 640);
    expect(read({ ...company(statements({}, { "total-shareholders-equity": -100, "total-net-assets": 0 })), ...debt } as Company, "net-debt-to-equity")).toBeNull();
    for (const other of [company(statements()), { ...company(statements({ "income-taxes": 90 })), ...debt } as Company, { ...company(statements({ "income-before-income-taxes": -10 })), ...debt } as Company])
      expect(read(other, "borrowing-cost-after-tax")).toBeNull();
  });

  it("does not call a part of a balance the whole of it (JCE-393)", () => {
    const named = (label: string, extra: unknown[] = [], total = 260) => {
      const y = [year(2025), year(2026)];
      for (const s of y) (s as { balanceSheet: unknown[] }).balanceSheet = [...s.balanceSheet.filter((l) => !["accounts-receivable", "cash-and-deposits", "total-current-assets"].includes(l.role)), line("accounts-receivable", 100 * M, label), line("cash-and-deposits", 100 * M), line("total-current-assets", total * M), ...extra];
      return company(y);
    };
    expect(read(named("売掛金"), "receivable-days")).toBeCloseTo(36.5);
    expect(read(named("受取手形"), "receivable-days")).toBeNull(); // bills alone: the main row was not read
    expect(read(named("売掛金", [], 400), "receivable-days")).toBeNull(); // more unread than the balance itself
    // The balance sheet's row beside the note's breakdown of it: the row, once.
    expect(read(named("受取手形及び売掛金", [line("accounts-receivable", 30 * M, "受取手形"), line("accounts-receivable", 70 * M, "売掛金")]), "receivable-days")).toBeCloseTo(36.5);
    expect(read(named("受取手形及び売掛金", [line("accounts-receivable", 30 * M, "受取手形")]), "receivable-days")).toBeNull();
  });

  it("gives no day count on a cost of sales that does not carry the business", () => {
    const c = company([year(2025), year(2026, { is: { "cost-of-sales": 50 } })]);
    expect(read(c, "payable-days")).toBeNull();
    expect(read(c, "inventory-days")).toBeNull();
    expect(read(c, "receivable-days")).toBeCloseTo(36.5);
  });

  it("ranks ROE only beside the same accounting standard, and never ranks an amount of cash", () => {
    const peers = [1, 2, 3, 4, 5].map((n) => company([year(2025), year(2026, { is: { "net-income-attributable-to-parent": n * 10 } })], undefined, `p${n}`));
    const other = company([year(2025), year(2026)], [record(2025, { accountingStandard: "ifrs" }), record(2026, { accountingStandard: "ifrs" })], "i");
    const metrics = reportMetrics(plain, [plain, ...peers, other]).metrics;
    expect(metrics.find((m) => m.key === "roe")!.industry!.members).toBe(6);
    const fcf = metrics.find((m) => m.key === "fcf")!;
    expect(fcf.industry).toBeNull();
    expect(fcf.positioned).toBe(false);
  });

  it("writes multiples and day counts in English, and leaves a day of the month alone", () => {
    expect(figureEn("0.61倍")).toBe("0.61×");
    expect(figureEn("197.8日")).toBe("197.8 days");
    expect(figureEn("31日")).toBe("31日");
  });

  it("has an English name and formula for every metric", () => {
    for (const m of STATEMENT_METRICS) {
      expect(UI_DICTIONARY_EN[m.title], m.title).toBeTruthy();
      expect(UI_DICTIONARY_EN[m.formula], m.formula).toBeTruthy();
    }
  });
});
