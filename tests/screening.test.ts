import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { companies as allCompanies } from "@/data/companies";
import { isReleased } from "@/lib/release";
import { companyRepository, headquartersRepository } from "@/lib/repositories";
import { EMPTY_CONDITIONS, REVENUE_BANDS, applyConditions, coverage, decodeView, encodeView, isConditions, sortRows, valueOf, type Conditions, type FieldId, type Rule, type ScreeningRow } from "@/lib/screening";
import { buildScreeningIndex, growthStreak, screeningRow } from "@/lib/screening-index";
import type { Company, FinancialRecord } from "@/types/company";

/**
 * Financial screening (JCE-060). A condition is met only by a figure the entry prints or the site computes from printed
 * figures; a company without that figure is counted as データなし, never passed and never treated as zero.
 */

const row = (id: string, extra: Partial<ScreeningRow> = {}): ScreeningRow => ({
  id,
  name: id,
  industries: ["automotive"],
  prefecture: "東京都",
  fiscalYear: "2025年3月期",
  revenue: 5e10,
  growth5y: 1.2,
  netMargin: 5,
  overseas: 30,
  employees: 1000,
  topLine: null,
  operatingMargin: 8,
  equityRatio: 40,
  operatingCashFlow: 1e9,
  growthStreak: 2,
  salary: 6e6,
  backlog: null,
  ...extra,
});
const GAP = { absent: 0, na: 0, gap: 1 };
const when = (c: Partial<Conditions>): Conditions => ({ ...EMPTY_CONDITIONS, ...c });

