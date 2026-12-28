import { describe, expect, it } from "vitest";
import { allTargets, extractInterim, filingsToProcess, latestHalf, planInterim, sourceFor, summaryContexts } from "../scripts/pipeline/interim-financials.mjs";
import { loadEntries } from "../scripts/pipeline/jobs.mjs";
import type { InterimRecord } from "../src/types/company";

type Extracted = { current: InterimRecord; prior: InterimRecord | null; docID: string };
const extract = (rows: object[], ids: { docID: string; sourceId: string }) => extractInterim(rows, ids) as Extracted | null;

/** The 半期報告書 reader: the half's cumulative figures and the previous year's half, each cited to the filing. */

const row = (element: string, context: string, value: string | number, name: string, period = "") => ({
  要素ID: element,
  項目名: name,
  コンテキストID: context,
  相対年度: "",
  "期間・時点": period,
  単位: typeof value === "number" ? "円" : "",
  値: String(value),
});

const rows = [
  row("jpdei_cor:AccountingStandardsDEI", "FilingDateInstant", "Japan GAAP", "会計基準、DEI"),
  row("jpdei_cor:WhetherConsolidatedFinancialStatementsArePreparedDEI", "FilingDateInstant", "true", "連結決算の有無、DEI"),
  row("jpdei_cor:CurrentFiscalYearStartDateDEI", "FilingDateInstant", "2025-04-01", "当事業年度開始日、DEI"),
  row("jpdei_cor:CurrentPeriodEndDateDEI", "FilingDateInstant", "2025-09-30", "当会計期間終了日、DEI"),
  row("jpdei_cor:CurrentFiscalYearEndDateDEI", "FilingDateInstant", "2026-03-31", "当事業年度終了日、DEI"),
  row("jpcrp_cor:NetSalesSummaryOfBusinessResults", "CurrentYTDDuration", 5_000_000_000, "売上高、経営指標等", "2025-04-01 〜 2025-09-30"),
  row("jpcrp_cor:NetSalesSummaryOfBusinessResults", "Prior1YTDDuration", 4_500_000_000, "売上高、経営指標等", "2024-04-01 〜 2024-09-30"),
  row("jpcrp_cor:NetSalesSummaryOfBusinessResults", "Prior1YearDuration", 9_800_000_000, "売上高、経営指標等"),
  row("jpcrp_cor:OrdinaryIncomeLossSummaryOfBusinessResults", "CurrentYTDDuration", 400_000_000, "経常利益又は経常損失（△）、経営指標等"),
  row("jpcrp_cor:OrdinaryIncomeLossSummaryOfBusinessResults", "Prior1YTDDuration", -50_000_000, "経常利益又は経常損失（△）、経営指標等"),
  row("jpcrp_cor:ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults", "CurrentYTDDuration", 300_000_000, "親会社株主に帰属する中間純利益、経営指標等"),
  row("jpcrp_cor:NetSalesSummaryOfBusinessResults", "CurrentYTDDuration_NonConsolidatedMember", 1, "売上高、経営指標等"),
];

