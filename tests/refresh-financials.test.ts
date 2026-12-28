import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildReport, comparableYears, exitCodeFor, groupReasons, filingStatus, latestPeriod, message, newestFilings, planFinancialsRefresh, rehearsalEntry, renderSummary, revisionChange, sameInMillions, scanFrom } from "../scripts/pipeline/refresh-financials.mjs";

/**
 * The refresh adds a new fiscal year and never rewrites what is registered: a restated year, a changed
 * year end, an irregular period or a clashing source id each hold the entry instead of changing it.
 */

const row = (year: number, over: Record<string, unknown> = {}) => ({
  fiscalYear: `${year}年3月期`,
  periodEnd: `${year}-03-31`,
  revenue: year * 1_000_000,
  revenueLabel: "売上高",
  profit: year * 100_000,
  profitLabel: "経常利益",
  netIncome: year * 10_000,
  netIncomeLabel: "親会社株主に帰属する当期純利益",
  totalAssets: year * 2_000_000,
  totalAssetsLabel: "総資産",
  netAssets: year * 1_000_000,
  netAssetsLabel: "純資産",
  employees: 100,
  currency: "JPY",
  accountingStandard: "jgaap",
  sourceIds: [`yuho-${year}`],
  ...over,
});

const entry = (years: number[]) => ({
  officialName: "株式会社テスト",
  financials: years.map((y) => row(y, { note: `${y}の注記` })),
  sources: [{ id: `yuho-${years.at(-1)}`, title: "有報", publisher: "株式会社テスト", url: `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/DOC${years.at(-1)}.pdf`, accessedAt: "2026-01-01" }],
});

const draft = (years: number[], over: Record<string, unknown> = {}) => {
  const latest = years.at(-1)!;
  return {
    officialName: "株式会社テスト",
    _有報: `有価証券報告書－第${latest}期 (docID DOC${latest})`,
    _docID: `DOC${latest}`,
    _提出日: `${latest}-06-26`,
    financials: years.map((y) => row(y, { sourceIds: [`yuho-${latest}`] })),
    ...over,
  };
};

const plan = (e: ReturnType<typeof entry>, d: ReturnType<typeof draft>, pack: object = {}) =>
  planFinancialsRefresh({ entry: e, draft: d, pack, today: "2027-07-01" });

/** The standalone scope note a filer with no consolidated statements carries on every year. */
const setBasis = (rows: unknown[]) => {
  for (const r of rows as Record<string, unknown>[]) {
    r.revenueBasis = "提出会社単体（連結財務諸表を作成していないため）";
    r.netIncomeBasis = "提出会社単体（連結財務諸表を作成していないため）";
  }
};

