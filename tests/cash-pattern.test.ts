import { describe, expect, it } from "vitest";
import { runDecompModule } from "../src/lib/analysis-decomposition";
import { UI_DICTIONARY_EN } from "../src/lib/ui-dictionary-en";
import type { Company, FinancialRecord } from "../src/types/company";

/** JCE-396: the cash-flow pattern and what moved apart from sales — facts of one filing, with no verdict in the words. */
const record = (y: number, over: Partial<FinancialRecord> = {}) =>
  ({ fiscalYear: `${y}年3月期`, periodEnd: `${y}-03-31`, revenue: y === 2026 ? 1100 : 1000, revenueLabel: "売上高", employees: y === 2026 ? 120 : 100, accountingStandard: "jgaap", sourceIds: ["s"], ...over }) as FinancialRecord;
const statement = (y: number, receivables: number) => ({
  fiscalYear: `${y}年3月期`, periodEnd: `${y}-03-31`, sourceIds: ["s"], cashFlowStatement: [],
  incomeStatement: [{ role: "revenue", label: "売上高", amount: y === 2026 ? 1100 : 1000 }],
  balanceSheet: [{ role: "accounts-receivable", label: "売掛金", amount: receivables }, { role: "total-current-assets", label: "流動資産合計", amount: receivables }],
});
const company = (financials: FinancialRecord[], receivables = [100, 150], industryId = "retail") =>
  ({ id: "c", industries: [{ industryId, primary: true }], financials, financialStatements: [statement(2025, receivables[0]!), statement(2026, receivables[1]!)], businesses: [] }) as unknown as Company;
const run = (id: string, c: Company) => runDecompModule(id, c, [c]);
const JUDGMENT = /優良|健全|危険|悪化|好調|不正|粉飾|割安/;

describe("cash-flow pattern", () => {
  const flows = (o: number, i: number, f: number) => company([record(2025), record(2026, { operatingCashFlow: o, investingCashFlow: i, financingCashFlow: f })]);

  it("prints the three figures and says in words what each sign means, in both languages", () => {
    for (const o of [90, -90]) for (const i of [40, -40]) for (const f of [20, -20]) {
      const r = run("c3", flows(o, i, f));
      if (r.status !== "ok") throw new Error(r.reason);
      expect(r.group.rows.map((x) => x.value)).toEqual([o, i, f]);
      expect(r.group.note).toContain(o > 0 ? "営業活動ではお金が入り" : "営業活動ではお金が出ていき");
      expect(r.group.note).not.toMatch(JUDGMENT);
      expect(UI_DICTIONARY_EN[r.group.note!]).toContain(o > 0 ? "operations brought cash in" : "operations used cash");
      expect(UI_DICTIONARY_EN[r.group.note!]).toContain(f > 0 ? "financing brought" : "financing used");
    }
  });

  it("says nothing without all three, or for a bank", () => {
    expect(run("c3", company([record(2025), record(2026, { operatingCashFlow: 90, investingCashFlow: -40 })])).status).toBe("suppressed");
    expect(run("c3", { ...flows(90, -40, -20), industries: [{ industryId: "finance", primary: true }] } as Company).status).toBe("suppressed");
  });
});

describe("what moved apart from sales", () => {
  it("is the line's own change less that of sales", () => {
    const r = run("c4", company([record(2025), record(2026)]));
    if (r.status !== "ok") throw new Error(r.reason);
    expect(r.group.rows.map((x) => [x.key, Math.round(x.value * 1000) / 1000])).toEqual([["c4-receivables", 0.4], ["c4-employees", 0.1]]);
    expect(r.group.note).not.toMatch(JUDGMENT);
    for (const s of [r.group.title, r.group.note!, ...r.group.rows.flatMap((x) => [x.title, x.formula])]) expect(UI_DICTIONARY_EN[s], s).toBeTruthy();
  });

  it("leaves out a rate off a tiny base, and a year that cannot be compared", () => {
    const r = run("c4", company([record(2025), record(2026)], [10, 150]));
    expect(r.status === "ok" && r.group.rows.map((x) => x.key)).toEqual(["c4-employees"]);
    expect(run("c4", company([record(2025, { accountingStandard: "ifrs" }), record(2026)])).status).toBe("suppressed");
  });
});

describe("revenue as 100 yen (JCE-400)", () => {
  const with100 = (rows: [string, number][], netIncome = 30_000_000) => {
    const c = company([record(2025), record(2026, { netIncome } as Partial<FinancialRecord>)]);
    c.financialStatements!.at(-1)!.incomeStatement = rows.map(([role, amount]) => ({ role, label: role, amount })) as never;
    return c;
  };
  const rows: [string, number][] = [["revenue", 900_000_000], ["cost-of-sales", 599_000_000], ["selling-general-and-administrative-expenses", 226_000_000], ["operating-income", 75_000_000]];
  it("gives whole yen that add up to 100", () => {
    const r = run("c5", with100(rows));
    if (r.status !== "ok") throw new Error(r.reason);
    const [cost, sga, operating, net] = r.group.rows.map((x) => x.value);
    expect([cost! + sga! + operating!, operating, net]).toEqual([100, 8, 3]);
    expect(r.group.note).not.toMatch(JUDGMENT);
    for (const text of [r.group.title, r.group.note!, ...r.group.rows.flatMap((x) => [x.title, x.formula])]) expect(UI_DICTIONARY_EN[text], text).toBeTruthy();
  });
  it("says nothing when the rows do not close or one is missing", () => {
    expect(run("c5", with100([...rows.slice(0, 3), ["operating-income", 95_000_000]])).status).toBe("suppressed");
    expect(run("c5", with100(rows.slice(0, 3))).status).toBe("suppressed");
  });
});