describe("extractInterim", () => {
  it("reads the current half and the previous year's half from the summary table, consolidated rows only", () => {
    const x = extract(rows, { docID: "S100TEST", sourceId: "hanki-202509" })!;
    expect(x.current).toMatchObject({
      fiscalYear: "2026年3月期",
      period: "H1",
      periodStart: "2025-04-01",
      periodEnd: "2025-09-30",
      revenue: 5_000_000_000,
      revenueLabel: "売上高",
      profit: 400_000_000,
      profitLabel: "経常利益又は経常損失（△）",
      netIncome: 300_000_000,
      netIncomeLabel: "親会社株主に帰属する中間純利益",
      accountingStandard: "jgaap",
      sourceIds: ["hanki-202509"],
    });
    expect(x.prior).toMatchObject({ fiscalYear: "2025年3月期", periodStart: "2024-04-01", periodEnd: "2024-09-30", revenue: 4_500_000_000, profit: -50_000_000, netIncome: null });
    expect(x.current).not.toHaveProperty("note");
  });

  it("reads a filer's own top-line element only under a known printed name, and never picks between two (JCE-413)", () => {
    const own = (label: string, element = "RevenueRevOAKeyFinancialData") => [
      ...rows.filter((r) => !r.要素ID.includes("NetSales")),
      row(`jpcrp040300-ssr_E05410-000:${element}`, "InterimDuration", 7_000_000_000, label),
      row(`jpcrp040300-ssr_E05410-000:${element}`, "Prior1InterimDuration", 6_000_000_000, label),
    ];
    const x = extract(own("収益、経営指標等"), { docID: "S100TEST", sourceId: "s" })!;
    expect(x.current).toMatchObject({ revenue: 7_000_000_000, revenueLabel: "収益", periodEnd: "2025-09-30" });
    expect(x.prior).toMatchObject({ revenue: 6_000_000_000, periodEnd: "2024-09-30" });
    expect(extract(own("売上総利益、経営指標等"), { docID: "S100TEST", sourceId: "s" })).toBeNull();
    expect(extract(own("収益、経営指標等", "RevenueOfOneSegment"), { docID: "S100TEST", sourceId: "s" })).toBeNull();
    expect(extract([...own("収益、経営指標等"), ...own("売上高、経営指標等", "NetSalesIFRSKeyFinancialData")], { docID: "S100TEST", sourceId: "s" })).toBeNull();
    // Named nowhere, it is the top line only when its last full year is the revenue already registered.
    const unnamed = [...own(""), row("jpcrp040300-ssr_E05410-000:RevenueRevOAKeyFinancialData", "Prior1YearDuration", 13_000_000_000, "")];
    const annual = [{ revenue: 13_000_000_000, revenueLabel: "収益" }];
    expect((extractInterim(unnamed, { docID: "S100TEST", sourceId: "s", annual }) as Extracted).current).toMatchObject({ revenue: 7_000_000_000, revenueLabel: "収益" });
    expect(extractInterim(unnamed, { docID: "S100TEST", sourceId: "s", annual: [{ revenue: 12_999_000_000, revenueLabel: "収益" }] })).toBeNull();
    // A shared element, where there is one, is still the one read.
    expect(extract([...rows, ...own("収益、経営指標等")], { docID: "S100TEST", sourceId: "s" })!.current.revenue).toBe(5_000_000_000);
  });

  it("knows a top line of any name by last year's registered revenue, to the yen (JCE-448)", () => {
    const line = (element: string, half: number, before: number, year: number) => [
      row(`jpcrp040300-ssr_E02144-000:${element}`, "InterimDuration", half, ""),
      row(`jpcrp040300-ssr_E02144-000:${element}`, "Prior1InterimDuration", before, ""),
      row(`jpcrp040300-ssr_E02144-000:${element}`, "Prior1YearDuration", year, ""),
    ];
    const base = rows.filter((r) => !r.要素ID.includes("NetSales"));
    const annual = [{ revenue: 50_000, revenueLabel: "営業収益", periodEnd: "2025-03-31" }, { revenue: 48_000, revenueLabel: "営業収益", periodEnd: "2024-03-31" }];
    const read = (extra: object[], years = annual) => extractInterim([...base, ...extra], { docID: "S100TEST", sourceId: "s", annual: years }) as Extracted | null;
    const own = line("AnyNameAtAllIFRSKeyFinancialData", 26_000, 24_000, 50_000);
    const x = read([...own, ...line("GrossProfitKeyFinancialData", 5_000, 4_000, 9_000)])!;
    expect(x.current).toMatchObject({ revenue: 26_000, revenueLabel: "営業収益" });
    expect(x.prior).toMatchObject({ revenue: 24_000 });
    // a yen off, or equal only to an older year: not the line
    expect(read(line("AnyNameAtAllIFRSKeyFinancialData", 26_000, 24_000, 50_001))).toBeNull();
    expect(read(line("AnyNameAtAllIFRSKeyFinancialData", 26_000, 24_000, 48_000))).toBeNull();
    // two lines that agree on the year but not on the half
    expect(read([...own, ...line("AnotherSummaryOfBusinessResults", 25_000, 24_000, 50_000)])).toBeNull();
  });

  it("falls back to the parent-company table only when the filer has no consolidated statements", () => {
    const solo = rows.map((r) => (r.要素ID.endsWith("ArePreparedDEI") ? { ...r, 値: "false" } : r));
    const x = extract(solo, { docID: "S100TEST", sourceId: "s" })!;
    expect(x.current.revenue).toBe(1);
    expect(x.current.note).toMatch(/提出会社単体/);
  });

  it("gives nothing when no top line is tagged", () => {
    expect(extract(rows.slice(0, 5), { docID: "S100TEST", sourceId: "s" })).toBeNull();
  });
});