describe("planFinancialsRefresh", () => {
  it("adds the new year, keeps registered rows untouched, and keeps the years older than the new filing's table (JCE-343)", () => {
    const result = plan(entry([2022, 2023, 2024, 2025, 2026]), draft([2023, 2024, 2025, 2026, 2027]));
    expect(result.kind).toBe("update");
    if (result.kind !== "update") return;
    expect(result.financials.map((r: { periodEnd: string }) => r.periodEnd)).toEqual(["2022-03-31", "2023-03-31", "2024-03-31", "2025-03-31", "2026-03-31", "2027-03-31"]);
    // kept rows are the registered ones, with their notes and their own source ids
    expect(result.financials[0]).toMatchObject({ note: "2022の注記", sourceIds: ["yuho-2022"] });
    // the new row comes from the new filing, with the new source
    expect(result.financials[5]).toMatchObject({ revenue: 2027 * 1_000_000, sourceIds: ["yuho-2027"] });
    expect(result.added.map((r: { fiscalYear: string }) => r.fiscalYear)).toEqual(["2027年3月期"]);
    expect(result.dropped).toEqual([]);
    expect(result.source).toMatchObject({ id: "yuho-2027", title: "有価証券報告書－第2027期", publisher: "株式会社テスト", publishedAt: "2027-06-26", accessedAt: "2027-07-01", url: "https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/DOC2027.pdf" });
  });

  it("keeps a fourteen-year history whole and byte-identical when a year is added (JCE-322/343)", () => {
    const years = Array.from({ length: 14 }, (_, i) => 2013 + i);
    const e = entry(years);
    const result = plan(e, draft([2023, 2024, 2025, 2026, 2027]));
    expect(result.kind).toBe("update");
    if (result.kind !== "update") return;
    expect(result.financials).toHaveLength(15);
    expect(result.financials.slice(0, 14)).toEqual(e.financials);
  });

  it("does not drop anything when the entry has fewer than five years", () => {
    const result = plan(entry([2025, 2026]), draft([2023, 2024, 2025, 2026, 2027]));
    expect(result.kind).toBe("update");
    if (result.kind === "update") expect(result.dropped).toEqual([]);
  });

  it("takes a restated year from the new filing, and keeps the figure it replaces in the note and the revision (JCE-448)", () => {
    const d = draft([2023, 2024, 2025, 2026, 2027]);
    d.financials[3] = row(2026, { revenue: 1_500_000_000, sourceIds: ["yuho-2027"] });
    const result = plan(entry([2022, 2023, 2024, 2025, 2026]), d);
    expect(result.kind).toBe("update");
    if (result.kind !== "update") return;
    const year = result.financials.find((r: { periodEnd: string }) => r.periodEnd === "2026-03-31");
    expect(year).toMatchObject({ revenue: 1_500_000_000, profit: 202_600_000, sourceIds: ["yuho-2027"] });
    expect(year.note).toBe("2026の注記 2027年3月期の有価証券報告書に印字された値です。それより前の有価証券報告書での値は、売上高2,026百万円です。");
    expect(result.replaced.map((r) => [r.before.revenue, r.after.revenue])).toEqual([[2_026_000_000, 1_500_000_000]]);
    // a headcount alone, too
    const people = draft([2023, 2024, 2025, 2026, 2027]);
    people.financials[3] = row(2026, { employees: 96, sourceIds: ["yuho-2027"] });
    const counted = plan(entry([2022, 2023, 2024, 2025, 2026]), people);
    expect(JSON.stringify(counted.kind === "update" && counted.financials[4])).toContain("従業員数100人です。");
    // every other registered year is untouched
    expect(result.financials[0]).toMatchObject({ note: "2022の注記", sourceIds: ["yuho-2022"] });
  });

  it("keeps the registered figure where the new filing only prints it in 百万円 instead of 千円 (JCE-450)", () => {
    const fine = { revenue: 2_026_543_000, profit: -202_612_000, netIncome: 101_499_000, totalAssets: 5_000_999_000, netAssets: 3_000_500_000 };
    const cut = { revenue: 2_026_000_000, profit: -202_000_000, netIncome: 101_000_000, totalAssets: 5_000_000_000, netAssets: 3_000_000_000 };
    const e = entry([2024, 2025, 2026]);
    e.financials = e.financials.map((r) => ({ ...r, ...fine }));
    const d = draft([2024, 2025, 2026, 2027]);
    d.financials = d.financials.map((r, i) => (i < 3 ? { ...r, ...cut } : r));
    const result = plan(e, d);
    expect(result.kind).toBe("update");
    if (result.kind !== "update") return;
    expect(result.financials.slice(0, 3)).toEqual(e.financials);
    expect(comparableYears(result.financials, d.financials)[0]).toMatchObject(cut);
    // rounded instead of cut off is the same figure too; one amount that is neither is a restatement
    expect([...sameInMillions([{ ...e.financials[0]!, revenue: 2_026_543_000 }], [{ ...d.financials[0]!, revenue: 2_027_000_000 }])]).toHaveLength(1);
    expect([...sameInMillions([e.financials[0]!], [{ ...d.financials[0]!, netIncome: 99_000_000 }])]).toEqual([]);
    expect([...sameInMillions([e.financials[0]!], [{ ...d.financials[0]!, netIncome: 101_499_000 }])]).toEqual([]);
  });

  it("holds a year printed differently when it cannot be told from another table: no year agrees, a row or the scope changed, a figure is blank", () => {
    const e = () => entry([2022, 2023, 2024, 2025, 2026]);
    const changed = (over: Record<string, unknown>, years = [3]) => {
      const d = draft([2023, 2024, 2025, 2026, 2027]);
      for (const i of years) d.financials[i] = { ...d.financials[i]!, revenue: 1_000, ...over };
      return d;
    };
    for (const d of [changed({}, [0, 1, 2, 3]), changed({ profitLabel: "営業利益" }), changed({ accountingStandard: "ifrs" }), changed({ revenueBasis: "継続事業のみ" }), changed({ netIncome: null })]) {
      const result = plan(e(), d);
      expect(result.kind).toBe("hold");
      if (result.kind === "hold") expect(result.reasons.join()).toContain("遡及修正");
    }
  });

  it("notes a new period that is not twelve months from its own dates, and passes one already noted (JCE-448)", () => {
    const short = { ...row(2027), periodEnd: "2026-12-31", fiscalYear: "2026年12月期", sourceIds: ["yuho-2027"] };
    const d = { ...draft([2023, 2024, 2025, 2026, 2027]) };
    d.financials = [...d.financials.slice(0, 4), short];
    const result = plan(entry([2022, 2023, 2024, 2025, 2026]), d, { irregularPeriods: [{ yearEnd: "2026-12", months: 9 }] });
    expect(result.kind).toBe("update");
    if (result.kind === "update") expect(result.financials.at(-1).note).toBe("決算期の変更により、2026年4月1日から2026年12月31日までの9か月間です。");
    // a length its dates do not give is for a person
    expect(plan(entry([2022, 2023, 2024, 2025, 2026]), d, { irregularPeriods: [{ yearEnd: "2026-12", months: 8 }] }).kind).toBe("hold");
    // an older short period: fine once its note says so, held while it does not
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    const pack = { irregularPeriods: [{ yearEnd: "2024-03", months: 10 }] };
    expect(plan(e, draft([2023, 2024, 2025, 2026, 2027]), pack).kind).toBe("hold");
    Object.assign(e.financials[2]!, { note: "第9期は、決算期変更により10ヶ月間となっております。" });
    expect(plan(e, draft([2023, 2024, 2025, 2026, 2027]), pack).kind).toBe("update");
  });

  it("holds on a fiscal-year-end change, an irregular period, mixed standards and an incomplete amendment", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    const d = draft([2023, 2024, 2025, 2026, 2027]);
    expect(plan(e, d, { fiscalYearChange: { printed: ["3月", "12月"], assumed: ["3月", "3月"] } }).kind).toBe("hold");
    expect(plan(e, d, { irregularPeriods: [{ yearEnd: "2026-12-31", months: 9 }] }).kind).toBe("hold");
    expect(plan(e, d, { amendments: { status: "incomplete", blockedBy: "S1" } }).kind).toBe("hold");
    expect(plan(e, draft([2023, 2024, 2025, 2026, 2027], { _会計基準がそろわない項目: ["x"] })).kind).toBe("hold");
  });

  it("holds when the source id already names a different document", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    e.sources.push({ id: "yuho-2027", title: "別の書類", publisher: "x", url: "https://example.test/other.pdf", accessedAt: "2027-01-01" });
    expect(plan(e, draft([2023, 2024, 2025, 2026, 2027])).kind).toBe("hold");
  });

  it("holds when a registered year inside the window is missing from the new filing", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    const d = draft([2023, 2025, 2026, 2027]);
    expect(plan(e, d).kind).toBe("hold");
  });

  it("reports 'current' when the new filing has no year the entry lacks", () => {
    expect(plan(entry([2023, 2024, 2025, 2026, 2027]), draft([2023, 2024, 2025, 2026, 2027])).kind).toBe("current");
  });

  it("does not add the source twice when the entry already has it", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    e.sources.push({ id: "yuho-2027", title: "有価証券報告書－第2027期", publisher: "x", url: "https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/DOC2027.pdf", accessedAt: "2027-01-01" });
    const result = plan(e, draft([2023, 2024, 2025, 2026, 2027]));
    expect(result.kind === "update" && result.source).toBeNull();
  });

  it("keeps every registered year when the new filing's table shares no year with the entry (the first year of consolidation prints only itself)", () => {
    const result = plan(entry([2022, 2023, 2024, 2025, 2026]), draft([2027]));
    expect(result.kind).toBe("update");
    if (result.kind !== "update") return;
    expect(result.financials.map((r: { periodEnd: string }) => r.periodEnd)).toEqual(["2022-03-31", "2023-03-31", "2024-03-31", "2025-03-31", "2026-03-31", "2027-03-31"]);
    // nothing is retired: the filing prints nothing about the registered years, so it cannot retire them
    expect(result.dropped).toEqual([]);
    expect(result.added.map((r: { fiscalYear: string }) => r.fiscalYear)).toEqual(["2027年3月期"]);
    // the kept rows are the registered ones, untouched
    expect(result.financials[0]).toMatchObject({ note: "2022の注記", sourceIds: ["yuho-2022"] });
  });

  it("names the scope of the first consolidated year beside years that all say 提出会社単体 (JCE-448)", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    setBasis(e.financials);
    const result = plan(e, draft([2027]));
    expect(result.kind).toBe("update");
    if (result.kind !== "update") return;
    expect(result.financials.at(-1)).toMatchObject({ revenueBasis: "連結（2027年3月期より連結財務諸表を作成）", netIncomeBasis: "連結（2027年3月期より連結財務諸表を作成）" });
    expect(result.financials[4].revenueBasis).toMatch(/^提出会社単体/);
  });

  it("holds when the merge would leave the scope note on only some years, naming each range (another scope than 提出会社単体)", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    for (const r of e.financials as Record<string, unknown>[]) r.revenueBasis = r.netIncomeBasis = "継続事業のみ";
    const result = plan(e, draft([2027]));
    expect(result.kind).toBe("hold");
    if (result.kind !== "hold") return;
    expect(result.reasons.join()).toContain("集計範囲");
    expect(result.reasons.join()).toContain("2022年3月期〜2026年3月期");
    expect(result.reasons.join()).toContain("2027年3月期");
  });

  it("holds when the new year alone would lack the scope note every registered year carries (slide across a basis change)", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    setBasis(e.financials);
    const result = plan(e, draft([2023, 2024, 2025, 2026, 2027]));
    expect(result.kind).toBe("hold");
    if (result.kind === "hold") expect(result.reasons.join()).toContain("集計範囲");
  });

  it("updates as usual when the new filing's rows carry the same scope note as the registered years", () => {
    const e = entry([2022, 2023, 2024, 2025, 2026]);
    setBasis(e.financials);
    const d = draft([2023, 2024, 2025, 2026, 2027]);
    setBasis(d.financials);
    expect(plan(e, d).kind).toBe("update");
  });

  it("keeps R&D only while its year is still in the table (JCE-110 names a registered year)", () => {
    const rd = (year: number) => ({ fiscalYear: `${year}年3月期`, periodEnd: `${year}-03-31`, label: "研究開発費", amount: 1000, sourceIds: [`yuho-${year}`], locator: "【研究開発活動】" });
    const staying = entry([2022, 2023, 2024, 2025, 2026]) as ReturnType<typeof entry> & { researchAndDevelopment?: unknown };
    staying.researchAndDevelopment = rd(2026);
    const kept = plan(staying as ReturnType<typeof entry>, draft([2023, 2024, 2025, 2026, 2027]));
    expect(kept.kind).toBe("update");
    if (kept.kind === "update") expect(kept.researchAndDevelopment).toMatchObject({ fiscalYear: "2026年3月期" });

    const leaving = entry([2022, 2023, 2024, 2025, 2026]) as ReturnType<typeof entry> & { researchAndDevelopment?: unknown };
    leaving.researchAndDevelopment = rd(2021); // a year the entry does not hold: 2022 now stays registered (JCE-343)
    const gone = plan(leaving as ReturnType<typeof entry>, draft([2023, 2024, 2025, 2026, 2027]));
    expect(gone.kind).toBe("update");
    if (gone.kind === "update") expect(gone.researchAndDevelopment).toBeNull();
  });
});

