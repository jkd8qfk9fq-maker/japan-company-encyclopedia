import { describe, expect, it } from "vitest";
import {
  filingsObservation,
  financialObservation,
  humanObservation,
  networkObservation,
  peersObservation,
  segmentObservation,
} from "@/components/company/company-detail/company-detail";
import type { CompanyDetailData } from "@/components/company/company-detail/detail-data";
import { LESSON_CATALOG } from "@/lib/micro-lessons";

/**
 * Company-specific observations (JCE-309 and the next dedup stage): built only
 * from figures printed on the page, computed values with their formula, ▲ for
 * negatives, the same content in English, and a part whose figures are
 * missing is left out whole. No ranking among companies, no judgement word.
 */
const human = (over: Partial<NonNullable<CompanyDetailData["humanCapital"]>> = {}): NonNullable<CompanyDetailData["humanCapital"]> => ({
  fiscalYear: "2026年3月期",
  salaryManYen: 800,
  tenureLabel: "12年",
  tenureLabelEn: "12 yrs",
  tenureYears: 12,
  ageLabel: "42歳",
  ageLabelEn: "42 yrs",
  femaleManagerPercent: 10.5,
  maleChildcareLeavePercent: null,
  maleChildcareLeaveMethod: null,
  genderWageGapPercent: 70.2,
  employeesFilingCompany: 1000,
  employeesConsolidated: 4000,
  consolidatedFiscalYear: "2026年3月期",
  industryName: "電機",
  industryNameEn: "Electronics",
  industryMembers: 100,
  salaryMedianManYen: 700,
  salaryMedianMembers: 90,
  tenureMedianYears: 13,
  tenureMedianMembers: 80,
  sourceNote: { ja: "", en: "" },
  ...over,
});

