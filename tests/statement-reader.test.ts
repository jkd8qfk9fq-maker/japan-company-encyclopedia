import { describe, expect, it } from "vitest";
import { addMissingYears, lacksNewestStatements, readYear } from "../scripts/research/statement-details.mjs";

/** JCE-364: what the statement reader takes, and what it must still refuse. */

const M = 1_000_000;
type Row = Record<string, string>;
const row = (element: string, label: string, amount: number, context: string): Row => ({ 要素ID: `jppfs_cor:${element}`, 項目名: label, 値: String(amount), 単位: "円", コンテキストID: context });

const record = (over: object = {}) => ({
  fiscalYear: "2026年3月期", periodEnd: "2026-03-31", accountingStandard: "jgaap",
  revenue: 1000 * M, profit: 100 * M, profitLabel: "経常利益", netIncome: 60 * M, netIncomeLabel: "親会社株主に帰属する当期純利益",
  totalAssets: 900 * M, netAssets: 500 * M, ...over,
});

function filing({ member = "", revenue = "NetSales", revenueLabel = "売上高", assets = 900 * M, deferred = 0, sgaItems = [150 * M] } = {}): Row[] {
  const d = `CurrentYearDuration${member}`;
  const i = `CurrentYearInstant${member}`;
  return [
    row(revenue, revenueLabel, 1000 * M, d),
    row("SellingGeneralAndAdministrativeExpenses", "販売費及び一般管理費", 200 * M, d),
    ...sgaItems.map((amount, n) => row(`Item${n}SGA`, `費目${n}、販売費及び一般管理費`, amount, d)),
    row("OrdinaryIncome", "経常利益又は経常損失（△）", 100 * M, d),
    row("ProfitLoss", "当期純利益又は当期純損失（△）", 60 * M, d),
    ...(member ? [] : [row("ProfitLossAttributableToOwnersOfParent", "親会社株主に帰属する当期純利益", 60 * M, d)]),
    row("CurrentAssets", "流動資産", 500 * M, i),
    row("NoncurrentAssets", "固定資産", 380 * M, i),
    ...(deferred ? [row("DeferredAssets", "繰延資産", deferred, i)] : []),
    row("Assets", "資産", assets, i),
    row("NetAssets", "純資産", 500 * M, i),
  ];
}

const amountOf = (lines: { role: string; amount: number }[] | undefined, role: string) => lines?.find((l) => l.role === role)?.amount;

describe("the full-statement reader", () => {
  const solo = { revenueBasis: "提出会社単体（連結財務諸表を作成していないため）", netIncomeLabel: "当期純利益" };

  it("reads the filer's own statements only where the entry's record is itself 単体, and marks the block", () => {
    const rows = filing({ member: "_NonConsolidatedMember", deferred: 20 * M });
    const read = readYear(rows, "CurrentYear", record(solo));
    expect(read.block?.consolidated).toBe(false);
    expect(amountOf(read.block?.incomeStatement, "net-income")).toBe(60 * M);
    // A company whose record is consolidated is never given the parent's own figures.
    expect(readYear(rows, "CurrentYear", record()).block).toBeUndefined();
    expect(readYear(filing({ deferred: 20 * M }), "CurrentYear", record()).block).not.toHaveProperty("consolidated");
  });

  it("closes the assets with 繰延資産 where the filer prints one, and still refuses a total that does not close", () => {
    expect(amountOf(readYear(filing({ deferred: 20 * M }), "CurrentYear", record()).block?.balanceSheet, "deferred-assets")).toBe(20 * M);
    expect(readYear(filing(), "CurrentYear", record()).reason).toContain("流動資産＋固定資産＝総資産");
    expect(readYear(filing({ deferred: 10 * M }), "CurrentYear", record()).reason).toContain("繰延資産");
  });

  it("takes the revenue row whose amount is the entry's revenue, and refuses one that is not", () => {
    const bank = filing({ deferred: 20 * M, revenue: "OrdinaryIncomeBNK", revenueLabel: "経常収益" });
    expect(readYear(bank, "CurrentYear", record()).block?.incomeStatement[0]).toEqual({ role: "revenue", label: "経常収益", amount: 1000 * M });
    const part = [row("NetSales", "売上高", 700 * M, "CurrentYearDuration"), ...filing({ deferred: 20 * M, revenue: "OperatingRevenueRWY", revenueLabel: "営業収益" })];
    expect(amountOf(readYear(part, "CurrentYear", record()).block?.incomeStatement, "revenue")).toBe(1000 * M);
    expect(readYear(filing({ deferred: 20 * M }), "CurrentYear", record({ revenue: 999 * M })).reason).toContain("売上");
  });

  it("drops 販管費 items that add up to more than the printed total, and keeps the total", () => {
    const read = readYear(filing({ deferred: 20 * M, sgaItems: [150 * M, 90 * M] }), "CurrentYear", record());
    expect(read.block?.incomeStatement.some((l: { role: string }) => l.role === "sga-item")).toBe(false);
    expect(amountOf(read.block?.incomeStatement, "selling-general-and-administrative-expenses")).toBe(200 * M);
    expect(read.notes?.join()).toContain("販管費の内訳は付けない");
  });

  it("refuses a year without the row its entry names (親会社株主に帰属する純利益)", () => {
    const rows = filing({ deferred: 20 * M }).filter((r) => !r["要素ID"].includes("OwnersOfParent"));
    expect(readYear(rows, "CurrentYear", record()).reason).toContain("純利益");
  });
});

describe("an entry whose newest year has no statements (JCE-387)", () => {
  const years = (...ends: string[]) => ends.map((periodEnd) => ({ periodEnd }));
  it("is picked whether it holds older years or none", () => {
    expect(lacksNewestStatements({ financials: years("2025-03-31", "2026-03-31"), financialStatements: years("2025-03-31") })).toBe(true);
    expect(lacksNewestStatements({ financials: years("2026-03-31") })).toBe(true);
    expect(lacksNewestStatements({ financials: years("2026-03-31", "2025-03-31"), financialStatements: years("2026-03-31") })).toBe(false);
  });
  it("gains only the years it lacks: what is on file is never replaced", () => {
    const have = [{ periodEnd: "2025-03-31", docId: "S100OLD1" }];
    const built = [{ periodEnd: "2025-03-31", docId: "S100NEW1" }, { periodEnd: "2026-03-31", docId: "S100NEW1" }];
    expect(addMissingYears(have, built)).toEqual([have[0], built[1]]);
  });
});
