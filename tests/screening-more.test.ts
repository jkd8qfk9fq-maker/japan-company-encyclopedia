import { describe, expect, it } from "vitest";
import { statementChanges, statementRuns } from "../src/lib/statement-metrics";
import { applyConditions, EMPTY_CONDITIONS, FIELD_IDS, isConditions, isMore, PRESETS, withMore, type ScreeningIndex } from "../src/lib/screening";
import { MORE_FIELD_IDS, MORE_FIELDS, MORE_FIELDS_EN } from "../src/lib/screening-more";
import { moreColumns } from "../src/lib/screening-figures";
import { companies } from "../src/data/companies";
import { isReleased } from "../src/lib/release";
import type { Company } from "../src/types/company";

/** JCE-393: the statement figures of 「財務で探す」, against an independent reading of the same rows. */
const all = (companies as unknown as Company[]).filter(isReleased);
const columns = moreColumns(all);
const at = (id: keyof typeof columns, i: number) => columns[id][i];
const amount = (c: Company, part: "incomeStatement" | "cashFlowStatement", role: string, back = 0) => {
  const s = [...(c.financialStatements ?? [])].sort((a, b) => (a.periodEnd < b.periodEnd ? 1 : -1))[back];
  const rows = (s?.[part] ?? []).filter((l) => l.role === role);
  return rows.length === 1 ? rows[0]!.amount : null;
};

describe("statement figures in the screener", () => {
  it("agrees with the printed rows wherever it gives a figure", () => {
    let seen = 0;
    all.forEach((c, i) => {
      const [gross, revenue] = [amount(c, "incomeStatement", "gross-profit"), amount(c, "incomeStatement", "revenue")];
      if (at("grossMargin", i) !== null) {
        seen++;
        expect(at("grossMargin", i), c.id).toBeCloseTo((gross! / revenue!) * 100, 0);
      }
      const [now, then] = [amount(c, "cashFlowStatement", "operating-cash-flow"), amount(c, "cashFlowStatement", "operating-cash-flow", 1)];
      if (at("operatingCashChange", i) !== null) expect(at("operatingCashChange", i), c.id).toBe(now! - then!);
    });
    expect(seen).toBeGreaterThan(2500);
  });

  it("splits ROE into the three parts it is made of", () => {
    let seen = 0;
    all.forEach((c, i) => {
      const [roe, roa, times] = [at("roe", i), at("roa", i), at("equityMultiplier", i)];
      if (roe === null || roa === null || times === null || Math.abs(roe) > 30) return;
      seen++;
      expect(Math.abs(roe! - roa! * times!), c.id).toBeLessThan(0.06 * times! + Math.abs(roa!) * 0.006 + 0.06);
    });
    expect(seen).toBeGreaterThan(1500);
  });

  it("keeps every column as long as the list, with plausible figures only", () => {
    for (const id of MORE_FIELD_IDS) {
      expect(columns[id], id).toHaveLength(all.length);
      expect(columns[id].every((v) => v === null || Number.isFinite(v)), id).toBe(true);
      expect(columns[id].filter((v) => v !== null).length, id).toBeGreaterThan(300);
    }
    expect(columns.closingMonth.every((m) => m === null || (m >= 1 && m <= 12))).toBe(true);
    expect(columns.largestSegment.every((v) => v === null || (v > 0 && v <= 100))).toBe(true);
    expect(columns.operatingProfitYears.every((v) => v === null || v <= 6)).toBe(true);
  });

  it("gives no change without a comparable year before, and no run without a statement", () => {
    const one = { ...all.find((c) => (c.financialStatements ?? []).length > 1)! };
    one.financialStatements = [[...one.financialStatements!].sort((a, b) => (a.periodEnd < b.periodEnd ? 1 : -1))[0]!];
    expect(Object.values(statementChanges(one)).every((v) => v === null)).toBe(true);
    expect(statementRuns({ ...one, financialStatements: [] })).toEqual({ operatingProfit: null, freeCashFlow: null });
  });

  it("counts a run over six years at most, as the picker says, however many statements are held", () => {
    const long = all.filter((c) => (c.financialStatements ?? []).length > 6);
    expect(long.length).toBeGreaterThan(0);
    const runs = long.map((c) => statementRuns(c).operatingProfit).filter((n) => n !== null);
    expect(Math.max(...runs)).toBe(6);
  });

  it("passes only companies whose figure is there, and says the others could not be computed", () => {
    const base = { industries: [], prefecture: null, fiscalYear: null, revenue: 1, growth5y: null, netMargin: null, overseas: null, employees: null, topLine: null, operatingMargin: null, equityRatio: null, operatingCashFlow: null, growthStreak: null, salary: null, backlog: null };
    const empty = Object.fromEntries(MORE_FIELD_IDS.map((id) => [id, [null, null]])) as unknown as NonNullable<ScreeningIndex["more"]>;
    const index = withMore({ asOf: "", industries: [], rows: [{ ...base, id: "a", name: "a" }, { ...base, id: "b", name: "b" }], more: { ...empty, roe: [0, null] } });
    const result = applyConditions(index.rows, { ...EMPTY_CONDITIONS, rules: [{ field: "roe", op: "lte", value: 5 }] });
    expect(result.matches.map((r) => r.id)).toEqual(["a"]);
    expect(result.missing.roe).toEqual({ uncomputed: 1 });
  });

  it("has presets that are valid conditions, find companies, and pass no judgment", () => {
    const index = withMore({ asOf: "", industries: [], rows: all.map((c) => ({ id: c.id, name: c.name, equityRatio: 80 }) as never), more: columns });
    for (const p of PRESETS) {
      expect(isConditions({ ...EMPTY_CONDITIONS, rules: p.rules }), p.id).toBe(true);
      expect(FIELD_IDS).toContain(p.sort);
      expect(applyConditions(index.rows, { ...EMPTY_CONDITIONS, rules: p.rules }).matches.length, p.id).toBeGreaterThan(5);
      expect(p.name).not.toMatch(/優良|危険|危ない|割安|おすすめ|問題|悪化|改善/);
    }
  });

  it("prints a formula in both languages for every figure, and none from a market", () => {
    for (const id of MORE_FIELD_IDS) {
      expect(isMore(id)).toBe(true);
      expect(MORE_FIELDS[id].formula && MORE_FIELDS_EN[id].formula, id).toBeTruthy();
      expect(`${MORE_FIELDS[id].label}${MORE_FIELDS[id].formula}`).not.toMatch(/株価|時価|PER|PBR|利回り/);
    }
  });
});