describe("revisionChange", () => {
  it("lists the figures of the years that left and the years that arrived", () => {
    const { before, after } = revisionChange([row(2022)], [row(2027)]);
    expect(before.every((c: { fiscalYear: string }) => c.fiscalYear === "2022年3月期")).toBe(true);
    expect(after).toContainEqual({ fiscalYear: "2027年3月期", field: "revenue", value: 2027 * 1_000_000 });
    expect(after).toHaveLength(6);
  });
});

describe("which filing is newer — decided from the entry alone", () => {
  const e = entry([2022, 2023, 2024, 2025, 2026]);
  it("is newer only when the newest filing's fiscal year ends after the newest registered year", () => {
    expect(latestPeriod(e)).toBe("2026-03-31");
    expect(filingStatus({ periodEnd: "2027-03-31" }, e)).toBe("newer");
    expect(filingStatus({ periodEnd: "2026-03-31" }, e)).toBe("current");
    expect(filingStatus({ periodEnd: "2025-03-31" }, e)).toBe("current");
    expect(filingStatus(undefined, e)).toBe("current");
  });

  it("never skips a filing it cannot date: a missing fiscal year end is 'unknown', not 'current'", () => {
    expect(filingStatus({ periodEnd: "" }, e)).toBe("unknown");
  });

  it("starts scanning after the newest registered filing was submitted, or after its year end when that is not known", () => {
    const dated = entry([2025, 2026]);
    dated.sources[0] = { ...dated.sources[0], publishedAt: "2026-06-26" } as (typeof dated.sources)[number];
    expect(scanFrom(dated)).toBe("2026-06-26");
    expect(scanFrom(entry([2025, 2026]))).toBe("2026-03-31");
  });
});

