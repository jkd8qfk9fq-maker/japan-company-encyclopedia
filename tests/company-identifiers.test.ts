import { describe, expect, it } from "vitest";
import data from "@/data/company-identifiers.json";
import { buildSearchIndex } from "@/lib/search/search-index";
import { searchEntries } from "@/lib/search/search";
import { companyRepository } from "@/lib/repositories";
import { identifiers, leiByNumber, sameName } from "../scripts/pipeline/company-identifiers.mjs";
import type { CompanyIdentifiersData } from "@/types/company-identifiers";

const { companies } = data as CompanyIdentifiersData;
const record = (lei: string, number: string, extra = {}) => ({ lei, registry: "RA000412", number, category: "GENERAL", status: "ACTIVE", ...extra });

describe("company identifiers (JCE-359)", () => {
  it("joins an LEI on the registry number only, and drops a number two records hold", () => {
    const map = leiByNumber([record("A", "0100-01-270659"), record("B", "0100-01-000001"), record("C", "010001000001"), record("D", "0100-01-000002", { category: "FUND" }), record("E", "0100-01-000003", { registry: "RA000413" })]);
    expect([...map]).toEqual([["010001270659", "A"]]);
  });

  it("records a new name, never another spelling of the same one", () => {
    expect(sameName("日本発条株式会社", "日本発条　株式会社")).toBe(true);
    expect(sameName("株式会社ＴＩＳ", "TIS株式会社")).toBe(true);
    const listed = new Map([["E1", { name: "ＴＩＳＩ株式会社", nameEn: "TISI Inc." }], ["E2", { name: "株式会社三共", nameEn: "" }]]);
    const entries = [
      { id: "tis", officialName: "TIS株式会社", edinetCode: "E1", corporateNumber: "4010001270659" },
      { id: "sankyo", officialName: "株式会社　SANKYO", officialNameNote: "（登記社名　株式会社　三共）", edinetCode: "E2" },
    ];
    expect(identifiers(entries, listed, new Map([["010001270659", "LEI1"]]))).toEqual({ tis: { currentName: "ＴＩＳＩ株式会社", currentNameEn: "TISI Inc.", lei: "LEI1" } });
  });

  it("belongs to published ids, one LEI to one company", async () => {
    const leis = Object.values(companies).flatMap((c) => c.lei ?? []);
    expect(new Set(leis).size).toBe(leis.length);
    const known = new Set((await companyRepository.list()).map((c) => c.id));
    expect(Object.keys(companies).filter((id) => known.has(id)).length).toBeGreaterThan(500);
  }, 60_000);

  it("finds a company by its registered name and by its public numbers", async () => {
    const index = await buildSearchIndex();
    const first = (q: string) => searchEntries(index, q)[0]?.id;
    expect(first("ユニシアホールディングス")).toBe("kushikatsu-tanaka-holdings");
    expect(first("E02144")).toBe("toyota");
  }, 60_000);
});
