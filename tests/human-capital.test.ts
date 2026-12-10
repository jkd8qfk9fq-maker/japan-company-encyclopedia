import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import humanCapitalJson from "@/data/human-capital.json";
import { humanCapitalSchema, parseContent } from "@/lib/content/schemas";
import { companyRepository } from "@/lib/repositories/static-repositories";
import { humanCapitalBlock, workforceDisagreements, workforceDocId } from "../scripts/pipeline/backfill-human-capital.mjs";

/**
 * JCE-261: 平均年齢・人的資本開示の登録層。値は各社の workforce が引用する有報そのものから
 * 機械的に読んだ印字値で、登録済みの従業員数・給与・勤続と一致した会社だけが入る。
 * 対象期が workforce とずれた行は表示に重ねない（前年の比率を今年の給与の横に置かない）。
 */

const data = parseContent(humanCapitalSchema, humanCapitalJson, "src/data/human-capital.json");

describe("human-capital data (JCE-261)", () => {
  it("holds only registered companies, each with at least one printed figure", async () => {
    const ids = new Set((await companyRepository.listAll()).map((c) => c.id));
    const entries = Object.entries(data.companies);
    expect(entries.length).toBeGreaterThan(3_000);
    for (const [id, block] of entries) {
      expect(ids.has(id), id).toBe(true);
      const figures = [
        block.averageAgeYears,
        block.femaleManagerRatio,
        block.maleChildcareLeaveRatio,
        block.genderWageGapRatio,
      ];
      expect(figures.some((v) => v !== null), id).toBe(true);
      if (block.maleChildcareLeaveMethod !== null) expect(block.maleChildcareLeaveRatio, id).not.toBeNull();
    }
  });

  it("merges onto the workforce only while the fiscal years agree", async () => {
    const toyota = await companyRepository.get("toyota");
    const block = data.companies["toyota"];
    expect(block).toBeDefined();
    expect(toyota?.workforce?.fiscalYear).toBe(block!.fiscalYear);
    expect(toyota?.workforce?.averageAgeYears).toBe(block!.averageAgeYears);
    expect(toyota?.workforce?.femaleManagerRatio).toBe(block!.femaleManagerRatio);
  });

  it("reads the docID the workforce cites, from docId or the EDINET PDF URL", () => {
    const entry = {
      workforce: { sourceIds: ["yuho-2026"] },
      sources: [{ id: "yuho-2026", url: "https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/S100Y8NY.pdf" }],
    };
    expect(workforceDocId(entry)).toBe("S100Y8NY");
    expect(workforceDocId({ workforce: { sourceIds: ["x"] }, sources: [{ id: "x", url: "https://example.com/a.pdf" }] })).toBeNull();
  });

  it("refuses a document whose figures disagree with the registered workforce", () => {
    const entry = JSON.parse(readFileSync("src/data/companies/toyota.json", "utf8"));
    const agreeing = {
      employees: entry.workforce.employees,
      averageAnnualSalary: entry.workforce.averageAnnualSalary,
      averageTenureYears: entry.workforce.averageTenureYears,
      averageTenureMonths: entry.workforce.averageTenureMonths,
    };
    expect(workforceDisagreements(entry, agreeing)).toEqual([]);
    expect(workforceDisagreements(entry, { ...agreeing, averageAnnualSalary: 1 })).toHaveLength(1);
    // A field one side does not print says nothing either way.
    expect(workforceDisagreements(entry, { ...agreeing, employees: null })).toEqual([]);
  });

  it("excuses only the verified salary tag error, on that exact document (JCE-266)", () => {
    // 加藤製作所 S100YG4R prints 平均年間給与 6,001千円 (= registered 6,001,000円) but tags
    // 60,010,000円. Employees and tenure agree, so the document is the workforce's own.
    const entry = JSON.parse(readFileSync("src/data/companies/kato-works.json", "utf8"));
    const figures = {
      employees: entry.workforce.employees,
      averageAnnualSalary: 60_010_000,
      averageTenureYears: entry.workforce.averageTenureYears,
      averageTenureMonths: entry.workforce.averageTenureMonths,
    };
    expect(entry.workforce.averageAnnualSalary).toBe(6_001_000);
    expect(workforceDisagreements(entry, figures, "S100YG4R")).toEqual([]);
    // Any other document, or any other tagged value, is still a disagreement.
    expect(workforceDisagreements(entry, figures, "S100Y8NY")).toHaveLength(1);
    expect(workforceDisagreements(entry, { ...figures, averageAnnualSalary: 60_020_000 }, "S100YG4R")).toHaveLength(1);
    expect(workforceDisagreements(entry, { ...figures, employees: 826 }, "S100YG4R")).toHaveLength(1);
    // And the four items the hold kept out are now recorded as printed.
    expect(data.companies["kato-works"]).toMatchObject({
      fiscalYear: "2026年3月期",
      docId: "S100YG4R",
      averageAgeYears: 40.9,
      femaleManagerRatio: 0.015,
      maleChildcareLeaveRatio: 0.64,
      maleChildcareLeaveMethod: "childcare-leave",
      genderWageGapRatio: 0.714,
    });
  });

  it("builds no block when the filing tags none of the items", () => {
    const entry = { workforce: { fiscalYear: "2026年3月期", asOf: "2026-03-31" } };
    const none = {
      averageAgeYears: null, averageAgeMonths: null, femaleManagerRatio: null,
      maleChildcareLeaveRatio: null, maleChildcareLeaveMethod: null, genderWageGapRatio: null,
    };
    expect(humanCapitalBlock(entry, "S100Y8NY", none)).toBeNull();
    expect(humanCapitalBlock(entry, "S100Y8NY", { ...none, averageAgeYears: 40.5 })).toMatchObject({ averageAgeYears: 40.5 });
  });
});
