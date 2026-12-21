import { describe, expect, it } from "vitest";
import {
  convertCompany,
  crossCheck,
  isReleasedId,
  packShards,
} from "../scripts/research/register-statement-items.mjs";
import { loadStatementItems, statementItemsOf } from "@/lib/statement-items-data";
import { STATEMENT_ITEM_ROLES } from "@/types/statement-items";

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