describe("company observations", () => {
  it("states median differences, member counts and printed percents in both languages", () => {
    const note = humanObservation(human());
    expect(note.ja).toContain("+100.0万円");
    expect(note.ja).toContain("▲1.0年");
    expect(note.ja).toContain("給与の中央値は90社");
    expect(note.ja).toContain("管理職に占める女性労働者の割合は10.5%");
    expect(note.ja).not.toContain("育児休業取得率は");
    expect(note.en).toContain("+¥1,000k");
    expect(note.en).toContain("women in managerial positions 10.5%");
  });

  it("omits the employee share when the consolidated period differs", () => {
    const note = humanObservation(human({ consolidatedFiscalYear: "2025年3月期" }));
    expect(note.ja).not.toContain("提出会社 ÷ 連結");
  });

  it("reads the financial trend from printed rows only", () => {
    const note = financialObservation({
      revenueLabel: "売上高",
      revenueLabelEn: "Revenue",
      profitLabel: "営業利益",
      profitLabelEn: "Operating profit",
      netIncomeLabel: "当期純利益",
      netIncomeLabelEn: "Net income", scope: { ja: "連結", en: "consolidated" },
      sourceNote: { ja: "", en: "" },
      rows: [
        { fiscalYear: "2024年3月期", revenue: 100_000_000_000, revenueYoYPercent: null, profit: 10_000_000_000, profitYoYPercent: null, netIncome: -1_000_000_000, netMarginPercent: -1 },
        { fiscalYear: "2025年3月期", revenue: 90_000_000_000, revenueYoYPercent: -10, profit: 8_000_000_000, profitYoYPercent: -20, netIncome: 4_500_000_000, netMarginPercent: 5 },
        { fiscalYear: "2026年3月期", revenue: 110_000_000_000, revenueYoYPercent: 22.2, profit: 11_000_000_000, profitYoYPercent: 37.5, netIncome: 6_600_000_000, netMarginPercent: 6 },
      ],
    });
    expect(note?.ja).toContain("営業利益は110億円（前期比+37.5%）");
    expect(note?.ja).toContain("大きい期は1期、小さい期は1期");
    expect(note?.en).toContain("Operating profit is ¥11.0bn");
  });

  it("summarises segments with prior total and negative-profit counts", () => {
    const note = segmentObservation({
      fiscalYear: "2026年3月期",
      previousFiscalYear: "2025年3月期",
      label: "売上高",
      labelEn: "Revenue",
      profitLabel: "セグメント利益",
      profitLabelEn: "Segment profit",
      total: 100_000_000_000,
      sourceNote: { ja: "", en: "" },
      items: [
        { name: "A事業", amount: 60_000_000_000, sharePercent: 60, previousAmount: 50_000_000_000, profit: 6_000_000_000, profitMarginPercent: 10 },
        { name: "B事業", amount: 40_000_000_000, sharePercent: 40, previousAmount: 50_000_000_000, profit: -1_000_000_000, profitMarginPercent: -2.5 },
        { name: "C事業", amount: 0, sharePercent: 0, previousAmount: 0, profit: null, profitMarginPercent: null },
      ],
    });
    expect(note?.ja).toContain("「A事業」が60.0%（計算値：各セグメント ÷ 合計）");
    expect(note?.ja).toContain("金額が0以下のセグメントが1件");
    expect(note?.ja).toContain("前期比+0.0%（計算値：合計 ÷ 前期合計 − 1）");
    expect(note?.ja).toContain("マイナス（▲）は1事業");
    expect(note?.en).toContain("One business is more than half");
  });

  it("returns null for a single positive segment", () => {
    expect(
      segmentObservation({
        fiscalYear: "2026年3月期",
        previousFiscalYear: null,
        label: "売上高",
        labelEn: "Revenue",
        profitLabel: null,
        profitLabelEn: null,
        total: 1,
        sourceNote: { ja: "", en: "" },
        items: [{ name: "A", amount: 1, sharePercent: 100, previousAmount: null, profit: null, profitMarginPercent: null }],
      }),
    ).toBeNull();
  });

  it("gives peer ranges without ranking this company", () => {
    const note = peersObservation({
      industryName: "電機",
      industryNameEn: "Electronics",
      industryMembers: 100,
      sourceNote: { ja: "", en: "" },
      marginPoints: [],
      rows: [
        { id: "a", name: "A", isSelf: true, fiscalYear: "2026年3月期", revenue: 100_000_000_000, netMarginPercent: 5, salaryManYen: 800 },
        { id: "b", name: "B", isSelf: false, fiscalYear: "2025年12月期", revenue: 90_000_000_000, netMarginPercent: -2, salaryManYen: 600 },
      ],
    });
    expect(note?.ja).toContain("純利益率（計算値：純利益 ÷ 売上高）は▲2.0%〜5.0%");
    expect(note?.ja).toContain("600万円〜800万円");
    expect(note?.ja).toContain("2つの期に分かれて");
    expect(note?.ja).not.toMatch(/順位|位です/);
  });

  it("counts network kinds and industries", () => {
    const item = (kindLabel: string, industryName: string) =>
      ({
        id: kindLabel,
        name: kindLabel,
        kind: "supplier",
        kindLabel,
        kindLabelEn: kindLabel,
        group: "取引先",
        description: "",
        descriptionEn: null,
        inbound: false,
        industryId: null,
        industryName,
        industryNameEn: industryName,
      }) as NonNullable<CompanyDetailData["network"]>["items"][number];
    const note = networkObservation([item("仕入先", "電機"), item("顧客", "小売")]);
    expect(note?.ja).toContain("関係の種類は2種類、相手の会社の業界は2業界");
  });

  it("counts filings and corrections by document type", () => {
    const note = filingsObservation({
      generatedAt: "2026-12-18",
      sources: [{ title: "有価証券報告書", publisher: "EDINET", url: "https://example.invalid/" }],
      disclosures: [
        { docId: "S1", submittedAt: "2026-06-25", docTypeCode: "130", title: "訂正有価証券報告書" },
        { docId: "S2", submittedAt: "2026-06-20", docTypeCode: "120", title: "有価証券報告書" },
      ],
    });
    expect(note?.ja).toContain("直近の開示は2件");
    expect(note?.ja).toContain("うち訂正の書類は1件");
    expect(note?.ja).toContain("出典資料は1件");
    expect(filingsObservation({ generatedAt: "2026-12-18", sources: [], disclosures: [] })).toBeNull();
  });
});

describe("learn lesson bodies (next dedup stage)", () => {
  it("carries four body paragraphs for all 44 lessons (JCE-299, JCE-315, JCE-318)", () => {
    const expanded = [
      "pl-map", "consolidated-vs-parent", "flow-and-stock", "map-of-the-filing", "units-and-triangles",
      "what-they-sell", "how-big", "gross-vs-operating", "special-items-gap", "the-long-name",
      "left-and-right", "assets-not-cash", "inside-net-assets", "years-that-dont-compare",
      "two-period-reading", "segment-changes", "investment-and-profit",
    ];
    const byId = new Map(LESSON_CATALOG.flatMap((u) => u.lessons.map((l) => [l.id, l])));
    for (const id of expanded) {
      expect(byId.get(id)?.body.length, id).toBeGreaterThanOrEqual(4);
    }
    // JCE-318 expanded the remaining 27, so no thin lessons remain.
    const thin = [...byId.values()].filter((l) => l.body.length < 4);
    expect(thin).toHaveLength(0);
  });
});
