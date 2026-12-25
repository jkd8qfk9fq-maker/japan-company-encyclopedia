import { describe, expect, it } from "vitest";
import { cashRows } from "../scripts/pipeline/summary-cash-flows.mjs";

const year = (periodEnd: string, more: object = {}) => ({ periodEnd, sourceIds: ["yuho"], accountingStandard: "jgaap", ...more });
const entry = (financials: object[], statements: object[] = []) => ({ financials, financialStatements: statements, sources: [{ id: "yuho", url: "https://example.jp/S100AAAA.pdf", docId: "S100AAAA" }] });
const fact = (what: string, context: string, value: string, standard = ""): [string, string, string] => [`NetCashProvidedByUsedIn${what}Activities${standard}SummaryOfBusinessResults`, context, value];
const filing = (facts: [string, string, string][]) => ({ docId: "S100AAAA", periodEnd: "2026-02-28", facts });

describe("the cash rows of 主要な経営指標等の推移 (JCE-406)", () => {
  it("takes each year by its own column, February included", () => {
    const read = cashRows(entry([year("2025-02-28"), year("2024-02-29"), year("2026-02-28")]), filing([fact("Financing", "CurrentYearDuration", "-5"), fact("Financing", "Prior1YearDuration", "7"), fact("Financing", "Prior2YearDuration", "－")]));
    expect(read).toEqual({ restated: 0, rows: [{ periodEnd: "2026-02-28", values: { financingCashFlow: -5 } }, { periodEnd: "2025-02-28", values: { financingCashFlow: 7 } }] });
  });
  it("never gives a group its filing company's figure, nor one standard the other's", () => {
    const facts = [fact("Operating", "CurrentYearDuration_NonConsolidatedMember", "1"), fact("Operating", "CurrentYearDuration", "2", "IFRS")];
    expect(cashRows(entry([year("2026-02-28")]), filing(facts))).toHaveProperty("reason");
    expect(cashRows(entry([year("2026-02-28", { revenueBasis: "提出会社単体" })]), filing(facts))).toMatchObject({ rows: [{ values: { operatingCashFlow: 1 } }] });
  });
  it("stops at a change of year end", () => {
    const read = cashRows(entry([year("2026-02-28"), year("2025-03-31")]), filing([fact("Operating", "CurrentYearDuration", "1"), fact("Operating", "Prior1YearDuration", "2")]));
    expect(read).toMatchObject({ rows: [{ periodEnd: "2026-02-28" }] });
    expect((read as { rows: unknown[] }).rows).toHaveLength(1);
  });
  it("leaves a restated year out, and the company when a registered amount differs", () => {
    const statement = (amount: number) => [{ periodEnd: "2026-02-28", cashFlowStatement: [{ label: "営業", amount, role: "operating-cash-flow" }] }];
    const facts = [fact("Operating", "CurrentYearDuration", "10"), fact("Financing", "CurrentYearDuration", "3")];
    expect(cashRows(entry([year("2026-02-28")], statement(11)), filing(facts))).toHaveProperty("reason");
    expect(cashRows(entry([year("2026-02-28")], statement(10)), filing(facts))).toMatchObject({ rows: [{ values: { operatingCashFlow: 10, financingCashFlow: 3 } }] });
    expect(cashRows(entry([year("2026-02-28", { financingCashFlow: 4 })]), filing(facts))).toEqual({ reason: "登録済みの値と違う" });
  });
  it("wants the filing the record cites", () => {
    expect(cashRows(entry([year("2026-02-28", { sourceIds: ["other"] })]), filing([fact("Operating", "CurrentYearDuration", "1")]))).toHaveProperty("reason");
  });
});