describe("half-year contexts", () => {
  it("reads the 半期報告書's own InterimDuration / Prior1InterimDuration names", () => {
    const renamed = rows.map((r) => ({ ...r, コンテキストID: r.コンテキストID.replace("CurrentYTDDuration", "InterimDuration").replace("Prior1YTDDuration", "Prior1InterimDuration") }));
    const x = extract(renamed, { docID: "S100TEST", sourceId: "s" })!;
    expect(x.current.revenue).toBe(5_000_000_000);
    expect(x.prior?.revenue).toBe(4_500_000_000);
  });

  it("reads the previous year's half when 期間・時点 is text, as real 半期報告書 rows carry it (2026-11-14)", () => {
    const real = rows.map((r) => ({
      ...r,
      コンテキストID: r.コンテキストID.replace("CurrentYTDDuration", "InterimDuration").replace("Prior1YTDDuration", "Prior1InterimDuration"),
      "期間・時点": r.コンテキストID.startsWith("Prior1YTD") ? "前中間期" : r.コンテキストID.startsWith("CurrentYTD") ? "当中間期" : r["期間・時点"],
    }));
    const x = extract(real, { docID: "S100TEST", sourceId: "s" })!;
    expect(x.current).toMatchObject({ periodStart: "2025-04-01", periodEnd: "2025-09-30", revenue: 5_000_000_000 });
    expect(x.prior).toMatchObject({ fiscalYear: "2025年3月期", periodStart: "2024-04-01", periodEnd: "2024-09-30", revenue: 4_500_000_000, profit: -50_000_000 });
  });

  it("names what the filing does carry when no half is found", () => {
    expect(summaryContexts(rows)).toContain("NetSalesSummaryOfBusinessResults@CurrentYTDDuration#円");
  });
});

describe("planInterim", () => {
  const filing = { docID: "S100TEST", docTypeCode: "160", submitted: "2025-11-14", periodEnd: "2025-09-30", filerName: "x" };
  const source = sourceFor(filing, "2025-11-15");
  const x = extract(rows, { docID: "S100TEST", sourceId: source.id })!;

  it("adds both halves to an entry without any, oldest first, with the filing as a new source", () => {
    const plan = planInterim({ sources: [], interimFinancials: undefined }, x, filing, source);
    expect(plan.added).toHaveLength(2);
    expect(plan.next.map((h: InterimRecord) => h.periodEnd)).toEqual(["2024-09-30", "2025-09-30"]);
    expect(plan.sources.map((s: { id: string }) => s.id)).toEqual(["hanki-202509"]);
    expect(source).toMatchObject({ title: "半期報告書（2025年9月中間期）", docId: "S100TEST", asOf: "2025-09-30", publisher: "EDINET（金融庁）" });
  });

  it("keeps a half already held, and replaces it only for a 訂正 of a later filing", () => {
    const held = { sources: [source], interimFinancials: [x.prior!] };
    const plan = planInterim(held, x, filing, source);
    expect(plan.added.map((h: InterimRecord) => h.periodEnd)).toEqual(["2025-09-30"]);
    const amended = { ...filing, docID: "S100AMND", docTypeCode: "170" };
    const amendedSource = sourceFor(amended, "2025-12-01");
    const y = extract(rows, { docID: "S100AMND", sourceId: amendedSource.id })!;
    const plan2 = planInterim({ sources: [source], interimFinancials: plan.next }, y, amended, amendedSource);
    expect(plan2.added).toHaveLength(0);
    expect(plan2.replaced).toHaveLength(2);
    expect(plan2.next.every((h: InterimRecord) => h.sourceIds[0] === amendedSource.id)).toBe(true);
    expect(plan2.sources.map((s: { id: string }) => s.id)).toEqual(["hanki-202509", amendedSource.id]);
  });

  it("leaves a half untouched when the same filing is read again", () => {
    const again = planInterim({ sources: [source], interimFinancials: [x.prior!, x.current] }, x, filing, source);
    expect(again.added).toHaveLength(0);
    expect(again.replaced).toHaveLength(0);
  });

  it("replaces a held half whose figures changed, even when the source is the one already cited (JCE-160)", () => {
    const amended = { ...filing, docID: "S100AMND", docTypeCode: "170" };
    const amendedSource = sourceFor(amended, "2025-12-01");
    const heldNow = extract(rows, { docID: "S100AMND", sourceId: amendedSource.id })!;
    const changedRows = rows.map((r) => (r.要素ID.endsWith("NetSalesSummaryOfBusinessResults") && r.コンテキストID === "CurrentYTDDuration" ? { ...r, 値: "5100000000" } : r));
    const y = extract(changedRows, { docID: "S100AMND", sourceId: amendedSource.id })!;
    const plan = planInterim({ sources: [amendedSource], interimFinancials: [heldNow.prior!, heldNow.current] }, y, amended, amendedSource);
    expect(plan.added).toHaveLength(0);
    expect(plan.replaced).toHaveLength(1);
    expect(plan.next.find((h: InterimRecord) => h.periodEnd === "2025-09-30")?.revenue).toBe(5_100_000_000);
  });

  it("names the source after the half's own end, not the index's period end", () => {
    const fyEnd = { ...filing, periodEnd: "2026-03-31" };
    expect(sourceFor(fyEnd, "2025-11-15", "2025-09-30")).toMatchObject({ id: "hanki-202509", title: "半期報告書（2025年9月中間期）", asOf: "2025-09-30" });
  });

  it("gives a 訂正 a source id of its own, carrying its docID, so it cannot collide with the filing it corrects (JCE-160)", () => {
    const amended = { ...filing, docID: "S100AMND", docTypeCode: "170", periodEnd: "2026-03-31" };
    expect(sourceFor(amended, "2025-12-01", "2025-09-30")).toMatchObject({ id: "hanki-202509-teisei-s100amnd", title: "半期報告書（2025年9月中間期）（訂正）", docId: "S100AMND", asOf: "2025-09-30" });
    const second = { ...amended, docID: "S100SECND" };
    expect(sourceFor(second, "2025-12-20", "2025-09-30").id).toBe("hanki-202509-teisei-s100secnd");
  });

  it("knows the newest half an entry holds", () => {
    expect(latestHalf({})).toBe("");
    expect(latestHalf({ interimFinancials: [x.prior, x.current] })).toBe("2025-09-30");
  });
});

