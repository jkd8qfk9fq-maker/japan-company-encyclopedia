import { describe, expect, it } from "vitest";
import { companyRepository } from "@/lib/repositories";
import { buildCompanyDetailData } from "@/components/company/company-detail/detail-data";
import { INDUSTRY_IMAGE_POOLS, pickIndustryImage } from "@/assets/industries/variants";

/**
 * The company detail page (operator spec 2026-12-07, JCE-231) is built from
 * registered data only: a section whose data the entry does not carry is null
 * (drawn as nothing), and every comparison is a median with its member count,
 * never a rank. 横河電機 carries every section; トヨタ自動車 has no segment
 * note in its entry, so its segment section must stay absent.
 */
describe("buildCompanyDetailData", () => {
  it("assembles every section for 横河電機 from printed figures", async () => {
    const company = await companyRepository.get("yokogawa-electric");
    expect(company).not.toBeNull();
    const data = await buildCompanyDetailData(company!);
    expect(data.humanCapital?.salaryManYen).toBeCloseTo(948.6104, 3);
    expect(data.humanCapital?.salaryMedianMembers).toBeGreaterThan(100);
    expect(data.segments?.items.length).toBe(3);
    const shareTotal = data.segments!.items.reduce((acc, i) => acc + i.sharePercent, 0);
    expect(shareTotal).toBeCloseTo(100, 5);
    expect(data.financials?.rows.length).toBe(5);
    expect(data.peers?.rows.some((r) => r.isSelf)).toBe(true);
    expect(data.network?.items.length).toBeGreaterThan(0);
    expect(data.filings?.disclosures.length).toBeGreaterThan(0);
    // Photographs are the existing industry images, keyed by registered data:
    // the header industry, the placed structure category, related industries.
    expect(data.images.industries).toEqual([
      { id: "electronics", name: "電機・エレクトロニクス", nameEn: "Electronics", primary: true },
    ]);
    expect(data.images.stages.filter((s) => s.placed).map((s) => s.key)).toEqual([
      "electronics/automation-measurement",
    ]);
    expect(data.network?.items.every((i) => i.industryId !== null)).toBe(true);
    // Mock elements (2026-12-07): profile cells only where the entry carries
    // the fact （設立 from 沿革, 本社所在地 from the EDINET code list derivation,
    // 資本金 from the printed balance sheet), stage cards carry the category description,
    // and network groups follow the registered kind mechanically.
    expect(data.profile.map((c) => c.label)).toEqual(["設立", "本社所在地", "資本金"]);
    expect(data.profile[1].value).toBe("東京都武蔵野市");
    expect(data.profile[0].value).toBe("1920年");
    expect(data.profile[2].value).toBe("434億円");
    expect(data.images.stages.every((s) => s.description.endsWith("。"))).toBe(true);
    expect(
      data.network?.items.every(
        (i) =>
          (["supplier", "customer", "business-partner"].includes(i.kind) && i.group === "取引先") ||
          !["supplier", "customer", "business-partner"].includes(i.kind),
      ),
    ).toBe(true);
    // First call loads the whole released-company index; CI needs more than 5s.
  }, 30_000);

  it("gives no 前期比 on a loss, or across a change of standard or scope (JCE-456)", async () => {
    // アルファクス: 経常損失 2億8,515万円 → 経常利益 7,213万円 was shown as +125.3%.
    const alphax = await buildCompanyDetailData((await companyRepository.get("alphax-food-system"))!);
    const latest = alphax.financials!.rows.at(-1)!;
    expect(latest.profitYoYPercent).toBeNull();
    expect(latest.revenueYoYPercent).toBeCloseTo(21.4, 1);

    const company = (await companyRepository.get("yokogawa-electric"))!;
    const [a, b] = [...company.financials].sort((x, y) => x.periodEnd.localeCompare(y.periodEnd)).slice(-2);
    const rowOf = async (before: Partial<typeof a>) =>
      (await buildCompanyDetailData({ ...company, financials: [{ ...a!, ...before }, b!] })).financials!.rows[1]!;
    expect((await rowOf({})).profitYoYPercent).not.toBeNull();
    expect((await rowOf({ profit: 0 })).profitYoYPercent).toBeNull();
    const otherStandard = await rowOf({ accountingStandard: a!.accountingStandard === "ifrs" ? "jgaap" : "ifrs" });
    expect([otherStandard.revenueYoYPercent, otherStandard.profitYoYPercent]).toEqual([null, null]);
  }, 30_000);

  it("omits the segment section for トヨタ自動車, whose entry has no segment note", async () => {
    const company = await companyRepository.get("toyota");
    expect(company).not.toBeNull();
    const data = await buildCompanyDetailData(company!);
    expect(data.segments).toBeNull();
    expect(data.images.industries.map((i) => i.id)).toEqual(["automotive", "finance"]);
    expect(data.images.stages.filter((s) => s.placed).map((s) => s.key)).toEqual([
      "automotive/vehicles",
      "automotive/sales-finance",
    ]);
    // The balance sheet is on file since JCE-428, so 資本金 is drawn from it, in both languages the same amount.
    expect(data.profile.map((c) => c.label)).toEqual(["設立", "本社所在地", "資本金"]);
    expect(data.profile[2]).toMatchObject({ value: "3,970.5億円", valueEn: "¥397,050M", sub: "2026年3月期 貸借対照表" });
    expect(data.profile[1].value).toBe("愛知県豊田市");
    expect(data.profile[0].value).toBe("1937年");
    expect(data.humanCapital?.employeesConsolidated).toBe(390927);
    expect(data.financials?.revenueLabel).toBe("営業収益");
  }, 30_000);

  it("draws no 資本金 for an entry without statements, or whose balance sheet prints 0", async () => {
    for (const id of ["canon", "archion"]) {
      const company = await companyRepository.get(id);
      const data = await buildCompanyDetailData(company!);
      expect(data.profile.map((c) => c.label)).not.toContain("資本金");
    }
  }, 30_000);

  it("assembles a figures-only entry without inventing sections", async () => {
    const company = await companyRepository.get("aeon-delight");
    expect(company).not.toBeNull();
    const data = await buildCompanyDetailData(company!);
    expect(data.figuresOnly).toBe(true);
    expect(data.description).toBeNull();
    // No registered industry: no header photograph, no position map, no
    // human-capital or peer section — absent, not placeholdered.
    expect(data.images.industries).toEqual([]);
    expect(data.images.stages).toEqual([]);
    expect(data.humanCapital).toBeNull();
    expect(data.peers).toBeNull();
    expect(data.financials?.rows.length).toBeGreaterThan(0);
  }, 30_000);
});

describe("industry image pools", () => {
  it("holds the industry photograph plus its category photographs, 119 in total", () => {
    const total = Object.values(INDUSTRY_IMAGE_POOLS).reduce((n, pool) => n + pool.length, 0);
    expect(total).toBe(119);
    expect(INDUSTRY_IMAGE_POOLS.electronics.length).toBe(7);
    expect(INDUSTRY_IMAGE_POOLS.automotive.length).toBe(6);
  });

  it("picks deterministically by company id and spreads across the pool", () => {
    expect(pickIndustryImage("electronics", "yokogawa-electric")).toBe(
      pickIndustryImage("electronics", "yokogawa-electric"),
    );
    const picks = new Set(
      Array.from({ length: 60 }, (_, i) => pickIndustryImage("electronics", `company-${i}`)),
    );
    expect(picks.size).toBeGreaterThan(3);
  });
});