describe("rehearsalEntry", () => {
  it("removes the newest year, and its source when nothing else cites it, so the rehearsal re-adds both", () => {
    const rehearsal = rehearsalEntry(entry([2022, 2023, 2024, 2025, 2026]));
    expect(rehearsal?.removed.fiscalYear).toBe("2026年3月期");
    expect(rehearsal?.entry.financials.map((r: { periodEnd: string }) => r.periodEnd).at(-1)).toBe("2025-03-31");
    expect(rehearsal?.entry.sources).toEqual([]);
  });

  it("keeps a source that other rows still cite", () => {
    const e = entry([2025, 2026]);
    e.financials[0] = { ...e.financials[0], sourceIds: ["yuho-2025", "yuho-2026"] } as (typeof e.financials)[number];
    expect(rehearsalEntry(e)?.entry.sources).toHaveLength(1);
  });

  it("does not change the entry it is given, and refuses an entry with no figures", () => {
    const e = entry([2025, 2026]);
    const before = JSON.stringify(e);
    rehearsalEntry(e);
    expect(JSON.stringify(e)).toBe(before);
    expect(rehearsalEntry({ ...e, financials: [] })).toBeNull();
  });

  it("round-trips: planning against the rehearsal entry re-adds exactly the removed year", () => {
    const full = entry([2022, 2023, 2024, 2025, 2026]);
    const rehearsal = rehearsalEntry(full)!;
    const d = draft([2022, 2023, 2024, 2025, 2026]);
    const result = plan(rehearsal.entry as typeof full, d);
    expect(result.kind).toBe("update");
    if (result.kind === "update") {
      expect(result.added.map((r: { fiscalYear: string }) => r.fiscalYear)).toEqual(["2026年3月期"]);
      expect(result.source?.id).toBe("yuho-2026");
    }
  });
});

