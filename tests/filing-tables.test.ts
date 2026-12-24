import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { entryNamed, filingTables, filingTablesOf, legalNameKey } from "@/lib/filing-tables-data";
import { readCustomers, readHoldings, readPrice, yearMonth } from "../scripts/pipeline/filing-tables.mjs";

const table = (rows: string[][]) => ({ type: "table", rows });
const text = (t: string) => ({ type: "paragraph", text: t });

describe("reading the filing's tables (JCE-342, JCE-369)", () => {
  it("reads the yearly high and low as printed, and refuses a table of another year", () => {
    const rows = [["決算年月", "", "令和7年３月", "令和8年３月"], ["最高株価", "（円）", "－", "4,125※810"], ["最低株価", "（円）", "－", "2,562※657"]];
    expect(readPrice([[table(rows)]], "2026-03-31")).toEqual({ value: [{ period: "2026-03", high: "4,125※810", low: "2,562※657" }] });
    expect(readPrice([[table(rows)]], "2025-12-31")).toHaveProperty("reason");
    expect(readPrice([[table([rows[0], rows[2].with(0, "最高株価"), rows[1].with(0, "最低株価")])]], "2026-03-31")).toHaveProperty("reason");
    expect(yearMonth("令和元年５月")).toBe("2019-05");
  });

  it("reads this year's customers in yen, and tells none stated from not read", () => {
    const block = (amount: string) => [text("（単位：千円）"), table([["顧客の名称又は氏名", "売上高", "関連するセグメント名"], ["㈱例 （注）１", amount, "部品"], ["山田　太郎", "300,000", "部品"]])];
    expect(readCustomers([block("1"), block("400,000")], 1_000_000_000)).toEqual({
      value: [{ name: "(株)例", amount: 400_000_000, segment: "部品" }, { name: "個人", amount: 300_000_000, segment: "部品" }],
    });
    // A misread unit is over the whole revenue; one block does not say which year it is.
    expect(readCustomers([block("1"), block("400,000")], 1_000_000)).toHaveProperty("reason");
    expect(readCustomers([block("400,000")], 1_000_000_000)).toHaveProperty("reason");
    expect(readCustomers([[], [text("売上高の10％以上を占める相手先がないため、記載はありません。")]], 1)).toEqual({ value: [] });
    expect(readCustomers(undefined, 1)).toHaveProperty("reason");
  });

  it("keeps a dash of a holding as null, not zero", () => {
    const e = (name: string) => `${name}DetailsOfSpecifiedInvestmentReportingCompany`;
    expect(readHoldings([
      [e("NameOfSecurities"), "CurrentYearInstant_Row1Member", "例&amp;例㈱"],
      [e("BookValue"), "CurrentYearInstant_Row1Member", "－"],
      [e("BookValue"), "Prior1YearInstant_Row1Member", "5000000"],
      [e("WhetherIssuer"), "CurrentYearInstant_Row1Member", "無(注)２"],
    ])).toEqual({ value: [{ name: "例&例(株)", shares: null, amount: null, priorShares: null, priorAmount: 5_000_000, mutual: false }] });
  });
});

describe("the registered tables", () => {
  const byId = new Map(companies.map((c) => [c.id, c]));

  it("belong to an entry and to the filing its newest year cites", () => {
    const stale: string[] = [];
    for (const [id, tables] of Object.entries(filingTables)) {
      const company = byId.get(id);
      expect(company, id).toBeDefined();
      if (!company!.sources.some((s) => (s.docId ?? s.url ?? "").includes(tables.docId))) stale.push(id);
      for (const c of tables.customers ?? []) expect(c.amount, id).toBeLessThanOrEqual(company!.financials.find((f) => f.periodEnd === tables.periodEnd)?.revenue ?? 0);
    }
    expect(stale).toEqual([]);
  });

  it("link a name only when the whole legal name is the same", () => {
    expect(entryNamed("トヨタ自動車㈱")?.id).toBe("toyota");
    expect(entryNamed("トヨタ自動車グループ")).toBeNull();
    expect(legalNameKey("株式会社東名")).not.toBe(legalNameKey("東名株式会社"));
    const toyota = filingTablesOf("toyota");
    expect(toyota.sellers.length).toBeGreaterThan(20);
    expect(toyota.sellers.every((s) => s.company.id !== "toyota")).toBe(true);
  });
});
