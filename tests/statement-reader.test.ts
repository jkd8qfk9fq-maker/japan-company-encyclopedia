import { describe, expect, it } from "vitest";
import { samePrinted as samePrintedInSuite } from "@/lib/content/integrity";
import { addMissingYears, lacksNewestStatements, lacksRecentStatements, readYear, samePrinted } from "../scripts/research/statement-details.mjs";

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

  // JCE-451: rows filers print beside 販管費 or below 売上原価 close the stage with their own amount; any other gap is still refused.
  it("closes a stage with the named rows printed inside it, and refuses the gap when they do not add up", () => {
    const d = "CurrentYearDuration";
    const staged = (extra: Row[]) => [...filing({ deferred: 20 * M }), row("CostOfSales", "売上原価", 600 * M, d), row("GrossProfit", "売上総利益", 400 * M, d), row("OperatingIncome", "営業利益", 170 * M, d), ...extra];
    const reason = (extra: Row[]) => readYear(staged(extra), "CurrentYear", record()).reason;
    expect(reason([])).toContain("粗利−販管費＝営業利益");
    expect(reason([row("ExplorationExpenses", "", 30 * M, d)])).toBeUndefined();
    expect(reason([row("ExplorationExpenses", "", 20 * M, d)])).toContain("粗利−販管費＝営業利益");
    expect(reason([row("GrossProfitNetGP", "差引売上総利益", 370 * M, d)])).toBeUndefined();
    expect(reason([row("GrossProfitNetGP", "差引売上総利益", 380 * M, d)])).toContain("差引売上総利益");
  });

  it("turns the sign of 非支配持分 only where the profit closes with it turned", () => {
    const nci = (amount: number) => readYear([...filing({ deferred: 20 * M }).map((r) => (r["要素ID"] === "jppfs_cor:ProfitLoss" ? { ...r, 値: String(70 * M) } : r)),
      row("ProfitLossAttributableToNonControllingInterests", "非支配株主に帰属する当期純利益又は非支配株主に帰属する当期純損失（△）", amount, "CurrentYearDuration")], "CurrentYear", record());
    expect(nci(-10 * M).block?.incomeStatement.find((l: { role: string }) => l.role === "non-controlling-interests")).toEqual({ role: "non-controlling-interests", label: "非支配株主に帰属する当期純利益", amount: 10 * M });
    expect(nci(10 * M).reason).toBeUndefined();
    expect(nci(-20 * M).reason).toContain("非支配帰属");
  });

  it("reads only the IFRS rows where a 単体 filer prints both sets of statements", () => {
    const m = "_NonConsolidatedMember";
    const [d, i] = [`CurrentYearDuration${m}`, `CurrentYearInstant${m}`];
    const rows = [...filing({ member: m, deferred: 20 * M }),
      row("RevenueIFRS", "売上収益（IFRS）", 1000 * M, d), row("OperatingProfitLossIFRS", "営業利益（△損失）（IFRS）", 120 * M, d), row("ProfitLossBeforeTaxIFRS", "税引前利益（△損失）（IFRS）", 110 * M, d),
      row("ProfitLossIFRS", "当期利益（△損失）（IFRS）", 80 * M, d), row("AssetsIFRS", "資産（IFRS）", 950 * M, i), row("EquityIFRS", "資本（IFRS）", 520 * M, i)];
    const read = readYear(rows, "CurrentYear", record({ ...solo, accountingStandard: "ifrs", profit: 110 * M, profitLabel: "税引前利益", netIncome: 80 * M, netIncomeLabel: "当期利益又は親会社の所有者に帰属する当期利益", totalAssets: 950 * M, netAssets: 520 * M }));
    expect(amountOf(read.block?.incomeStatement, "net-income")).toBe(80 * M);
    expect(amountOf(read.block?.incomeStatement, "ordinary-income")).toBeUndefined();
    expect(amountOf(read.block?.balanceSheet, "total-net-assets")).toBe(520 * M);
  });

  it("drops 販管費 items tagged in the wrong unit, and keeps the total", () => {
    const read = readYear(filing({ deferred: 20 * M, sgaItems: [61140, 271642] }), "CurrentYear", record());
    expect(read.block?.incomeStatement.some((l: { role: string }) => l.role === "sga-item")).toBe(false);
    expect(read.notes?.join()).toContain("単位の付け誤り");
  });

  it("refuses a year without the row its entry names (親会社株主に帰属する純利益)", () => {
    const rows = filing({ deferred: 20 * M }).filter((r) => !r["要素ID"].includes("OwnersOfParent"));
    expect(readYear(rows, "CurrentYear", record()).reason).toContain("純利益");
  });
});