describe("exit code and report", () => {
  const o = (result: string, over: object = {}) => ({ id: "a", result, detail: "", ...over }) as Parameters<typeof exitCodeFor>[0][number];
  it("is 0 for a quiet day, for candidates, and for held companies — a held company is a decision for a person", () => {
    expect(exitCodeFor([], null)).toBe(0);
    expect(exitCodeFor([o("would-update"), o("held"), o("current")], null)).toBe(0);
  });

  it("is 1 for a failed company, an undatable filing, or a fatal problem — never green on failure", () => {
    expect(exitCodeFor([o("would-update"), o("failed")], null)).toBe(1);
    expect(exitCodeFor([o("unknown")], null)).toBe(1);
    expect(exitCodeFor([], "EDINET の日次索引 3 日を確認できず")).toBe(1);
  });

  const scope = { companies: 258, from: "2026-06-26", to: "2027-07-01" };
  const candidate = o("would-update", { id: "acme", tier: "published", newFiling: { docID: "S1", submitted: "2027-06-26", periodEnd: "2027-03-31" }, added: [row(2027)], dropped: [row(2022)], source: { id: "yuho-2027", url: "u", title: "t", accessedAt: "x" } });

  it("reports counts, the added figures and the reasons, and leaves out functions", () => {
    const report = buildReport({ mode: "dry-run", today: "2027-07-01", scope, outcomes: [{ ...candidate, undo: () => {} }, o("held", { id: "b", reasons: ["遡及修正の可能性"] }), o("failed", { id: "c", detail: "証拠パックを作れない" })], fatal: null });
    expect(report.counts).toMatchObject({ companies: 258, withNewFiling: 3, wouldUpdate: 1, held: 1, failed: 1 });
    expect(report.exitCode).toBe(1);
    expect(report.outcomes[0]).toMatchObject({ id: "acme", added: [{ fiscalYear: "2027年3月期", revenue: 2027 * 1_000_000 }], dropped: ["2022年3月期"], source: { id: "yuho-2027" } });
    expect(JSON.stringify(report)).not.toContain("undo");
  });

  it("renders a summary a person can act on: candidates with figures, held reasons, failures", () => {
    const text = renderSummary(buildReport({ mode: "dry-run", today: "2027-07-01", scope, outcomes: [candidate, o("held", { id: "b", reasons: ["遡及修正の可能性"] }), o("failed", { id: "c", detail: "証拠パックを作れない" })], fatal: null }));
    expect(text).toContain("更新候補");
    expect(text).toContain("acme（published） | 2027年3月期 | 2,027百万円");
    expect(text).toContain("遡及修正の可能性");
    expect(text).toContain("証拠パックを作れない");
  });

  it("says plainly that there was nothing new, and says so loudly when the run failed", () => {
    expect(renderSummary(buildReport({ mode: "dry-run", today: "2027-07-01", scope, outcomes: [], fatal: null }))).toContain("新しい有価証券報告書はありません");
    expect(renderSummary(buildReport({ mode: "dry-run", today: "2027-07-01", scope, outcomes: [], fatal: "索引を確認できない" }))).toContain("**失敗: 索引を確認できない**");
  });
});

