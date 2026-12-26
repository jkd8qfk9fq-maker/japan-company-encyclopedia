import { describe, expect, it } from "vitest";
import { workplaceRows } from "@/components/company/workplace-section";
import { companies } from "@/data/companies";
import { features } from "@/data/features";
import { workplaceFacts } from "@/lib/workplace-facts-data";
import type { Workforce } from "@/types/company";
import { readWorkplace, sameCompany } from "../scripts/pipeline/import-workplace-facts.mjs";

const line = (workplace: Record<string, string>) => ({ companyId: "a", corporateNumber: "1", sourceUpdatedAt: "2026-07-23 11:47:26", workplace });

describe("reading a line of the しょくばらぼ extract (JCE-425)", () => {
  it("keeps the figures as registered, a rate over 100% included", () => {
    expect(readWorkplace(line({ childcareLeaveRateFemale: "104.5%", overtimeHoursMonthly: "20.3時間", wageGap: "67.0%", companyScale: "83533人" })).facts).toEqual({ updated: "2026-07-23", childcareFemale: "104.5", overtime: "20.3", wageGap: "67.0", staff: 83533 });
  });

  it("leaves out overtime below or at zero, and the column that mixes staff groups", () => {
    for (const overtimeHoursMonthly of ["-16.8時間", "0.0時間"]) expect(readWorkplace(line({ overtimeHoursMonthly, femaleRatio: "100.0%" }))).toMatchObject({ facts: { updated: "2026-07-23" }, left: [["overtime", overtimeHoursMonthly, expect.any(String)]] });
    expect(readWorkplace(line({ femaleRatio: "100.0%" })).facts).toEqual({ updated: "2026-07-23" });
  });

  it("names only the certificates held; 0:無 is not one, and no stage is not a stage", () => {
    expect(readWorkplace(line({ kurumin: "1:有", platinumKurumin: "0:無", eruboshi: "1:有", eruboshiStage: "3" })).facts.certificates).toEqual(["kurumin", "eruboshi-3"]);
    expect(readWorkplace(line({ kurumin: "0:無", eruboshi: "0:無", eruboshiStage: "0" })).facts).not.toHaveProperty("certificates");
  });
});

describe("whose registration it is", () => {
  const added = { corporateNumber: "2", edinetCode: "E1" };
  const list = new Map([["E1", { name: "ＡＢＣ　株式会社", corporateNumber: "2" }]]);

  it("goes by the entry's own 法人番号 where it has one", () => {
    expect(sameCompany(added, { corporateNumber: "2", officialName: "x" }, undefined)).toBe(true);
    expect(sameCompany(added, { corporateNumber: "3", officialName: "ABC株式会社" }, list)).toBe(false);
  });

  it("needs number, name and EDINET code to agree with the FSA's list where it has none", () => {
    expect(sameCompany(added, { officialName: "ABC株式会社" }, list)).toBe(true);
    expect(sameCompany(added, { officialName: "ABCD株式会社" }, list)).toBe(false);
    expect(sameCompany({ ...added, corporateNumber: "9" }, { officialName: "ABC株式会社" }, list)).toBe(false);
    expect(sameCompany(added, { officialName: "ABC株式会社", edinetCode: "E2" }, list)).toBe(false);
    expect(sameCompany(added, { officialName: "ABC株式会社" }, undefined)).toBe(false);
  });
});

describe("the section", () => {
  const filing = { fiscalYear: "2026年3月期", femaleManagerRatio: 0.039, maleChildcareLeaveRatio: 0.5, genderWageGapRatio: null } as unknown as Workforce;
  const rows = workplaceRows({ updated: "2026-07-23", femaleManagers: "3.9", childcareMale: "104.5" }, filing).flatMap((g) => g.rows);

  it("shows only what is registered", () => {
    expect(rows.map((r) => r.value.ja)).toEqual(["104.5%", "3.9%"]);
  });

  it("explains a rate over 100%, and gives the filing's figure only where it differs", () => {
    expect(rows[0].note!.ja).toContain("全員が取ったという意味ではありません");
    expect(rows[0].note!.ja).toContain("有価証券報告書（2026年3月期）では50.0%");
    expect(rows[1].note).toBeUndefined();
  });
});

describe("the registrations on file", () => {
  it("belong to entries and are dated no later than the file", () => {
    const ids = new Set(companies.map((c) => c.id));
    expect(Object.keys(workplaceFacts.companies).length).toBeGreaterThan(2500);
    expect(Object.entries(workplaceFacts.companies).filter(([id, f]) => !ids.has(id) || f.updated > workplaceFacts.asOf)).toEqual([]);
  });

  it("feed an article whose tables rank nothing and say how many companies stand behind each median", () => {
    const article = features.find((f) => f.id === "working-conditions")!;
    const [, size, industry] = article.body.filter((b) => b.type === "data-table");
    expect(size.rows).toHaveLength(4);
    for (const row of [...size.rows, ...industry.rows]) {
      expect(row.bar).toBeUndefined();
      for (const n of row.values[2].split("／")) expect(Number(n.replace(/[,社]/g, ""))).toBeGreaterThanOrEqual(10);
    }
  });
});
