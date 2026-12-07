import { describe, expect, it } from "vitest";
import { companyRepository } from "@/lib/repositories";
import { buildPreviewData } from "@/components/company/redesign-preview/preview-data";

/**
 * The company-detail redesign preview (operator spec 2026-12-07) is built from
 * registered data only: a section whose data the entry does not carry is null
 * (drawn as nothing), and every comparison is a median with its member count,
 * never a rank. 横河電機 carries every section; トヨタ自動車 has no segment
 * note in its entry, so its segment section must stay absent.
 */
describe("buildPreviewData", () => {
  it("assembles every section for 横河電機 from printed figures", async () => {
    const company = await companyRepository.get("yokogawa-electric");
    expect(company).not.toBeNull();
    const data = await buildPreviewData(company!);
    expect(data.humanCapital?.salaryManYen).toBeCloseTo(948.6104, 3);
    expect(data.humanCapital?.salaryMedianMembers).toBeGreaterThan(100);
    expect(data.segments?.items.length).toBe(3);
    const shareTotal = data.segments!.items.reduce((acc, i) => acc + i.sharePercent, 0);
    expect(shareTotal).toBeCloseTo(100, 5);
    expect(data.financials?.rows.length).toBe(5);
    expect(data.peers?.rows.some((r) => r.isSelf)).toBe(true);
    expect(data.network?.items.length).toBeGreaterThan(0);
    expect(data.filings?.disclosures.length).toBeGreaterThan(0);
  });

  it("omits the segment section for トヨタ自動車, whose entry has no segment note", async () => {
    const company = await companyRepository.get("toyota");
    expect(company).not.toBeNull();
    const data = await buildPreviewData(company!);
    expect(data.segments).toBeNull();
    expect(data.humanCapital?.employeesConsolidated).toBe(390927);
    expect(data.financials?.revenueLabel).toBe("営業収益");
  });
});