describe("message", () => {
  it("scrubs the EDINET API key from anything it prints", () => {
    process.env.EDINET_API_KEY = "secret-key-123";
    try {
      expect(message(new Error("GET https://api.edinet-fsa.go.jp/x?Subscription-Key=secret-key-123 failed"))).not.toContain("secret-key-123");
      // A checker that fails prints its passing checks to stdout and the mismatches to stderr: both reach the report.
      const failed = Object.assign(new Error("Command failed"), { stdout: "x: 10 件の数値を有報XBRLと照合\n前期有報との比較: 24 行一致", stderr: "\n不一致 1 件:\n  - 2026年6月期 revenue: 有報 100 / 登録 99" });
      expect(message(failed)).toContain("不一致 1 件");
      expect(message(failed)).toContain("2026年6月期 revenue");
    } finally {
      delete process.env.EDINET_API_KEY;
    }
  });
});

describe("newestFilings", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "index-"));
    await mkdir(dir, { recursive: true });
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  const day = (date: string, results: object[]) => writeFile(join(dir, `${date}.json`), JSON.stringify({ results }));
  const filing = (docID: string, secCode: string, submitDateTime: string, over: object = {}) => ({ docID, secCode, docTypeCode: "120", submitDateTime, periodEnd: "2026-03-31", filerName: "株式会社テスト", withdrawalStatus: "0", ...over });

  it("picks the latest 有報 per code in one pass and ignores other document types and other codes", async () => {
    await day("2026-06-26", [filing("A", "10000", "2026-06-26 09:00"), filing("X", "20000", "2026-06-26 09:00")]);
    await day("2027-06-25", [filing("B", "10000", "2027-06-25 15:00"), filing("C", "10000", "2027-06-25 16:00", { docTypeCode: "130" })]);
    const found = newestFilings(dir);
    expect(found.get("1000")).toMatchObject({ docID: "B", submitted: "2027-06-25" });
    expect(found.get("2000")?.docID).toBe("X");
  });

  it("does not take the report of a trust the company manages for the company's own (JCE-450)", async () => {
    await day("2026-06-26", [filing("A", "10000", "2026-06-26 09:00", { ordinanceCode: "010" })]);
    await day("2026-08-28", [filing("B", "10000", "2026-08-28 15:00", { ordinanceCode: "030", periodEnd: "2026-05-31" })]);
    expect(newestFilings(dir).get("1000")?.docID).toBe("A");
  });

  it("does not count a withdrawn filing as the filing of record", async () => {
    await day("2026-06-26", [filing("A", "10000", "2026-06-26 09:00")]);
    await day("2027-06-25", [filing("B", "10000", "2027-06-25 15:00", { withdrawalStatus: "1" })]);
    expect(newestFilings(dir).get("1000")?.docID).toBe("A");
  });

  it("returns nothing for a directory that does not exist", () => {
    expect(newestFilings(join(dir, "missing")).size).toBe(0);
  });
});

