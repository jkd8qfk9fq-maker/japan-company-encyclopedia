import { describe, expect, it } from "vitest";
import {
  parseShindanFragment,
  parseStoredShindanContext,
  serializeShindanContext,
  shindanAxisShares,
  shindanFocusKeys,
} from "../src/lib/shindan-context";
import { overseasCoverage, skillPerspectives, SKILL_PERSPECTIVE_NOTE } from "../src/lib/skill-perspectives";
import { companyMetrics } from "../src/lib/company-metrics";
import type { Company, FinancialRecord } from "../src/types/company";

/**
 * JCE-278: the diagnosis context and the skill perspectives. What matters is what they refuse:
 * a malformed or self-contradictory fragment shows nothing, an unstated figure leaves no row,
 * and no figure is computed from another year's printed values.
 */

describe("parseShindanFragment", () => {
  it("reads the diagnosis site's fragment, with or without the leading #", () => {
    expect(parseShindanFragment("#from=shindan&type=CMFG&axes=68,61,55,72")).toEqual({
      type: "CMFG",
      axes: [68, 61, 55, 72],
    });
    expect(parseShindanFragment("from=shindan&type=SLBR&axes=30,20,10,40")).toEqual({
      type: "SLBR",
      axes: [30, 20, 10, 40],
    });
  });

  it("takes the positive pole at exactly 50, as the diagnosis code does", () => {
    expect(parseShindanFragment("#from=shindan&type=CMFG&axes=50,50,50,50")).not.toBeNull();
    expect(parseShindanFragment("#from=shindan&type=SLBR&axes=50,50,50,50")).toBeNull();
  });

  it("refuses a type whose letters contradict the axis shares' signs", () => {
    // C claims 挑戦 (≥50) but the share says 安定; nothing is shown, nothing is guessed.
    expect(parseShindanFragment("#from=shindan&type=CMFG&axes=30,61,55,72")).toBeNull();
    expect(parseShindanFragment("#from=shindan&type=CMFR&axes=68,61,55,72")).toBeNull();
  });

  it("refuses anything malformed", () => {
    for (const fragment of [
      "",
      "#prediction",
      "#from=other&type=CMFG&axes=68,61,55,72",
      "#from=shindan&type=CMF&axes=68,61,55,72",
      "#from=shindan&type=XXXX&axes=68,61,55,72",
      "#from=shindan&type=CMFG&axes=68,61,55",
      "#from=shindan&type=CMFG&axes=68,61,55,101",
      "#from=shindan&type=CMFG&axes=68,61,55,-1",
      "#from=shindan&type=CMFG&axes=68,61,55,72.5",
      "#from=shindan&type=CMFG&axes=68,,55,72",
      "#from=shindan&type=cmfg&axes=68,61,55,72",
      "#from=shindan&axes=68,61,55,72",
      "#from=shindan&type=CMFG",
    ]) {
      expect(parseShindanFragment(fragment), fragment).toBeNull();
    }
  });

  it("round-trips through the stored form, re-validated on read", () => {
    const context = parseShindanFragment("#from=shindan&type=CMFG&axes=68,61,55,72")!;
    expect(parseStoredShindanContext(serializeShindanContext(context))).toEqual(context);
    expect(parseStoredShindanContext(null)).toBeNull();
    expect(parseStoredShindanContext("#from=shindan&type=CMFG&axes=1,2,3,4")).toBeNull();
    expect(parseStoredShindanContext("not a fragment")).toBeNull();
  });

  it("reads both poles of every axis back", () => {
    const shares = shindanAxisShares({ type: "CMFR", axes: [70, 57, 77, 43] });
    expect(shares.map((s) => [s.leaning.name, s.leaning.percent, s.other.name, s.other.percent])).toEqual([
      ["挑戦", 70, "安定", 30],
      ["つくる", 57, "つなぐ", 43],
      ["表舞台", 77, "縁の下", 23],
      ["地域", 57, "世界", 43],
    ]);
  });

  it("points the focus mark at 語学 for 世界 and IT・工学 for つくる, and nowhere else", () => {
    expect([...shindanFocusKeys({ type: "CMFG", axes: [68, 61, 55, 72] })].sort()).toEqual([
      "overseas-sales-ratio",
      "rd-ratio",
    ]);
    expect([...shindanFocusKeys({ type: "SLBR", axes: [30, 20, 10, 40] })]).toEqual([]);
  });
});