describe("applyConditions", () => {
  it("passes everyone with no condition", () => {
    const rows = [row("a"), row("b", { revenue: null })];
    expect(applyConditions(rows, EMPTY_CONDITIONS)).toEqual({ matches: rows, withoutData: 0, missing: {} });
  });

  it("matches any of the chosen industries, including a non-primary one", () => {
    const rows = [row("a"), row("b", { industries: ["banking", "automotive"] }), row("c", { industries: ["banking"] })];
    expect(applyConditions(rows, when({ industries: ["automotive"] })).matches.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("matches the prefecture exactly; a company without one is not in any prefecture", () => {
    const rows = [row("a"), row("b", { prefecture: "大阪府" }), row("c", { prefecture: null })];
    expect(applyConditions(rows, when({ prefecture: "大阪府" })).matches.map((r) => r.id)).toEqual(["b"]);
  });

  it("puts a revenue on a band's lower edge in that band, never in two", () => {
    const rows = [row("edge", { revenue: 1e11 })];
    const hits = REVENUE_BANDS.filter((b) => applyConditions(rows, when({ revenueBand: b.id })).matches.length === 1);
    expect(hits.map((b) => b.id)).toEqual(["1000-oku"]);
  });

  it("counts a company missing an asked-for figure as データなし, and only for the figures asked about", () => {
    const rows = [row("a", { netMargin: 8 }), row("b", { netMargin: null }), row("c", { netMargin: 2 }), row("d", { overseas: null })];
    expect(applyConditions(rows, when({ marginMin: 5 }))).toEqual({ matches: [rows[0], rows[3]], withoutData: 1, missing: { netMargin: GAP } });
    expect(applyConditions(rows, when({ marginMin: 5, overseasMin: 10 }))).toEqual({ matches: [rows[0]], withoutData: 2, missing: { netMargin: GAP, overseas: GAP } });
  });

  it("tells apart what the filing does not state, what its format lacks, and what this site has not got (JCE-371)", () => {
    const rows = [row("a", { salary: null, why: { salary: "absent" } }), row("b", { salary: null, why: { salary: "na" } }), row("c", { salary: null }), row("d", { salary: null })];
    const got = applyConditions(rows, when({ rules: [{ field: "salary", op: "gte", value: 1 }] }));
    expect(got).toEqual({ matches: [], withoutData: 4, missing: { salary: { absent: 1, na: 1, gap: 2 } } });
  });

  it("treats a negative margin as a figure, and the minimum as inclusive", () => {
    const rows = [row("loss", { netMargin: -3 }), row("even", { netMargin: 0 })];
    expect(applyConditions(rows, when({ marginMin: 0 })).matches.map((r) => r.id)).toEqual(["even"]);
    expect(applyConditions(rows, when({ marginMin: -5 })).matches).toHaveLength(2);
  });

  it("checks industry and prefecture before data: a company outside them is not counted as データなし", () => {
    const rows = [row("a", { industries: ["banking"], growth5y: null })];
    expect(applyConditions(rows, when({ industries: ["automotive"], growthMin: 1 }))).toEqual({ matches: [], withoutData: 0, missing: {} });
  });
});

describe("the reader's own conditions (JCE-344)", () => {
  const ids = (rows: ScreeningRow[], c: Partial<Conditions>) => applyConditions(rows, when(c)).matches.map((r) => r.id);

  it("joins by AND or OR, with inclusive ends", () => {
    const rows = [row("both", { operatingMargin: 10, equityRatio: 50 }), row("one", { operatingMargin: 10, equityRatio: 20 }), row("none", { operatingMargin: 9.9, equityRatio: 20 })];
    const rules = [{ field: "operatingMargin", op: "gte", value: 10 }, { field: "equityRatio", op: "gte", value: 50 }] as const;
    expect(ids(rows, { rules: [...rules] })).toEqual(["both"]);
    expect(ids(rows, { rules: [...rules], join: "any" })).toEqual(["both", "one"]);
    expect(ids(rows, { rules: [{ field: "equityRatio", op: "lte", value: 20 }] })).toEqual(["one", "none"]);
  });

  it("never passes a missing figure, not even through NOT", () => {
    const rows = [row("gap", { salary: null }), row("low", { salary: 4e6 }), row("high", { salary: 9e6 })];
    expect(applyConditions(rows, when({ rules: [{ field: "salary", op: "gte", value: 8e6, not: true }] }))).toEqual({ matches: [rows[1]], withoutData: 1, missing: { salary: GAP } });
  });

  it("lets OR pass on one met condition, and counts a gap only when it decides the answer", () => {
    const rows = [row("met", { overseas: null, netMargin: 12 }), row("unknown", { overseas: null, netMargin: 1 }), row("not", { overseas: 5, netMargin: 1 })];
    const got = applyConditions(rows, when({ join: "any", rules: [{ field: "overseas", op: "gte", value: 50 }, { field: "netMargin", op: "gte", value: 10 }] }));
    expect(got).toEqual({ matches: [rows[0]], withoutData: 1, missing: { overseas: GAP } });
  });

  it("never treats a bank's 経常収益 as a 売上高: no band, no condition, no rank", () => {
    const bank = row("bank", { revenue: 9e12, topLine: "連結経常収益" });
    const rows = [bank, row("maker", { revenue: 2e12 })];
    expect(ids(rows, { revenueBand: "1-cho" })).toEqual(["maker"]);
    expect(ids(rows, { rules: [{ field: "revenue", op: "gte", value: 1e12 }] })).toEqual(["maker"]);
    expect(sortRows(rows, "revenue").map((r) => r.id)).toEqual(["maker", "bank"]);
    expect(coverage(rows).revenue).toBe(1);
  });

  it("reads conditions saved before it, and refuses a malformed rule", () => {
    expect(isConditions(when({ rules: [{ field: "salary", op: "gte", value: 1, not: true }], join: "any" }))).toBe(true);
    expect(isConditions({ ...EMPTY_CONDITIONS, rules: [{ field: "stockPrice", op: "gte", value: 1 }] })).toBe(false);
    expect(isConditions({ ...EMPTY_CONDITIONS, rules: [{ field: "salary", op: "gte", value: "1" }] })).toBe(false);
    expect(isConditions({ ...EMPTY_CONDITIONS, rules: Array(11).fill({ field: "salary", op: "gte", value: 1 }) })).toBe(false);
  });

  it("carries a view through a link, and opens a broken link as none", () => {
    const view = { c: when({ industries: ["automotive"], prefecture: "東京都", rules: [{ field: "salary", op: "gte", value: 7e6 }] }), sort: "salary", direction: "asc" } as const;
    expect(encodeView(view).startsWith("#")).toBe(true); // a fragment is never sent to a server
    expect(decodeView(encodeView(view))).toEqual(view);
    for (const broken of ["", "#q=", "#q=%7B", "#q=%", encodeView(view).slice(0, 60), "#other"]) expect(decodeView(broken)).toBeNull();
  });
});

describe("places, formulas, filing dates and corrections (JCE-441)", () => {
  const many = Array.from({ length: 20 }, (_, i) => row(`c${i}`, { netMargin: i }));
  const rule = (r: Partial<Rule>): Conditions => when({ rules: [{ field: "netMargin", op: "gte", value: 0, ...r }] });

  it("reads a place as the share of the industry at or below, and judges none in a small industry", () => {
    expect(applyConditions(many, rule({ of: "industry", value: 90 })).matches.map((r) => r.id)).toEqual(["c17", "c18", "c19"]);
    expect(applyConditions(many.slice(1), rule({ of: "industry", value: 90 }))).toMatchObject({ matches: [], withoutData: 19 });
  });

  it("compares the reader's own formula, and leaves out a company that lacks one of its figures", () => {
    const rows = [row("a", { netMargin: 5, operatingMargin: 9 }), row("b", { netMargin: 5, operatingMargin: 6 }), row("c", { netMargin: 5, operatingMargin: null })];
    const result = applyConditions(rows, rule({ formula: "[operatingMargin] - [netMargin]", value: 3 }));
    expect(result.matches.map((r) => r.id)).toEqual(["a"]);
    expect(Object.keys(result.missing)).toEqual(["operatingMargin"]);
  });

  it("filters by the day of filing and by corrected reports", () => {
    const rows = [row("a", { filed: "2026-06-20" }), row("b", { filed: "2026-09-01", amended: true }), row("c")];
    expect(applyConditions(rows, when({ filedSince: "2026-07-01" })).matches.map((r) => r.id)).toEqual(["b"]);
    expect(applyConditions(rows, when({ amended: true })).matches.map((r) => r.id)).toEqual(["b"]);
  });

  it("carries them through a link and refuses a broken formula", () => {
    const c: Conditions = { ...rule({ of: "industry", formula: "[netMargin] * 2" }), filedSince: "2026-07-01", amended: true };
    expect(decodeView(encodeView({ c, sort: "revenue", direction: "desc" }))?.c).toEqual(c);
    expect(isConditions(rule({ formula: "alert(1)" }))).toBe(false);
    expect(isConditions({ ...c, filedSince: "yesterday" })).toBe(false);
  });
});

describe("growthStreak", () => {
  const y = (year: number, revenue: number | null, over: Record<string, unknown> = {}) =>
    ({ periodEnd: `${year}-03-31`, revenue, revenueLabel: "売上高", accountingStandard: "jgaap", ...over }) as unknown as FinancialRecord;
  it("counts back from the latest year and stops at a fall", () => {
    expect(growthStreak([y(2024, 120), y(2021, 100), y(2022, 90), y(2023, 110)])).toBe(2);
    expect(growthStreak([y(2023, 110), y(2024, 110)])).toBe(0);
  });
  it("does not read a change of standard, label, scope or period as growth", () => {
    expect(growthStreak([y(2022, 1), y(2023, 100), y(2024, 120, { accountingStandard: "ifrs" }), y(2025, 130, { accountingStandard: "ifrs" })])).toBe(1);
    for (const over of [{ accountingStandard: "ifrs" }, { revenueLabel: "売上収益" }, { revenueBasis: "連結" }, { periodEnd: "2024-12-31" }, { revenue: null }]) {
      expect(growthStreak([y(2023, 100), y(2024, 120, over)])).toBeNull();
    }
  });
});

describe("sortRows", () => {
  it("puts the largest first and companies without the figure last, then by name", () => {
    const rows = [row("い", { employees: null }), row("b", { employees: 10 }), row("a", { employees: 500 }), row("あ", { employees: null })];
    expect(sortRows(rows, "employees").map((r) => r.id)).toEqual(["a", "b", "あ", "い"]);
    expect(rows.map((r) => r.id)).toEqual(["い", "b", "a", "あ"]);
    expect(sortRows(rows, "employees", "asc").map((r) => r.id)).toEqual(["b", "a", "あ", "い"]);
  });
});

describe("isConditions (saved conditions read back from this browser)", () => {
  it("accepts the shape the tool saves and rejects anything else", () => {
    expect(isConditions(EMPTY_CONDITIONS)).toBe(true);
    expect(isConditions(when({ industries: ["automotive"], revenueBand: "1-cho", marginMin: -2 }))).toBe(true);
    expect(isConditions(when({ revenueBand: "no-such-band" }))).toBe(false);
    expect(isConditions({ ...EMPTY_CONDITIONS, growthMin: Number.NaN })).toBe(false);
    expect(isConditions({ ...EMPTY_CONDITIONS, industries: [1] })).toBe(false);
    expect(isConditions(null)).toBe(false);
  });
});

describe("screeningRow", () => {
  const fin = (y: number, revenue: number | null, netIncome: number | null, employees: number | null = null) => ({
    fiscalYear: `${y}年3月期`,
    periodEnd: `${y}-03-31`,
    revenue,
    revenueLabel: "売上高",
    netIncome,
    netIncomeLabel: "当期純利益",
    employees,
    sourceIds: ["s"],
  });
  const company = (financials: ReturnType<typeof fin>[]): Company =>
    ({
      id: "x",
      name: "X",
      industries: [{ industryId: "banking" }, { industryId: "automotive", primary: true }],
      businesses: [],
      financials,
      sources: [{ id: "s", title: "有価証券報告書" }],
    }) as unknown as Company;

  it("reads the latest printed year whatever the stored order, primary industry first", () => {
    const r = screeningRow(company([fin(2025, 200, 10, 50), fin(2021, 100, 1), fin(2022, 120, 1), fin(2023, 140, 1), fin(2024, 160, 1)]), "愛知県");
    expect(r).toMatchObject({ industries: ["automotive", "banking"], prefecture: "愛知県", fiscalYear: "2025年3月期", revenue: 200, growth5y: 2, netMargin: 5, employees: 50, overseas: null });
  });

  it("leaves the growth out with fewer than five years, and every figure out with none", () => {
    expect(screeningRow(company([fin(2024, 160, 1), fin(2025, 200, 10)]), null).growth5y).toBeNull();
    expect(screeningRow(company([]), null)).toMatchObject({ revenue: null, growth5y: null, netMargin: null, employees: null, fiscalYear: null });
  });
});

// The real index, checked against figures read straight from the data files (not through the code under test).
describe("the published index", async () => {
  const released = await companyRepository.list();
  const hq = new Map(await Promise.all(released.map(async (c) => [c.id, (await headquartersRepository.get(c.id))?.prefecture ?? null] as const)));
  const index = buildScreeningIndex(released, (id) => hq.get(id) ?? null, [], "2026-11-17");

  type Raw = { id: string; industries: { industryId: string }[]; financials: { periodEnd: string; revenue: number | null; netIncome: number | null; employees: number | null }[] };
  const raw = (id: string): Raw => JSON.parse(readFileSync(`src/data/companies/${id}.json`, "utf8"));
  const latestOf = (r: Raw) => [...r.financials].sort((a, b) => (a.periodEnd < b.periodEnd ? -1 : 1)).at(-1);

  it("has one row per released company and none for an unreleased one", () => {
    expect(index.rows).toHaveLength(allCompanies.filter(isReleased).length);
    const ids = new Set(index.rows.map((r) => r.id));
    expect(allCompanies.filter((c) => !isReleased(c)).some((c) => ids.has(c.id))).toBe(false);
  });

  it("holds no stock-market figure (invariant 4): only the fields of ScreeningRow", () => {
    const keys = ["id", "name", "industries", "prefecture", "fiscalYear", "revenue", "growth5y", "netMargin", "overseas", "employees", "topLine", "operatingMargin", "equityRatio", "operatingCashFlow", "growthStreak", "salary", "backlog"].sort();
    // overseasAbsence (JCE-351) is there only for a company whose filing prints no regional sales, and why (JCE-371) for a missing one: reasons, not figures.
    // months (JCE-378) is the length of a fiscal year that is not twelve months.
    expect(index.rows.every((r) => JSON.stringify(Object.keys(r).filter((k) => k !== "overseasAbsence" && k !== "why" && k !== "months" && k !== "filed" && k !== "amended").sort()) === JSON.stringify(keys))).toBe(true);
    // filed and amended (JCE-441): the day of the report behind the latest year, and whether it is a corrected one.
    expect(index.rows.every((r) => (r.filed === undefined || /^\d{4}-\d{2}-\d{2}$/.test(r.filed)) && (r.amended === undefined || r.amended === true))).toBe(true);
    expect(index.rows.filter((r) => r.filed).length).toBeGreaterThan(index.rows.length * 0.9);
    expect(index.rows.every((r) => r.months === undefined || (Number.isInteger(r.months) && r.months >= 0 && r.months <= 18 && r.months !== 12))).toBe(true);
  });

  it("gives a reason only for a missing figure, and never one for a figure that is there (JCE-371)", () => {
    for (const r of index.rows) for (const field of Object.keys(r.why ?? {})) expect(valueOf(r, field as FieldId), `${r.id} ${field}`).toBeNull();
    expect(index.rows.filter((r) => r.backlog !== null).length).toBeGreaterThan(900);
  });

  it("例4: 営業利益率 15%以上 × 自己資本比率 60%以上 matches an independent count (JCE-344)", { timeout: 60_000 }, () => {
    type Full = Raw & { financials: { periodEnd: string; revenue: number | null; netAssets: number | null; totalAssets: number | null }[]; financialStatements?: { periodEnd: string; incomeStatement: { role: string; amount: number }[] }[] };
    const tenth = (x: number) => Math.round(x * 10) / 10;
    const expected = released
      .map((c) => raw(c.id) as Full)
      .filter((r) => {
        const l = latestOf(r) as Full["financials"][number] | undefined;
        const operating = r.financialStatements?.find((s) => s.periodEnd === l?.periodEnd)?.incomeStatement.find((x) => x.role === "operating-income")?.amount;
        if (!l || operating === undefined || !l.revenue || l.revenue <= 0 || l.netAssets === null || !l.totalAssets) return false;
        return tenth((operating / l.revenue) * 100) >= 15 && tenth((l.netAssets / l.totalAssets) * 100) >= 60;
      })
      .map((r) => r.id)
      .sort();
    expect(expected.length).toBeGreaterThan(0);
    const got = applyConditions(index.rows, when({ rules: [{ field: "operatingMargin", op: "gte", value: 15 }, { field: "equityRatio", op: "gte", value: 60 }] }));
    expect(got.matches.map((r) => r.id).sort()).toEqual(expected);
  });

  it("例1: 自動車 × 売上高1兆円以上 matches an independent count", { timeout: 60_000 }, () => {
    const expected = released
      .map((c) => raw(c.id))
      .filter((r) => r.industries.some((i) => i.industryId === "automotive"))
      .filter((r) => (latestOf(r)?.revenue ?? -1) >= 1e12)
      .map((r) => r.id)
      .sort();
    expect(expected.length).toBeGreaterThan(0);
    const got = applyConditions(index.rows, when({ industries: ["automotive"], revenueBand: "1-cho" })).matches.map((r) => r.id).sort();
    expect(got).toEqual(expected);
  });

  it("例2: 純利益率 10%以上 × 従業員 1,000人以上 matches an independent count, with データなし counted", { timeout: 60_000 }, () => {
    let missing = 0;
    const expected = released
      .map((c) => raw(c.id))
      .filter((r) => {
        const l = latestOf(r);
        const margin = l && l.revenue !== null && l.revenue > 0 && l.netIncome !== null ? Math.round((l.netIncome / l.revenue) * 1000) / 10 : null;
        const employees = l?.employees ?? null;
        if (margin === null || employees === null) {
          missing++;
          return false;
        }
        return margin >= 10 && employees >= 1000;
      })
      .map((r) => r.id)
      .sort();
    const got = applyConditions(index.rows, when({ marginMin: 10, employeesMin: 1000 }));
    expect(got.matches.map((r) => r.id).sort()).toEqual(expected);
    expect(got.withoutData).toBe(missing);
  });

  it("例3: 東京都 × 5期の売上高が1.5倍以上 matches an independent count", { timeout: 60_000 }, () => {
    const expected = released
      .map((c) => raw(c.id))
      .filter((r) => hq.get(r.id) === "東京都")
      .filter((r) => {
        const f = [...r.financials].sort((a, b) => (a.periodEnd < b.periodEnd ? -1 : 1));
        if (f.length < 5) return false;
        const [first, last] = [f.at(-5)!.revenue, f.at(-1)!.revenue];
        return first !== null && last !== null && first > 0 && last > 0 && Math.round((last / first) * 100) / 100 >= 1.5;
      })
      .map((r) => r.id)
      .sort();
    expect(expected.length).toBeGreaterThan(0);
    const got = applyConditions(index.rows, when({ prefecture: "東京都", growthMin: 1.5 })).matches.map((r) => r.id).sort();
    expect(got).toEqual(expected);
  });
});