describe("why the EDINET index could not be vouched for", () => {
  const scope = { companies: 258, from: "2026-06-26", to: "2026-10-16" };
  const problems = [{ date: "2026-10-16", kind: "not-final", detail: "作成 2026-10-16 00:02 は当日以前（EDINET の夜間バッチ後に確定する）", retryable: true }];

  it("puts each day's reason in the report and in the job summary, so the log says why the run failed", () => {
    const fatal = "EDINET の日次索引 1 日を確認できず — 2026-10-16 not-final";
    const report = buildReport({ mode: "dry-run", today: "2026-10-17", scope, outcomes: [], fatal, indexProblems: problems });
    expect(report.exitCode).toBe(1);
    expect(report.indexProblems).toEqual(problems);
    const text = renderSummary(report);
    expect(text).toContain("2026-10-16");
    expect(text).toContain("not-final");
    expect(text).toContain("再実行で解決しうる");
  });

  it("has no index problems on an ordinary day", () => {
    expect(buildReport({ mode: "dry-run", today: "2026-10-17", scope, outcomes: [], fatal: null }).indexProblems).toEqual([]);
  });

  it("never writes the API key into the report, whatever text a reason carries", () => {
    process.env.EDINET_API_KEY = "key-0123456789-abc";
    try {
      const leaky = [{ date: "2026-10-16", kind: "other", detail: "failed for key-0123456789-abc via Subscription-Key=key-0123456789-abc", retryable: false }];
      const report = buildReport({ mode: "dry-run", today: "2026-10-17", scope, outcomes: [], fatal: null, indexProblems: leaky });
      expect(JSON.stringify(report) + renderSummary(report)).not.toContain("key-0123456789-abc");
    } finally {
      delete process.env.EDINET_API_KEY;
    }
  });
});

describe("groupReasons", () => {
  const r = (date: string, kind = "key-rejected", detail = "HTTP 401") => ({ date, kind, detail, retryable: false });
  it("folds consecutive days with the same reason into one line and keeps different reasons apart", () => {
    const groups = groupReasons([r("2026-10-14"), r("2026-10-15"), r("2026-10-16"), r("2026-10-17", "not-final", "確定前")]);
    expect(groups).toEqual([
      { from: "2026-10-14", to: "2026-10-16", days: 3, kind: "key-rejected", detail: "HTTP 401", retryable: false },
      { from: "2026-10-17", to: "2026-10-17", days: 1, kind: "not-final", detail: "確定前", retryable: false },
    ]);
  });
  it("is empty for no reasons", () => expect(groupReasons([])).toEqual([]));
});

describe("comparableYears (JCE-346)", () => {
  const registered = [
    { periodEnd: "2020-08-31", profit: -5, profitLabel: "経常損失(△)" },
    { periodEnd: "2025-08-31", profit: -7, profitLabel: "経常損失(△)", netAssetsLabel: null },
  ];
  const drafted = [{ periodEnd: "2025-08-31", profit: -8, profitLabel: "経常利益又は経常損失(△)", netAssetsLabel: "純資産額" }];

  it("shows the verifier the years the new filing prints, under its row names, with the registered figures", () => {
    expect(comparableYears(registered, drafted)).toEqual([{ periodEnd: "2025-08-31", profit: -7, profitLabel: "経常利益又は経常損失(△)", netAssetsLabel: null }]);
  });

  it("does not touch the registered rows", () => {
    comparableYears(registered, drafted);
    expect(registered[1].profitLabel).toBe("経常損失(△)");
  });
});