const record = (over: Partial<FinancialRecord> = {}): FinancialRecord =>
  ({
    fiscalYear: "2026年3月期",
    periodEnd: "2026-03-31",
    revenue: 1_000_000_000_000,
    revenueLabel: "売上高",
    netIncome: 50_000_000_000,
    netIncomeLabel: "当期純利益",
    totalAssets: 2_000_000_000_000,
    totalAssetsLabel: "総資産額",
    netAssets: 800_000_000_000,
    netAssetsLabel: "純資産額",
    sourceIds: ["yuho-2026"],
    ...over,
  }) as FinancialRecord;

const company = (over: Partial<Company> = {}): Company =>
  ({
    id: "example",
    name: "例",
    businesses: [],
    financials: [record()],
    sources: [],
    ...over,
  }) as unknown as Company;

const full = () =>
  company({
    regionalRevenue: {
      fiscalYear: "2026年3月期",
      periodEnd: "2026-03-31",
      label: "売上高",
      items: [
        { region: "日本", domestic: true, amount: 400 },
        { region: "北米", domestic: false, amount: 600 },
      ],
      sourceIds: ["yuho-2026"],
    },
    researchAndDevelopment: {
      fiscalYear: "2026年3月期",
      periodEnd: "2026-03-31",
      label: "研究開発費",
      amount: 40_000_000_000,
      sourceIds: ["yuho-2026"],
    },
    financialStatements: [
      {
        fiscalYear: "2026年3月期",
        periodEnd: "2026-03-31",
        accountingStandard: "jgaap",
        sourceIds: ["yuho-2026"],
        incomeStatement: [{ role: "operating-income", label: "営業利益", amount: 120_000_000_000 }],
        balanceSheet: [],
      },
    ] as Company["financialStatements"],
  });

describe("skillPerspectives", () => {
  it("maps each skill to its figure, computed from printed values with formula and year", () => {
    const rows = skillPerspectives(full());
    expect(rows.map((r) => [r.key, r.skill, r.ratio.percent])).toEqual([
      ["overseas-sales-ratio", "語学（TOEIC・TOEFLなど）", 60],
      ["operating-margin", "会計・金融", 12],
      ["equity-ratio", "会計・金融", 40],
      ["rd-ratio", "IT・工学", 4],
    ]);
    for (const row of rows) {
      expect(row.ratio.formula).toContain("÷");
      expect(row.ratio.fiscalYear).toBe("2026年3月期");
      expect(row.ratio.sourceIds).toContain("yuho-2026");
    }
    expect(SKILL_PERSPECTIVE_NOTE).toContain("探索ヒント");
    expect(SKILL_PERSPECTIVE_NOTE).toContain("採用要件や合否の予測ではありません");
  });

  it("leaves out every figure the filing does not state — no row, no placeholder", () => {
    const rows = skillPerspectives(company());
    expect(rows.map((r) => r.key)).toEqual(["equity-ratio"]);
    expect(skillPerspectives(company({ financials: [record({ netAssets: null })] }))).toEqual([]);
  });

  it("never mixes another year's statement or R&D into the latest year", () => {
    const stale = full();
    stale.financialStatements = [
      { ...stale.financialStatements![0]!, fiscalYear: "2025年3月期", periodEnd: "2025-03-31" },
    ];
    stale.researchAndDevelopment = { ...stale.researchAndDevelopment!, periodEnd: "2025-03-31" };
    const metrics = companyMetrics(stale)!;
    expect(metrics.operatingMargin).toBeNull();
    // R&D of a year with no matching revenue record is left out, not divided by another year.
    expect(metrics.rdRatio).toBeNull();
  });

  it("counts how thin the overseas ratio is, from the population itself", () => {
    expect(overseasCoverage([full(), company(), company()])).toEqual({ stated: 1, total: 3 });
    expect(overseasCoverage([])).toEqual({ stated: 0, total: 0 });
  });
});