describe("forms of statement the element map does not name (JCE-428)", () => {
  const D = "CurrentYearDuration";
  const I = "CurrentYearInstant";
  const base = (over = {}) => filing({ deferred: 20 * M, ...over });

  it("takes a filer's own unlabelled top line by its amount, under the name the five-year table prints", () => {
    const rows = base({ revenue: "RevenueRevOA", revenueLabel: "" });
    expect(readYear(rows, "CurrentYear", record({ revenueLabel: "収益" })).block?.incomeStatement[0]).toEqual({ role: "revenue", label: "収益", amount: 1000 * M });
    // The same amount in the summary or in a segment note is not a row of the statement, and one yen off is another figure.
    for (const element of ["RevenueSummaryOfBusinessResults", "RevenuesFromExternalCustomers", "CostOfSalesOther"]) {
      expect(readYear(base({ revenue: element, revenueLabel: "" }), "CurrentYear", record({ revenueLabel: "収益" })).reason).toContain("売上");
    }
    expect(readYear(rows, "CurrentYear", record({ revenue: 1000 * M + 1, revenueLabel: "収益" })).reason).toContain("売上");
  });

  it("reads 千円 statements beside a 百万円 five-year table, and never lets a difference inside one unit pass", () => {
    const K = 1000;
    const fine = base().map((r) => (r["要素ID"].endsWith(":NetSales") ? { ...r, 値: String(1000 * M + 7 * K) } : r));
    expect(amountOf(readYear(fine, "CurrentYear", record()).block?.incomeStatement, "revenue")).toBe(1000 * M + 7 * K);
    // The record holds a 千円 figure, so it is in 千円 too: the two must be equal.
    expect(readYear(fine, "CurrentYear", record({ profit: 100 * M, netAssets: 500 * M, revenue: 1000 * M + 6 * K })).reason).toContain("売上");
    expect(samePrinted(1_000_007_000, 1_000_000_000)).toBe(true);
    expect(samePrinted(1_001_007_000, 1_000_000_000)).toBe(false);
    expect(samePrinted(1_001_000_000, 1_000_000_000)).toBe(false);
    expect(samePrintedInSuite(1_000_007_000, 1_000_000_000)).toBe(true);
    expect(samePrintedInSuite(1_001_000_000, 1_000_000_000)).toBe(false);
  });

  it("closes 負債 with a printed 特別法上の準備金, and refuses the same gap without one", () => {
    const parts = [row("CurrentLiabilities", "流動負債", 300 * M, I), row("NoncurrentLiabilities", "固定負債", 80 * M, I), row("Liabilities", "負債", 400 * M, I)];
    expect(readYear([...base(), ...parts], "CurrentYear", record()).reason).toContain("流動負債＋固定負債＝負債");
    expect(readYear([...base(), ...parts, row("ReservesUnderTheSpecialLaws1", "特別法上の準備金", 20 * M, I)], "CurrentYear", record()).block).toBeDefined();
    expect(readYear([...base(), ...parts, row("ReservesUnderTheSpecialLaws1", "特別法上の準備金", 9 * M, I)], "CurrentYear", record()).reason).toContain("流動負債＋固定負債＝負債");
  });

  it("takes 営業収益 over 売上高 only when the rest is what 営業総利益 adds", () => {
    const shop = (opGross: number) => [
      ...base({ revenue: "OperatingRevenue1", revenueLabel: "営業収益" }), row("NetSales", "売上高", 900 * M, D), row("CostOfSales", "売上原価", 600 * M, D),
      row("GrossProfit", "売上総利益", 300 * M, D), row("OperatingGrossProfit", "営業総利益", opGross, D),
    ];
    expect(amountOf(readYear(shop(400 * M), "CurrentYear", record()).block?.incomeStatement, "revenue")).toBe(1000 * M);
    expect(readYear(shop(350 * M), "CurrentYear", record()).reason).toContain("営業総利益");
  });

  it("accepts a year without revenue only where the record itself holds none", () => {
    const rows = base().filter((r) => !r["要素ID"].endsWith(":NetSales"));
    expect(readYear(rows, "CurrentYear", record({ revenue: null, revenueLabel: "事業収益" })).block?.incomeStatement.some((l: { role: string }) => l.role === "revenue")).toBe(false);
    expect(readYear(rows, "CurrentYear", record()).reason).toContain("売上");
  });

  it("asks for 営業利益 or 経常利益 outside IFRS, and for 税引前利益 at least under it", () => {
    const rows = base().filter((r) => !r["要素ID"].endsWith(":OrdinaryIncome"));
    const pre = row("ProfitLossBeforeTaxIFRS", "税引前利益（△損失）（IFRS）", 100 * M, D);
    expect(readYear([...rows, pre], "CurrentYear", record({ profitLabel: null, profit: null })).reason).toContain("営業利益");
    expect(readYear([...rows, pre], "CurrentYear", record({ accountingStandard: "ifrs", profitLabel: "税引前利益" })).block).toBeDefined();
    expect(readYear(rows, "CurrentYear", record({ accountingStandard: "ifrs", profitLabel: "税引前利益" })).reason).toContain("税引前利益");
  });
});

describe("an entry whose newest year has no statements (JCE-387)", () => {
  const years = (...ends: string[]) => ends.map((periodEnd) => ({ periodEnd }));
  it("is picked whether it holds older years or none", () => {
    expect(lacksNewestStatements({ financials: years("2025-03-31", "2026-03-31"), financialStatements: years("2025-03-31") })).toBe(true);
    expect(lacksNewestStatements({ financials: years("2026-03-31") })).toBe(true);
    expect(lacksNewestStatements({ financials: years("2026-03-31", "2025-03-31"), financialStatements: years("2026-03-31") })).toBe(false);
  });
  it("is taken for its older years only when it holds the newest and lacks one of the newest five (JCE-458)", () => {
    const six = ["2021-03-31", "2022-03-31", "2023-03-31", "2024-03-31", "2025-03-31", "2026-03-31"];
    expect(lacksRecentStatements({ financials: years(...six), financialStatements: years("2025-03-31", "2026-03-31") })).toBe(true);
    expect(lacksRecentStatements({ financials: years(...six), financialStatements: years(...six.slice(1)) })).toBe(false);
    expect(lacksRecentStatements({ financials: years(...six), financialStatements: years(...six.slice(0, 5)) })).toBe(false);
    expect(lacksRecentStatements({ financials: years(...six) })).toBe(false);
  });
  it("gains only the years it lacks: what is on file is never replaced", () => {
    const have = [{ periodEnd: "2025-03-31", docId: "S100OLD1" }];
    const built = [{ periodEnd: "2025-03-31", docId: "S100NEW1" }, { periodEnd: "2026-03-31", docId: "S100NEW1" }];
    expect(addMissingYears(have, built)).toEqual([have[0], built[1]]);
  });
});
