import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { companyOneQuestion, ONE_QUESTION_BANDS } from "../src/lib/company-one-question";
import type { Company, FinancialRecord } from "../src/types/company";

/**
 * JCE-245 (roadmap 51): one question at the foot of a company page, from that company's printed
 * figures. What matters is what it refuses: a figure the filing does not print, scopes that differ,
 * a source that does not resolve, and a margin whose displayed value would cross its own band.
 */

const record = (over: Partial<FinancialRecord> = {}): FinancialRecord =>
  ({
    fiscalYear: "2026年3月期",
    periodEnd: "2026-03-31",
    revenue: 1_000_000_000_000,
    revenueLabel: "売上高",
    netIncome: 50_000_000_000,
    netIncomeLabel: "親会社株主に帰属する当期純利益",
    sourceIds: ["yuho-2026"],
    ...over,
  }) as FinancialRecord;

const company = (financials: FinancialRecord[], sources: Company["sources"] = [{ id: "yuho-2026", title: "有価証券報告書－第1期", publisher: "例", url: "https://example.invalid/", accessedAt: "2026-01-01" }]) =>
  ({ financials, sources }) as Pick<Company, "financials" | "sources">;

describe("companyOneQuestion (JCE-245)", () => {
  it("asks the net margin band of the latest year, with formula, period and source", () => {
    const question = companyOneQuestion(
      company([record({ fiscalYear: "2025年3月期", periodEnd: "2025-03-31", netIncome: 10_000_000_000 }), record()]),
    )!;
    expect(question.fiscalYear).toBe("2026年3月期");
    expect(question.percent).toBe(5);
    expect(question.correctBand).toBe(2);
    expect(ONE_QUESTION_BANDS[question.correctBand]!.ja).toBe("3%以上10%未満");
    expect(question.formula).toBe("親会社株主に帰属する当期純利益 ÷ 売上高");
    expect(question.sourceTitles).toEqual(["有価証券報告書－第1期"]);
  });

  it("puts a loss in the below-zero band and a large margin in the top band", () => {
    expect(companyOneQuestion(company([record({ netIncome: -1_000_000_000 })]))!.correctBand).toBe(0);
    expect(companyOneQuestion(company([record({ netIncome: 150_000_000_000 })]))!.correctBand).toBe(3);
    expect(companyOneQuestion(company([record({ netIncome: 0 })]))!.correctBand).toBe(1);
  });

  it("asks nothing when a figure is missing, revenue is not positive, or there is no year", () => {
    expect(companyOneQuestion(company([]))).toBeNull();
    expect(companyOneQuestion(company([record({ revenue: null })]))).toBeNull();
    expect(companyOneQuestion(company([record({ netIncome: null })]))).toBeNull();
    expect(companyOneQuestion(company([record({ revenue: 0 })]))).toBeNull();
    expect(companyOneQuestion(company([record({ revenue: -1 })]))).toBeNull();
  });

  it("asks nothing when revenue and net income cover different scopes", () => {
    expect(
      companyOneQuestion(company([record({ revenueBasis: "金融事業を除く", netIncomeBasis: "金融事業を含む" })])),
    ).toBeNull();
    expect(
      companyOneQuestion(company([record({ revenueBasis: "金融事業を含む", netIncomeBasis: "金融事業を含む" })])),
    ).not.toBeNull();
  });

  it("asks nothing when the figures cannot be traced to a source", () => {
    expect(companyOneQuestion(company([record({ sourceIds: [] })]))).toBeNull();
    expect(companyOneQuestion(company([record()], []))).toBeNull();
  });

  it("asks nothing when the one-decimal display would cross a band boundary", () => {
    // 2.96% displays as 3.0%, which reads as the next band; 3.04% displays as 3.0% in its own band.
    expect(companyOneQuestion(company([record({ netIncome: 29_600_000_000 })]))).toBeNull();
    expect(companyOneQuestion(company([record({ netIncome: 30_400_000_000 })]))!.correctBand).toBe(2);
    // A small loss displaying as 0.0% would read as the zero band.
    expect(companyOneQuestion(company([record({ netIncome: -400_000_000 })]))).toBeNull();
  });

  it("counts the answer as a named event and keeps the learn exit", () => {
    expect(readFileSync("src/lib/analytics/guard.ts", "utf8")).toContain('"company_quiz_answer"');
    const card = readFileSync("src/components/company/company-one-question.tsx", "utf8");
    expect(card).toContain('trackEvent("company_quiz_answer")');
    expect(card).toContain('event="company_to_learn"');
    expect(card).toContain("計算値");
    expect(readFileSync("src/components/company/editorial-links.tsx", "utf8")).toContain("companyOneQuestion(company)");
  });
});
