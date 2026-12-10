import { describe, expect, it } from "vitest";
import { amendmentPlan, basisChanges, coherentAmendmentFacts } from "../scripts/pipeline/amendment-facts.mjs";

/**
 * JCE-262: a correction is applied as one coherent facts layer. The two companies held
 * through the Step 4 proof are the shape: alt (figures restated, statement block citing
 * the amended filing) and 第一三共 (one year restated, statement blocks for two years
 * citing it). Blocks that cannot be re-read are dropped, never kept on the old basis.
 */

const row = (fiscalYear: string, periodEnd: string, revenue: number) => ({
  fiscalYear,
  periodEnd,
  revenue,
  profit: 10,
  netIncome: 8,
  totalAssets: 100,
  netAssets: 50,
  employees: 20,
  revenueLabel: "売上高",
  profitLabel: "経常利益",
  netIncomeLabel: "親会社株主に帰属する当期純利益",
  accountingStandard: "jgaap",
  sourceIds: ["yuho"],
});

const entry = () => ({
  financials: [row("2025年3月期", "2025-03-31", 900), row("2026年3月期", "2026-03-31", 1000)],
  workforce: { fiscalYear: "2026年3月期", employees: 20, sourceIds: ["yuho"] },
  shareFacts: { fiscalYear: "2026年3月期", dividendPerShare: 50, sourceIds: ["yuho"] },
  segmentRevenue: { fiscalYear: "2026年3月期", items: [], sourceIds: ["yuho"] },
  researchAndDevelopment: { fiscalYear: "2026年3月期", amount: 30, sourceIds: ["yuho"] },
  financialStatements: [
    { fiscalYear: "2025年3月期", periodEnd: "2025-03-31", incomeStatement: [], balanceSheet: [], sourceIds: ["yuho"] },
    { fiscalYear: "2026年3月期", periodEnd: "2026-03-31", incomeStatement: [], balanceSheet: [], sourceIds: ["yuho"] },
    { fiscalYear: "2024年3月期", periodEnd: "2024-03-31", incomeStatement: [], balanceSheet: [], sourceIds: ["yuho-2024"] },
  ],
  businesses: [],
});

const draft = (financials: unknown[]) => ({
  financials,
  workforce: { fiscalYear: "2026年3月期", employees: 21, sourceIds: ["yuho"] },
  shareFacts: { fiscalYear: "2026年3月期", dividendPerShare: 50, sourceIds: ["yuho"] },
});

describe("basisChanges (JCE-262)", () => {
  it("sees a value change as no basis change", () => {
    const e = entry();
    expect(basisChanges(e.financials, [row("2025年3月期", "2025-03-31", 900), row("2026年3月期", "2026-03-31", 800)])).toEqual([]);
  });

  it("names years added or dropped, label and standard changes, and a 連結/個別 flip", () => {
    const e = entry();
    const effective = [{ ...row("2026年3月期", "2026-03-31", 800), revenueLabel: "売上収益", accountingStandard: "ifrs" }];
    const changes = basisChanges(e.financials, effective, { nonConsolidatedBefore: true, nonConsolidatedAfter: false });
    expect(changes.join(" ")).toContain("年度が消えた: 2025年3月期");
    expect(changes.join(" ")).toContain("revenueLabel");
    expect(changes.join(" ")).toContain("個別（提出会社）→ 連結");
  });
});

describe("coherentAmendmentFacts (JCE-262)", () => {
  it("re-reads every block citing the amended filing and drops what cannot be re-read", () => {
    const e = entry();
    const financials = [row("2025年3月期", "2025-03-31", 900), row("2026年3月期", "2026-03-31", 800)];
    const fresh2026 = { fiscalYear: "2026年3月期", periodEnd: "2026-03-31", incomeStatement: [{ role: "revenue", amount: 800 }], balanceSheet: [], sourceIds: ["yuho"] };
    const plan = coherentAmendmentFacts({
      entry: e,
      draft: draft(financials),
      sourceId: "yuho",
      segmentRevenue: null, // could not be rebuilt from the filing of record
      regionalRevenue: null,
      researchAndDevelopment: { fiscalYear: "2026年3月期", amount: 25, sourceIds: ["yuho"] },
      statementBlocks: new Map([["2026-03-31", fresh2026]]),
      statementReasons: ["2025年3月期: 照合不一致"],
    });
    expect(plan.fields.financials).toBe(financials);
    expect(plan.fields.workforce.employees).toBe(21);
    expect(plan.fields.researchAndDevelopment.amount).toBe(25);
    // Segment revenue cited the amended filing and could not be rebuilt: dropped, not kept.
    expect(plan.fields.segmentRevenue).toBeUndefined();
    expect(plan.dropped.join(" ")).toContain("segmentRevenue");
    // 2026 statements are the re-read block; 2025 cited the amended filing and failed
    // its gates, so it is dropped; 2024 cites another filing but its year left the
    // table, so it is dropped too. Nothing stands on the old basis.
    expect(plan.fields.financialStatements).toEqual([fresh2026]);
    expect(plan.dropped.join(" ")).toContain("2025年3月期");
    expect(plan.replaced.join(" ")).toContain("financialStatements（2026年3月期）");
  });

  it("keeps blocks citing other filings while their year is still in the table", () => {
    const e = entry();
    e.financialStatements = [
      { fiscalYear: "2025年3月期", periodEnd: "2025-03-31", incomeStatement: [], balanceSheet: [], sourceIds: ["yuho-2025"] },
    ];
    e.segmentRevenue = { fiscalYear: "2025年3月期", items: [], sourceIds: ["yuho-2025"] };
    const financials = [row("2025年3月期", "2025-03-31", 900), row("2026年3月期", "2026-03-31", 800)];
    const plan = coherentAmendmentFacts({
      entry: e,
      draft: draft(financials),
      sourceId: "yuho",
      segmentRevenue: null,
      regionalRevenue: null,
      researchAndDevelopment: null,
      statementBlocks: new Map(),
    });
    expect(plan.fields.financialStatements).toEqual(e.financialStatements);
    expect(plan.fields.segmentRevenue).toEqual(e.segmentRevenue);
    // R&D cited the amended filing and was not re-read: dropped.
    expect(plan.fields.researchAndDevelopment).toBeUndefined();
  });
});

describe("amendmentPlan (JCE-264)", () => {
  const diff = [{ fiscalYear: "2022年12月期", field: "revenue", registered: 1, effective: null }];

  it("never rewrites facts for extractor drift alone (クエスト・ヤマハ発動機の形)", () => {
    // The correction changed neither figures nor basis between the documents;
    // the registered entry merely differs from today's draft.
    expect(amendmentPlan({ figuresChanged: false, basis: [], differences: diff })).toEqual({
      update: false,
      driftOnly: true,
    });
  });

  it("rewrites when the correction itself changed figures or basis and the entry lags", () => {
    expect(amendmentPlan({ figuresChanged: true, basis: [], differences: diff }).update).toBe(true);
    expect(amendmentPlan({ figuresChanged: false, basis: ["年度が増えた: 2022年3月期"], differences: diff }).update).toBe(true);
  });

  it("does not rewrite an entry that already matches the filing of record", () => {
    expect(amendmentPlan({ figuresChanged: true, basis: ["前提"], differences: [] })).toEqual({
      update: false,
      driftOnly: false,
    });
  });
});