describe("filingsToProcess (JCE-206)", () => {
  const filing = (docID: string, docTypeCode: string, submitted: string, periodEnd = "") => ({
    docID,
    docTypeCode,
    submitted,
    submittedAt: `${submitted} 10:00`,
    periodEnd,
    filerName: "x",
  });
  const heldEntry = {
    sources: [{ id: "hanki-202609", docId: "S100NEWEST" }],
    interimFinancials: [
      { periodStart: "2025-04-01", periodEnd: "2025-09-30" },
      { periodStart: "2026-04-01", periodEnd: "2026-09-30" },
    ],
  };

  it("works just the newest filing when no uncited correction is in reach", () => {
    const filings = [filing("S100OLD160", "160", "2025-11-14"), filing("S100NEWEST", "160", "2026-11-13")];
    expect(filingsToProcess(heldEntry, filings).map((f) => f.docID)).toEqual(["S100NEWEST"]);
  });

  it("adds an uncited 訂正 that a newer 半期報告書 has covered over, oldest first", () => {
    const filings = [
      filing("S100AMND1", "170", "2026-11-09"),
      filing("S100AMND2", "170", "2026-11-10"),
      filing("S100NEWEST", "160", "2026-11-13"),
    ];
    expect(filingsToProcess(heldEntry, filings).map((f) => f.docID)).toEqual(["S100AMND1", "S100AMND2", "S100NEWEST"]);
  });

  it("skips a correction the entry already cites, and one older than the oldest held half", () => {
    const entry = { ...heldEntry, sources: [...heldEntry.sources, { id: "hanki-202509-teisei-s100amnd1", docId: "S100AMND1" }] };
    const filings = [
      filing("S100ANCIENT", "170", "2024-11-01"),
      filing("S100AMND1", "170", "2026-11-09"),
      filing("S100NEWEST", "160", "2026-11-13"),
    ];
    expect(filingsToProcess(entry, filings).map((f) => f.docID)).toEqual(["S100NEWEST"]);
  });

  it("does not queue the newest filing twice when it is itself a 訂正", () => {
    const filings = [filing("S100OLD160", "160", "2026-11-10"), filing("S100AMND", "170", "2026-11-12")];
    expect(filingsToProcess(heldEntry, filings).map((f) => f.docID)).toEqual(["S100AMND"]);
  });

  it("for an entry holding no half, reaches corrections of the halves the newest filing brings", () => {
    const empty = { sources: [], interimFinancials: [] };
    const filings = [
      filing("S100ANCIENT", "170", "2024-05-01"),
      filing("S100AMND", "170", "2026-11-09"),
      filing("S100NEWEST", "160", "2026-11-30", "2027-03-31"),
    ];
    expect(filingsToProcess(empty, filings).map((f) => f.docID)).toEqual(["S100AMND", "S100NEWEST"]);
    expect(filingsToProcess(empty, [])).toEqual([]);
  });
});

describe("allTargets", () => {
  it("takes the published companies from the entries as loadEntries gives them", { timeout: 60_000 }, () => {
    expect(allTargets([{ id: "a", tier: "published" }, { id: "b", tier: "figures-only" }])).toEqual(["a"]);
    // Against the real data: --all must find companies, not an empty list (the bug of 2026-11-14).
    expect(allTargets(loadEntries()).length).toBeGreaterThan(500);
  });
});
