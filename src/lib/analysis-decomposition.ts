import { median } from "@/lib/industry-figures";
import { industryPosition, PEER_WINDOW_DAYS, profitLineKind, type IndustryPosition } from "@/lib/report-metrics";
import { interestBearingDebt, statementChanges } from "@/lib/statement-metrics";
import { remember } from "@/lib/utils/per-company";
import type { Company, FinancialRecord, FinancialStatements, IndustryId, StatementRole } from "@/types/company";
import type { AnalysisGroup, AnalysisPerspectiveId, AnalysisRow } from "@/lib/company-analysis";

/**
 * The decomposition layer of the analysis SaaS (JCE-096, Phase 1): the macro-style decompositions of the
 * operator's 分析システム提案 (完全版仕様) as pure functions over the printed five-year records — A1 増益分解
 * (Bennet midpoint), A2 業界成長への寄与度 (leave-one-out), A3 セグメント寄与 (JCE-097, Phase 1.5: the
 * segment note's own two years of one filing), B1 純資産の増減分解, C1 資産増減の調達内訳,
 * E1 トレンド乖離 (Theil–Sen extrapolation), F2 利益率の安定性, F3 成長の資産効率, and — under the operator's
 * 2026-11-23 decision recorded in JCE-096 — D1 純資産利益率 and F1 DuPont/Shapley, which live only in this
 * analysis layer, labelled 計算値 like every computed row here.
 *
 * The family rules are the report layer's: a module whose inputs are not all printed, or whose two periods are
 * not comparable (a different accounting standard, a different revenue scope, a fiscal period shorter than
 * twelve months), is suppressed whole — never approximated, never filled in. A suppressed module's reason is
 * kept on the registry for tests and administration and is never shown to readers. Nothing is stored: the
 * values are computed at static generation, like the rest of the analysis layer. No score, no grade, no
 * verdict — a decomposition states how a change is made up, never whether it is good.
 *
 * JCE-098 (Phase 2) adds the detail modules — A-full 営業利益の3要因分解, B2 純資産の完全分解,
 * D2 増分ROIC — over `financialStatements` (JCE-092, expanded in JCE-098): the two newest statement
 * years of one filing, so their difference is a difference as filed in that one document (the block's
 * docId is the statements layer's asFiledIn, JCE-098).
 *
 * JCE-102 (SaaS Step 3) adds C2 資金ギャップ over the cash-flow rows registered in the same blocks:
 * the filer's own fixed-asset acquisition outflow and operating cash flow of the newest year, and
 * the change in working capital (売上債権 + 棚卸資産 − 仕入債務) between the two balance sheets.
 */

export type DecompResult = { status: "ok"; group: AnalysisGroup } | { status: "suppressed"; reason: string };

const suppressed = (reason: string): DecompResult => ({ status: "suppressed", reason });

type Ctx = {
  /** Comparable peers of the primary industry, this company included (the report layer's peer set). */
  peers: Company[];
  /** The company's primary industry is finance (銀行・保険・証券・その他金融). */
  finance: boolean;
};

export type DecompModuleDef = {
  id: string;
  version: number;
  title: string;
  perspectives: AnalysisPerspectiveId[];
  kind: "calculated" | "estimated";
  run: (company: Company, ctx: Ctx) => DecompResult;
};

/* ---------- shared preprocessing ---------- */

const byPeriod = remember((records: FinancialRecord[]): readonly FinancialRecord[] => [...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)));
const latestOf = (c: Company): FinancialRecord | undefined => byPeriod(c.financials).at(-1);

function primaryIndustry(company: Company): IndustryId | null {
  return (company.industries.find((ref) => ref.primary) ?? company.industries[0])?.industryId ?? null;
}

/** The same peer set the report's distributions rest on: primary industry, latest year within the window. */
function comparablePeers(company: Company, companies: Company[]): Company[] {
  const industryId = primaryIndustry(company);
  if (!industryId) return [];
  const members = companies.filter((c) => primaryIndustry(c) === industryId);
  if (!members.some((c) => c.id === company.id)) members.push(company);
  const ownEnd = latestOf(company)?.periodEnd;
  if (ownEnd === undefined) return members;
  return members.filter((c) => {
    const end = latestOf(c)?.periodEnd;
    return end !== undefined && Math.abs(Date.parse(end) - Date.parse(ownEnd)) <= PEER_WINDOW_DAYS * 86_400_000;
  });
}

type Pair = { prev: FinancialRecord; latest: FinancialRecord };

const pairOf = (c: Company): Pair | null => {
  const records = byPeriod(c.financials);
  const latest = records.at(-1);
  const prev = records.at(-2);
  return latest && prev ? { prev, latest } : null;
};

/**
 * A fiscal period shorter than twelve months (決算期変更) cannot carry a year-on-year change. The records
 * hold no month count, so the gap between consecutive period ends is the deterministic proxy: under 340
 * days is a short period (JCE-096).
 */
const SHORT_PERIOD_DAYS = 340;
const shortGap = (a: FinancialRecord, b: FinancialRecord): boolean =>
  Date.parse(b.periodEnd) - Date.parse(a.periodEnd) < SHORT_PERIOD_DAYS * 86_400_000;

const unionSources = (records: FinancialRecord[]): string[] => [...new Set(records.flatMap((r) => r.sourceIds))];

function pairCheck(c: Company, opts: { finance?: boolean; scope?: boolean }): { pair: Pair } | { reason: string } {
  if (opts.finance && primaryIndustry(c) === "finance") return { reason: "金融業は対象外です" };
  const pair = pairOf(c);
  if (!pair) return { reason: "2期分のレコードがありません" };
  if (pair.prev.accountingStandard !== pair.latest.accountingStandard) return { reason: "前期と会計基準が異なります" };
  if (opts.scope && pair.prev.revenueBasis !== pair.latest.revenueBasis) return { reason: "前期と売上の範囲が異なります" };
  if (shortGap(pair.prev, pair.latest)) return { reason: "決算期が12か月未満です" };
  return { pair };
}

/** A swing past ±30% in revenue or total assets flags a likely change of consolidation scope; stated, never explained. */
function bigChangeNote(pair: Pair): string | null {
  const swung = (pick: (r: FinancialRecord) => number | null, label: string): string | null => {
    const prev = pick(pair.prev);
    const latest = pick(pair.latest);
    return prev !== null && latest !== null && prev > 0 && Math.abs(latest / prev - 1) > 0.3 ? label : null;
  };
  const parts = [swung((r) => r.revenue, "売上高"), swung((r) => r.totalAssets, "総資産")].filter((p): p is string => p !== null);
  return parts.length > 0 ? `前期比で${parts.join("と")}が30%を超えて変動しています。連結範囲の変更などが含まれている場合があります。` : null;
}

const caution = (pair: Pair): { caution?: string } => {
  const note = bigChangeNote(pair);
  return note ? { caution: note } : {};
};

function position(own: number, peers: Company[], read: (c: Company) => number | null): IndustryPosition | null {
  const values = peers.map(read).filter((v): v is number => v !== null);
  return industryPosition(own, values);
}

const popStd = (values: number[]): number => {
  const mean = values.reduce((a, v) => a + v, 0) / values.length;
  return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
};

/** 純利益率 is readable only when net income covers the same perimeter as revenue (the report layer's rule). */
const marginReadable = (r: FinancialRecord): boolean => r.netIncomeBasis === undefined || r.netIncomeBasis === r.revenueBasis;

/* ---------- A1: 増益分解 (Bennet midpoint) ---------- */

/** The Bennet midpoint split of a profit change: the two effects add up to the change itself, exactly. */
export function bennetA1(r0: number, p0: number, r1: number, p1: number): { revenueEffect: number; marginEffect: number; profitChange: number } {
  const m0 = p0 / r0;
  const m1 = p1 / r1;
  return {
    revenueEffect: (r1 - r0) * ((m0 + m1) / 2),
    marginEffect: (m1 - m0) * ((r0 + r1) / 2),
    profitChange: p1 - p0,
  };
}

type A1Values = ReturnType<typeof bennetA1> & { bridge: number; netIncomeChange: number };

const a1Values = remember((c: Company): A1Values | null => {
  const checked = pairCheck(c, { finance: true, scope: true });
  if ("reason" in checked) return null;
  const { prev, latest } = checked.pair;
  const kind = profitLineKind(latest.profitLabel);
  if (!kind || profitLineKind(prev.profitLabel) !== kind) return null;
  if (prev.revenue === null || latest.revenue === null || prev.revenue <= 0 || latest.revenue <= 0) return null;
  if (prev.profit === null || latest.profit === null || prev.netIncome === null || latest.netIncome === null) return null;
  return {
    ...bennetA1(prev.revenue, prev.profit, latest.revenue, latest.profit),
    bridge: latest.netIncome - latest.profit - (prev.netIncome - prev.profit),
    netIncomeChange: latest.netIncome - prev.netIncome,
  };
});

const a1: DecompModuleDef = {
  id: "a1",
  version: 1,
  title: "利益増減の内訳",
  perspectives: ["growth", "profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    const checked = pairCheck(company, { finance: true, scope: true });
    if ("reason" in checked) return suppressed(checked.reason);
    const { prev, latest } = checked.pair;
    const kind = profitLineKind(latest.profitLabel);
    if (!kind || profitLineKind(prev.profitLabel) !== kind) return suppressed("利益行の種類が前期と異なります");
    const values = a1Values(company);
    if (!values) return suppressed("分解に必要な印字値が揃っていません");
    const fiscalYear = latest.fiscalYear;
    const sourceIds = unionSources([prev, latest]);
    const row = (key: string, title: string, formula: string, value: number, read: (v: A1Values) => number): AnalysisRow => ({
      key,
      title,
      formula,
      kind: "computed",
      unit: "yen",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = a1Values(c);
        return v ? read(v) : null;
      }),
    });
    const notes = [
      bigChangeNote(checked.pair),
      prev.profit !== null && latest.profit !== null && (prev.profit < 0 || latest.profit < 0)
        ? "前期または最新期が赤字のため、利益率効果は赤字幅の拡大・縮小として読んでください。"
        : null,
    ].filter((n): n is string => n !== null);
    return {
      status: "ok",
      group: {
        id: "a1",
        title: "利益増減の内訳（寄与度分解）",
        rows: [
          row("a1-revenue-effect", "売上効果", "売上高の増減 ×（前期と最新期の利益率の平均）", values.revenueEffect, (v) => v.revenueEffect),
          row("a1-margin-effect", "利益率効果", "利益率の増減 ×（前期と最新期の売上高の平均）", values.marginEffect, (v) => v.marginEffect),
          row("a1-profit-change", `${kind}の増減`, `最新期の${kind} − 前期の${kind}`, values.profitChange, (v) => v.profitChange),
          row("a1-bridge", "税・特別損益・非支配株主帰属分などの変動", "純利益と利益の差の増減", values.bridge, (v) => v.bridge),
          row("a1-net-income-change", "純利益の増減", `最新期の${latest.netIncomeLabel} − 前期の${prev.netIncomeLabel}`, values.netIncomeChange, (v) => v.netIncomeChange),
        ],
        ...(notes.length > 0 ? { note: notes.join("") } : {}),
        ...caution(checked.pair),
      },
    };
  },
};

/* ---------- A2: 業界成長への寄与度 (leave-one-out) ---------- */

const a2Member = remember((c: Company): { r0: number; r1: number } | null => {
  const checked = pairCheck(c, { scope: true });
  if ("reason" in checked) return null;
  const { prev, latest } = checked.pair;
  if (prev.revenue === null || latest.revenue === null || prev.revenue <= 0 || latest.revenue <= 0) return null;
  return { r0: prev.revenue, r1: latest.revenue };
});

const a2: DecompModuleDef = {
  id: "a2",
  version: 1,
  title: "業界の成長と自社の寄与",
  perspectives: ["scale"],
  kind: "calculated",
  run: (company, ctx) => {
    const members = ctx.peers
      .map((c) => ({ company: c, m: a2Member(c) }))
      .filter((x): x is { company: Company; m: { r0: number; r1: number } } => x.m !== null);
    const own = members.find((x) => x.company.id === company.id);
    if (!own) return suppressed("自社の両期の売上高がありません");
    if (members.length < 10) return suppressed("業界の対象会社が10社未満です");
    const sum0 = members.reduce((a, x) => a + x.m.r0, 0);
    const sum1 = members.reduce((a, x) => a + x.m.r1, 0);
    const growth = sum1 / sum0 - 1;
    const stats = members.map((x) => {
      const rest0 = sum0 - x.m.r0;
      const rest1 = sum1 - x.m.r1;
      return {
        growth: x.m.r1 / x.m.r0 - 1,
        relative: x.m.r1 / x.m.r0 - 1 - (rest1 / rest0 - 1),
        contribution: (x.m.r1 - x.m.r0) / sum0,
        share: x.m.r1 / sum1,
      };
    });
    const ownStats = stats[members.indexOf(own)]!;
    const latest = latestOf(company)!;
    const hhi = Math.round(stats.reduce((a, s) => a + s.share * s.share, 0) * 10_000);
    const maxShare = Math.max(...stats.map((s) => s.share));
    const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
    const rows: AnalysisRow[] = [
      {
        key: "a2-relative-growth",
        title: "自社を除く業界との成長差",
        formula: "自社の売上成長率 − 自社を除いた業界の売上成長率",
        kind: "computed",
        unit: "percent-change",
        value: ownStats.relative,
        fiscalYear: latest.fiscalYear,
        sourceIds: latest.sourceIds,
        industry: industryPosition(ownStats.relative, stats.map((s) => s.relative)),
      },
      {
        key: "a2-contribution",
        title: "業界成長への寄与度",
        formula: "自社の売上高の増減 ÷ 前期の業界売上高の合計",
        kind: "computed",
        unit: "points",
        value: ownStats.contribution,
        fiscalYear: latest.fiscalYear,
        sourceIds: latest.sourceIds,
        industry: industryPosition(ownStats.contribution, stats.map((s) => s.contribution)),
      },
      ...(Math.abs(growth) >= 0.005
        ? [
            {
              key: "a2-contribution-share",
              title: "業界成長に占める割合",
              formula: "自社の寄与度 ÷ 業界成長率",
              kind: "computed",
              unit: "percent" as const,
              value: ownStats.contribution / growth,
              fiscalYear: latest.fiscalYear,
              sourceIds: latest.sourceIds,
              industry: null,
            } satisfies AnalysisRow,
          ]
        : []),
      {
        key: "a2-revenue-share",
        title: "業界の売上シェア",
        formula: "自社の売上高 ÷ 業界の売上高の合計",
        kind: "computed",
        unit: "percent",
        value: ownStats.share,
        fiscalYear: latest.fiscalYear,
        sourceIds: latest.sourceIds,
        industry: industryPosition(ownStats.share, stats.map((s) => s.share)),
      },
    ];
    return {
      status: "ok",
      group: {
        id: "a2",
        title: "業界の成長と自社の寄与",
        rows,
        note:
          `対象は主たる産業が同じ掲載企業のうち両期の売上高がある${members.length}社で、業界全体の売上成長率は${pct(growth)}です。` +
          `集中度（HHI）は${hhi}、最大手のシェアは${pct(maxShare)}です。` +
          (maxShare > 0.5 ? "最大手のシェアが業界売上の半分を超えています。" : "") +
          "親子上場の会社同士では、売上が二重に数えられている場合があります。",
      },
    };
  },
};

/* ---------- A3: セグメント寄与 (JCE-097) ---------- */

type A3Values = {
  totalChange: number;
  base: number;
  parts: { businessId: string; name: string; change: number; contribution: number }[];
  adjustment: number;
  oneSided: number;
};

const a3Values = remember((c: Company): A3Values | null => {
  const seg = c.segmentRevenue;
  if (!seg?.previous) return null;
  const checked = pairCheck(c, { scope: true });
  if ("reason" in checked) return null;
  const { prev, latest } = checked.pair;
  // The two segment years must be the pair's own years: the block's current year is the newest record's
  // year and its prior column is the record before it (integrity keeps the prior year among the records;
  // this keeps the difference on the records the comparability rules were checked against).
  if (latest.periodEnd !== seg.periodEnd || prev.periodEnd !== seg.previous.periodEnd) return null;
  if (prev.revenue === null || latest.revenue === null || prev.revenue <= 0) return null;
  const priorById = new Map(seg.previous.items.map((i) => [i.businessId, i.amount]));
  const currentIds = new Set(seg.items.map((i) => i.businessId));
  const parts: A3Values["parts"] = [];
  for (const item of seg.items) {
    const before = priorById.get(item.businessId);
    if (before === undefined) continue;
    const change = item.amount - before;
    parts.push({
      businessId: item.businessId,
      name: c.businesses.find((b) => b.id === item.businessId)?.name ?? item.businessId,
      change,
      contribution: change / prev.revenue,
    });
  }
  if (parts.length < 2) return null;
  const oneSided = seg.items.filter((i) => !priorById.has(i.businessId)).length + seg.previous.items.filter((i) => !currentIds.has(i.businessId)).length;
  const totalChange = latest.revenue - prev.revenue;
  const adjustment = totalChange - parts.reduce((a, p) => a + p.change, 0);
  return { totalChange, base: prev.revenue, parts, adjustment, oneSided };
});

const a3: DecompModuleDef = {
  id: "a3",
  version: 1,
  title: "セグメント別の売上寄与",
  perspectives: ["growth"],
  kind: "calculated",
  run: (company) => {
    const seg = company.segmentRevenue;
    if (!seg?.previous) return suppressed("前期のセグメント売上が登録されていません");
    const checked = pairCheck(company, { scope: true });
    if ("reason" in checked) return suppressed(checked.reason);
    const values = a3Values(company);
    if (!values) return suppressed("両期に共通する事業が2つ未満か、前期の売上高が正ではありません");
    const { prev, latest } = checked.pair;
    const fiscalYear = latest.fiscalYear;
    const sourceIds = seg.sourceIds;
    const rows: AnalysisRow[] = [
      // JCE-124: each business's yen change follows its contribution row, so the Q2 sentence can
      // state the amount the points stand for — the row is the sentence's source, as in JCE-122.
      ...[...values.parts]
        .sort((a, b) => b.contribution - a.contribution)
        .flatMap(
          (p): AnalysisRow[] => [
            {
              key: `a3-${p.businessId}`,
              title: `${p.name}の寄与`,
              formula: "その事業の売上高の増減 ÷ 前期の売上高",
              kind: "computed",
              unit: "points",
              value: p.contribution,
              fiscalYear,
              sourceIds,
              industry: null,
            },
            {
              key: `a3-${p.businessId}-change`,
              title: `${p.name}の増減`,
              formula: "その事業の売上高 − 前期の売上高",
              kind: "computed",
              unit: "yen",
              value: p.change,
              fiscalYear,
              sourceIds,
              industry: null,
            },
          ],
        ),
      {
        key: "a3-revenue-change",
        title: "売上高の増減",
        formula: `最新期の${latest.revenueLabel} − 前期の${prev.revenueLabel}`,
        kind: "computed",
        unit: "yen",
        value: values.totalChange,
        fiscalYear,
        sourceIds,
        industry: null,
      },
      ...(values.adjustment !== 0
        ? [
            {
              key: "a3-adjustment",
              title: "調整額",
              formula: "売上高の増減 − 両期に共通する事業の増減の合計",
              kind: "computed" as const,
              unit: "yen" as const,
              value: values.adjustment,
              fiscalYear,
              sourceIds,
              industry: null,
            } satisfies AnalysisRow,
          ]
        : []),
    ];
    const notes = [
      "前期のセグメント売上は、同じ有報のセグメント情報の前期欄によります。",
      values.oneSided > 0 ? "片方の期にしかない事業の金額は、調整額に含まれます。" : null,
      bigChangeNote(checked.pair),
    ].filter((n): n is string => n !== null);
    return { status: "ok", group: { id: "a3", title: "セグメント別の売上寄与", rows, note: notes.join(""), ...caution(checked.pair) } };
  },
};

/* ---------- A4: セグメント別の利益率 (JCE-110 第3段階) ---------- */

/**
 * Each segment's margin on its own sales (the note's profit over the note's sales, inter-segment included — the base
 * the profit was earned on) and its share of the revenue table (external revenue over the table's total, the share
 * JCE-038 already allows). The residual その他 is listed in neither: it is not a business a reader can name.
 */
const a4: DecompModuleDef = {
  id: "a4",
  version: 1,
  title: "セグメント別の利益率",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company) => {
    const seg = company.segmentRevenue;
    if (!seg?.profit) return suppressed("セグメント利益が登録されていません");
    const total = seg.items.reduce((a, i) => a + i.amount, 0);
    if (total <= 0) return suppressed("事業別の売上の合計が正ではありません");
    const label = seg.profit.label;
    const named = seg.profit.items
      .map((p) => ({ ...p, business: company.businesses.find((b) => b.id === p.businessId) }))
      .filter((p) => p.business && p.business.name.normalize("NFKC").trim() !== "その他");
    if (named.length < 2) return suppressed("名前のある事業が2つ未満です");
    const rows: AnalysisRow[] = [];
    for (const p of [...named].sort((a, b) => b.profit / b.sales - a.profit / a.sales)) {
      const name = p.business!.shortName ?? p.business!.name;
      const base = { kind: "computed" as const, fiscalYear: seg.fiscalYear, sourceIds: seg.sourceIds, industry: null };
      rows.push({ ...base, key: `a4-margin-${p.businessId}`, title: `${name}の${label}率`, formula: `セグメントの${label} ÷ セグメントの売上高（セグメント間を含む）`, unit: "percent", value: p.profit / p.sales });
      rows.push({ ...base, key: `a4-share-${p.businessId}`, title: `${name}の売上構成比`, formula: `その事業の${seg.label} ÷ 事業別の${seg.label}の合計`, unit: "percent", value: (seg.items.find((i) => i.businessId === p.businessId)?.amount ?? 0) / total });
    }
    return {
      status: "ok",
      group: {
        id: "a4",
        title: "セグメント別の利益率",
        rows,
        note: `セグメントの${label}と売上高は有報のセグメント情報の印字値で、利益率は計算値です。全社費用などの調整額はどの事業にも配分していません。`,
      },
    };
  },
};

/* ---------- A5: 研究開発費 / A6: 事業別の設備投資 (JCE-110, Q3 何に力を入れているか) ---------- */

/** The year's R&D as printed, and its size against the same year's printed revenue (計算値). */
const a5: DecompModuleDef = {
  id: "a5",
  version: 1,
  title: "研究開発費",
  perspectives: ["growth"],
  kind: "calculated",
  run: (company) => {
    const rd = company.researchAndDevelopment;
    if (!rd) return suppressed("研究開発費が登録されていません");
    const record = company.financials.find((f) => f.periodEnd === rd.periodEnd);
    if (!record || record.revenue === null || record.revenue <= 0) return suppressed("同じ年度の売上高がありません");
    const base = { fiscalYear: rd.fiscalYear, industry: null };
    return {
      status: "ok",
      group: {
        id: "a5",
        title: "研究開発費",
        rows: [
          { ...base, key: "a5-rnd", title: rd.label, formula: `有価証券報告書${rd.locator ? `の${rd.locator}` : ""}に印字された値`, kind: "printed", unit: "yen", value: rd.amount, sourceIds: rd.sourceIds },
          { ...base, key: "a5-rnd-ratio", title: `${rd.label}の売上高に対する割合`, formula: `${rd.label} ÷ ${record.revenueLabel}`, kind: "computed", unit: "percent", value: rd.amount / record.revenue, sourceIds: [...new Set([...rd.sourceIds, ...record.sourceIds])] },
        ],
      },
    };
  },
};

/**
 * Where the capex went, by segment: each named business's share of the segment note's capex total (計算値). The
 * residual その他 is left out of the rows as in A4, but kept in the total — a share is of everything the note allocates.
 */
const a6: DecompModuleDef = {
  id: "a6",
  version: 1,
  title: "事業別の設備投資",
  perspectives: ["growth"],
  kind: "calculated",
  run: (company) => {
    const seg = company.segmentRevenue;
    if (!seg?.capex) return suppressed("事業別の設備投資が登録されていません");
    const label = seg.capex.label;
    const total = seg.capex.items.reduce((a, i) => a + i.amount, 0);
    if (total <= 0) return suppressed("事業別の設備投資の合計が正ではありません");
    const named = seg.capex.items
      .map((i) => ({ ...i, business: company.businesses.find((b) => b.id === i.businessId) }))
      .filter((i) => i.business && i.business.name.normalize("NFKC").trim() !== "その他");
    if (named.length < 2) return suppressed("名前のある事業が2つ未満です");
    const rows: AnalysisRow[] = [...named]
      .sort((a, b) => b.amount - a.amount)
      .map((i) => ({
        key: `a6-capex-share-${i.businessId}`,
        title: `${i.business!.shortName ?? i.business!.name}が占める割合`,
        formula: `その事業の${label} ÷ 事業別の${label}の合計`,
        kind: "computed",
        unit: "percent",
        value: i.amount / total,
        fiscalYear: seg.fiscalYear,
        sourceIds: seg.sourceIds,
        industry: null,
      }));
    return {
      status: "ok",
      group: { id: "a6", title: "事業別の設備投資", rows, note: `${label}は有報のセグメント情報の印字値で、割合は計算値です。` },
    };
  },
};

/* ---------- statement pairs (JCE-098, Phase 2) ---------- */

type StmtPair = { prev: FinancialStatements; latest: FinancialStatements };

const sLine = (s: FinancialStatements, side: "incomeStatement" | "balanceSheet", role: StatementRole): number | null =>
  s[side].find((l) => l.role === role)?.amount ?? null;

/**
 * The two newest statement years, held to the same comparability rules as a record pair: they must be
 * the entry's two newest financial records (a block left behind by a refresh proves nothing about the
 * current pair), under one accounting standard, at least twelve months apart — and, where both blocks
 * name the filing they were read from, it must be the same filing, so the difference is as filed.
 */
const stmtPairOf = remember((c: Company): StmtPair | null => {
  const stmts = c.financialStatements;
  if (!stmts || stmts.length < 2) return null;
  const sorted = [...stmts].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const latest = sorted.at(-1)!;
  const prev = sorted.at(-2)!;
  const records = byPeriod(c.financials);
  const lr = records.at(-1);
  const pr = records.at(-2);
  if (!lr || !pr) return null;
  if (latest.periodEnd !== lr.periodEnd || prev.periodEnd !== pr.periodEnd) return null;
  if (latest.accountingStandard !== prev.accountingStandard || latest.consolidated !== prev.consolidated) return null;
  if (prev.docId && latest.docId && prev.docId !== latest.docId) return null;
  if (shortGap(pr, lr)) return null;
  return { prev, latest };
});

const stmtSources = (pair: StmtPair): string[] => [...new Set([...pair.prev.sourceIds, ...pair.latest.sourceIds])];

/* ---------- A-full: 営業利益の3要因分解 (JCE-098) ---------- */

type AFullValues = {
  revenueEffect: number;
  grossEffect: number;
  sgaEffect: number;
  residual: number;
  opChange: number;
  operatingGross: boolean;
};

/**
 * The Bennet split of A1 carried one level down the income statement: operating income is revenue
 * times (gross margin − SG&A ratio), so its change is the revenue effect at the average operating
 * margin, plus the gross-margin effect and the SG&A-ratio effect at the average revenue. The three
 * effects are exact against the *implied* change; against the printed operating-income change a
 * small residue can remain, because each printed line is rounded on its own — it is shown as its
 * own row rather than absorbed into an effect.
 */
export function bennetAFull(
  r0: number,
  g0: number,
  s0: number,
  o0: number,
  r1: number,
  g1: number,
  s1: number,
  o1: number,
): Omit<AFullValues, "operatingGross"> {
  const m0 = o0 / r0;
  const m1 = o1 / r1;
  const revenueEffect = (r1 - r0) * ((m0 + m1) / 2);
  const grossEffect = (g1 / r1 - g0 / r0) * ((r0 + r1) / 2);
  const sgaEffect = -(s1 / r1 - s0 / r0) * ((r0 + r1) / 2);
  const opChange = o1 - o0;
  return { revenueEffect, grossEffect, sgaEffect, residual: opChange - (revenueEffect + grossEffect + sgaEffect), opChange };
}

const aFullValues = remember((c: Company): AFullValues | null => {
  const pair = stmtPairOf(c);
  if (!pair) return null;
  const read = (s: FinancialStatements) => {
    const revenue = sLine(s, "incomeStatement", "revenue");
    const ogp = sLine(s, "incomeStatement", "operating-gross-profit");
    const gp = sLine(s, "incomeStatement", "gross-profit");
    const sga = sLine(s, "incomeStatement", "selling-general-and-administrative-expenses");
    const op = sLine(s, "incomeStatement", "operating-income");
    if (revenue === null || revenue <= 0 || sga === null || op === null) return null;
    if (ogp !== null) return { revenue, gross: ogp, sga, op, operatingGross: true };
    if (gp !== null) return { revenue, gross: gp, sga, op, operatingGross: false };
    return null;
  };
  const y0 = read(pair.prev);
  const y1 = read(pair.latest);
  if (!y0 || !y1 || y0.operatingGross !== y1.operatingGross) return null;
  return { ...bennetAFull(y0.revenue, y0.gross, y0.sga, y0.op, y1.revenue, y1.gross, y1.sga, y1.op), operatingGross: y0.operatingGross };
});

const aFull: DecompModuleDef = {
  id: "a-full",
  version: 1,
  title: "営業利益の内訳（3要因）",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    if (!stmtPairOf(company)) return suppressed("明細（財務諸表）が2期分ありません");
    const values = aFullValues(company);
    if (!values) return suppressed("売上高・売上総利益・販管費・営業利益の明細が両期そろっていません");
    const pair = stmtPairOf(company)!;
    const fiscalYear = pair.latest.fiscalYear;
    const sourceIds = stmtSources(pair);
    const row = (key: string, title: string, formula: string, value: number, read: (v: AFullValues) => number): AnalysisRow => ({
      key,
      title,
      formula,
      kind: "computed",
      unit: "yen",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = aFullValues(c);
        return v ? read(v) : null;
      }),
    });
    const grossTitle = values.operatingGross ? "営業総利益率の効果" : "売上総利益率の効果";
    const rows: AnalysisRow[] = [
      row("a-full-revenue-effect", "売上効果", "売上高の増減 ×（前期と最新期の営業利益率の平均）", values.revenueEffect, (v) => v.revenueEffect),
      row("a-full-gross-effect", grossTitle, `${values.operatingGross ? "営業総利益率" : "売上総利益率"}の増減 ×（前期と最新期の売上高の平均）`, values.grossEffect, (v) => v.grossEffect),
      row("a-full-sga-effect", "販管費率の効果", "−販管費率の増減 ×（前期と最新期の売上高の平均）", values.sgaEffect, (v) => v.sgaEffect),
      ...(values.residual !== 0
        ? [row("a-full-residual", "その他の差異", "営業利益の増減 − 3つの効果の合計（印字値の丸めなど）", values.residual, (v) => v.residual)]
        : []),
      row("a-full-op-change", "営業利益の増減", "最新期の営業利益 − 前期の営業利益", values.opChange, (v) => v.opChange),
    ];
    return {
      status: "ok",
      group: {
        id: "a-full",
        title: "営業利益の内訳（3要因分解）",
        rows,
        ...(values.operatingGross ? { note: "営業総利益（売上総利益とその他の営業収益の合計）を起点に分解しています。" } : {}),
      },
    };
  },
};

/* ---------- B1: 純資産の増減分解 ---------- */

type B1Values = { dE: number; ni: number; other: number; growth: number | null; ratio: number | null };

const b1Values = remember((c: Company): B1Values | null => {
  const checked = pairCheck(c, {});
  if ("reason" in checked) return null;
  const { prev, latest } = checked.pair;
  if (prev.netAssets === null || latest.netAssets === null || latest.netIncome === null) return null;
  const dE = latest.netAssets - prev.netAssets;
  return {
    dE,
    ni: latest.netIncome,
    other: dE - latest.netIncome,
    growth: prev.netAssets > 0 ? dE / prev.netAssets : null,
    ratio: latest.netIncome > 0 ? dE / latest.netIncome : null,
  };
});

const b1: DecompModuleDef = {
  id: "b1",
  version: 1,
  title: "純資産の増減の内訳",
  perspectives: ["stability"],
  kind: "calculated",
  run: (company, ctx) => {
    const checked = pairCheck(company, {});
    if ("reason" in checked) return suppressed(checked.reason);
    const values = b1Values(company);
    if (!values) return suppressed("純資産または純利益の印字値がありません");
    const { prev, latest } = checked.pair;
    const fiscalYear = latest.fiscalYear;
    const sourceIds = unionSources([prev, latest]);
    const yen = (key: string, title: string, formula: string, value: number, read: (v: B1Values) => number | null, kind: AnalysisRow["kind"] = "computed"): AnalysisRow => ({
      key,
      title,
      formula,
      kind,
      unit: "yen",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = b1Values(c);
        return v ? read(v) : null;
      }),
    });
    const rows: AnalysisRow[] = [
      yen("b1-net-assets-change", "純資産の増減", `最新期の${latest.netAssetsLabel ?? "純資産"} − 前期の${prev.netAssetsLabel ?? "純資産"}`, values.dE, (v) => v.dE),
      ...(values.growth !== null
        ? [
            {
              key: "b1-net-assets-growth",
              title: "純資産の前期比",
              formula: `最新期の${latest.netAssetsLabel ?? "純資産"} ÷ 前期の${prev.netAssetsLabel ?? "純資産"} − 1`,
              kind: "computed" as const,
              unit: "percent-change" as const,
              value: values.growth,
              fiscalYear,
              sourceIds,
              industry: position(values.growth, ctx.peers, (c) => b1Values(c)?.growth ?? null),
            } satisfies AnalysisRow,
          ]
        : []),
      yen("b1-net-income", `うち${latest.netIncomeLabel}`, "有価証券報告書に印字された値", values.ni, (v) => v.ni, "printed"),
      yen("b1-other-change", "その他増減", "純資産の増減 − 当期純利益", values.other, (v) => v.other),
      ...(values.ratio !== null && values.ratio >= -5 && values.ratio <= 5
        ? [
            {
              key: "b1-buildup-ratio",
              title: "純利益の純資産積上げ率",
              formula: "純資産の増減 ÷ 当期純利益",
              kind: "computed" as const,
              unit: "times" as const,
              value: values.ratio,
              fiscalYear,
              sourceIds,
              industry: position(values.ratio, ctx.peers, (c) => {
                const r = b1Values(c)?.ratio ?? null;
                return r !== null && r >= -5 && r <= 5 ? r : null;
              }),
            } satisfies AnalysisRow,
          ]
        : []),
    ];
    return {
      status: "ok",
      group: {
        id: "b1",
        title: "純資産の増減の内訳",
        rows,
        note: "その他増減には、配当や自己株式の取得、その他包括利益、資本取引のほか、非支配株主持分の変動も含まれます。",
        ...caution(checked.pair),
      },
    };
  },
};

/* ---------- B2: 純資産の完全分解 (JCE-098) ---------- */

type B2Values = {
  dE: number;
  ni: number;
  aoci: number;
  capital: number;
  treasury: number;
  nci: number | null;
  residual: number;
  netAssets: number;
};

/**
 * B1's residual, opened up with the balance sheet's own sections (the spec's formula):
 * Δ純資産 = 親会社株主に帰属する当期純利益 + Δ評価・換算差額等 + (Δ資本金 + Δ資本剰余金)
 * + 自己株式の増減（印字額） + Δ非支配株主持分 + 残差. A section the filing does not print in a
 * year counts as no balance that year — except share capital, without which the composition
 * cannot be read at all. What the formula does not name (dividends, share acquisition rights,
 * other retained-earnings movements, the lines' own rounding) stays in the residual, labelled
 * as such — never dressed up as a named item.
 */
const b2Values = remember((c: Company): B2Values | null => {
  const pair = stmtPairOf(c);
  if (!pair) return null;
  const na0 = sLine(pair.prev, "balanceSheet", "total-net-assets");
  const na1 = sLine(pair.latest, "balanceSheet", "total-net-assets");
  if (na0 === null || na1 === null) return null;
  let ni = sLine(pair.latest, "incomeStatement", "net-income-attributable-to-parent");
  if (ni === null) {
    const hasNci =
      sLine(pair.latest, "incomeStatement", "non-controlling-interests") !== null ||
      sLine(pair.prev, "balanceSheet", "non-controlling-interests") !== null ||
      sLine(pair.latest, "balanceSheet", "non-controlling-interests") !== null;
    ni = hasNci ? null : sLine(pair.latest, "incomeStatement", "net-income");
  }
  if (ni === null) return null;
  const cap0 = sLine(pair.prev, "balanceSheet", "share-capital");
  const cap1 = sLine(pair.latest, "balanceSheet", "share-capital");
  if (cap0 === null || cap1 === null) return null;
  const delta = (role: StatementRole): number =>
    (sLine(pair.latest, "balanceSheet", role) ?? 0) - (sLine(pair.prev, "balanceSheet", role) ?? 0);
  const aoci = delta("accumulated-other-comprehensive-income");
  const capital = cap1 - cap0 + delta("capital-surplus");
  const treasury = delta("treasury-shares");
  // For an IFRS filer the statements' 純資産 is the parent-attributable equity (that is what
  // `financials` records), so a change in non-controlling interests is not a component of its
  // change and must not be decomposed as one (JCE-102).
  const nciPresent =
    pair.latest.accountingStandard !== "ifrs" &&
    (sLine(pair.prev, "balanceSheet", "non-controlling-interests") !== null ||
      sLine(pair.latest, "balanceSheet", "non-controlling-interests") !== null);
  const nci = nciPresent ? delta("non-controlling-interests") : null;
  const dE = na1 - na0;
  return {
    dE,
    ni,
    aoci,
    capital,
    treasury,
    nci,
    residual: dE - (ni + aoci + capital + treasury + (nci ?? 0)),
    netAssets: na1,
  };
});

const b2: DecompModuleDef = {
  id: "b2",
  version: 1,
  title: "純資産の増減の完全分解",
  perspectives: ["stability"],
  kind: "calculated",
  run: (company, ctx) => {
    if (!stmtPairOf(company)) return suppressed("明細（財務諸表）が2期分ありません");
    const values = b2Values(company);
    if (!values) return suppressed("純資産の構成項目の明細が両期そろっていません");
    const pair = stmtPairOf(company)!;
    const fiscalYear = pair.latest.fiscalYear;
    const sourceIds = stmtSources(pair);
    const row = (key: string, title: string, formula: string, value: number, kind: AnalysisRow["kind"], read: (v: B2Values) => number | null): AnalysisRow => ({
      key,
      title,
      formula,
      kind,
      unit: "yen",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = b2Values(c);
        return v ? read(v) : null;
      }),
    });
    const rows: AnalysisRow[] = [
      row("b2-net-assets-change", "純資産の増減", "最新期の純資産 − 前期の純資産", values.dE, "computed", (v) => v.dE),
      row("b2-net-income", "親会社株主に帰属する当期純利益", "有価証券報告書に印字された値", values.ni, "printed", (v) => v.ni),
      row("b2-aoci-change", "評価・換算差額等の増減", "最新期の評価・換算差額等 − 前期の評価・換算差額等", values.aoci, "computed", (v) => v.aoci),
      row("b2-capital-change", "資本金・資本剰余金の増減", "資本金の増減 + 資本剰余金の増減", values.capital, "computed", (v) => v.capital),
      row("b2-treasury-change", "自己株式の増減", "最新期の自己株式（印字額） − 前期の自己株式（印字額）", values.treasury, "computed", (v) => v.treasury),
      ...(values.nci !== null
        ? [row("b2-nci-change", "非支配株主持分の増減", "最新期の非支配株主持分 − 前期の非支配株主持分", values.nci, "computed" as const, (v) => v.nci)]
        : []),
      row("b2-residual", "その他の変動（残差）", "純資産の増減 − 上記の合計", values.residual, "computed", (v) => v.residual),
    ];
    const notes = ["その他の変動（残差）には、配当や新株予約権の増減、利益剰余金のその他の変動、印字値の丸めが含まれます。"];
    if (values.netAssets > 0 && Math.abs(values.residual) > 0.01 * values.netAssets) notes.push("残差が純資産の1%を超えています。その他の変動が大きい期です。");
    return { status: "ok", group: { id: "b2", title: "純資産の増減の完全分解", rows, note: notes.join("") } };
  },
};

/* ---------- C1: 資産増減の調達内訳 ---------- */

type C1Values = { assetGrowth: number; equityContribution: number; liabilityContribution: number; equityRatioChange: number; selfFinancing: number | null };

const c1Values = remember((c: Company): C1Values | null => {
  const checked = pairCheck(c, { finance: true });
  if ("reason" in checked) return null;
  const { prev, latest } = checked.pair;
  if (prev.totalAssets === null || latest.totalAssets === null || prev.netAssets === null || latest.netAssets === null) return null;
  if (prev.totalAssets <= 0 || latest.totalAssets <= 0) return null;
  const dA = latest.totalAssets - prev.totalAssets;
  const dE = latest.netAssets - prev.netAssets;
  const dL = latest.totalAssets - latest.netAssets - (prev.totalAssets - prev.netAssets);
  return {
    assetGrowth: dA / prev.totalAssets,
    equityContribution: dE / prev.totalAssets,
    liabilityContribution: dL / prev.totalAssets,
    equityRatioChange: latest.netAssets / latest.totalAssets - prev.netAssets / prev.totalAssets,
    selfFinancing: dA > 0 && dA / prev.totalAssets >= 0.01 ? dE / dA : null,
  };
});

const c1: DecompModuleDef = {
  id: "c1",
  version: 1,
  title: "総資産の増減と調達の内訳",
  perspectives: ["stability"],
  kind: "calculated",
  run: (company, ctx) => {
    const checked = pairCheck(company, { finance: true });
    if ("reason" in checked) return suppressed(checked.reason);
    const values = c1Values(company);
    if (!values) return suppressed("総資産または純資産の印字値がありません");
    const { prev, latest } = checked.pair;
    const fiscalYear = latest.fiscalYear;
    const sourceIds = unionSources([prev, latest]);
    const row = (key: string, title: string, formula: string, unit: AnalysisRow["unit"], value: number, read: (v: C1Values) => number | null): AnalysisRow => ({
      key,
      title,
      formula,
      kind: "computed",
      unit,
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = c1Values(c);
        return v ? read(v) : null;
      }),
    });
    const rows: AnalysisRow[] = [
      row("c1-asset-growth", "総資産成長率", "総資産の増減 ÷ 前期の総資産", "percent-change", values.assetGrowth, (v) => v.assetGrowth),
      row("c1-equity-contribution", "純資産による寄与", "純資産の増減 ÷ 前期の総資産", "points", values.equityContribution, (v) => v.equityContribution),
      row("c1-liability-contribution", "負債による寄与", "負債（総資産 − 純資産）の増減 ÷ 前期の総資産", "points", values.liabilityContribution, (v) => v.liabilityContribution),
      row("c1-equity-ratio-change", "自己資本比率の変化", "最新期の自己資本比率 − 前期の自己資本比率", "points", values.equityRatioChange, (v) => v.equityRatioChange),
      ...(values.selfFinancing !== null
        ? [row("c1-self-financing-ratio", "自己調達比率", "純資産の増減 ÷ 総資産の増減", "percent", values.selfFinancing, (v) => v.selfFinancing)]
        : []),
    ];
    const note = bigChangeNote(checked.pair);
    return { status: "ok", group: { id: "c1", title: "総資産の増減と調達の内訳", rows, ...(note ? { note } : {}), ...caution(checked.pair) } };
  },
};

/* ---------- C2: 資金ギャップ (JCE-102) ---------- */

type C2Values = {
  operatingCashFlow: number;
  capex: number;
  capexLabel: string;
  workingCapital: number;
  workingCapitalChange: number;
  gap: number;
  /** JCE-110: printed where registered; absent rows are simply not shown. */
  depreciation: number | null;
  depreciationLabel: string | null;
  investingCashFlow: number | null;
  /** The prior year's capex outlay from the same filing's prior column, when that block carries it. */
  prevCapex: number | null;
  /** JCE-122: the prior year's depreciation, from the same filing's prior column only. */
  prevDepreciation: number | null;
};

/** JCE-122: capex measured against the same year's depreciation — above 1 the year's outlay exceeded the year's wear. */
const capexDepreciationRatioOf = (v: C2Values): number | null =>
  v.depreciation !== null && v.depreciation > 0 ? v.capex / v.depreciation : null;
/** JCE-122: the same measure for the prior year of the pair, from the same filing's prior column. */
const capexDepreciationRatioPrevOf = (v: C2Values): number | null =>
  v.prevCapex !== null && v.prevDepreciation !== null && v.prevDepreciation > 0 ? v.prevCapex / v.prevDepreciation : null;
/** JCE-122: capex measured against the operating cash flow that came in the same year. */
const capexOperatingRatioOf = (v: C2Values): number | null => (v.operatingCashFlow > 0 ? v.capex / v.operatingCashFlow : null);
/** JCE-122: depreciation's own movement across the pair, from the same filing's prior column. */
const depreciationGrowthOf = (v: C2Values): number | null =>
  v.depreciation !== null && v.prevDepreciation !== null && v.prevDepreciation > 0 ? v.depreciation / v.prevDepreciation - 1 : null;

/** Working capital from the printed balance-sheet lines: 売上債権 + 棚卸資産 − 仕入債務. */
function workingCapitalOf(s: FinancialStatements): number | null {
  // Trade receivables and payables print either as one combined line or as components
  // （受取手形・売掛金・電子記録債権・契約資産 …) — the components are disjoint lines of the
  // same total, so the role's lines are summed.
  const sumRole = (role: StatementRole): number | null => {
    const lines = s.balanceSheet.filter((l) => l.role === role);
    return lines.length > 0 ? lines.reduce((a, l) => a + l.amount, 0) : null;
  };
  const receivables = sumRole("accounts-receivable");
  const payables = sumRole("accounts-payable");
  if (receivables === null || payables === null) return null;
  const inv = s.balanceSheet.filter((l) => l.role === "inventories");
  if (inv.length === 0) return null;
  // A filer may print both the components of inventories and their total （棚卸資産）: the total is
  // the line that equals the sum of the others, and counting it as another component would invent
  // working capital. Where no line reads as the total, the components are summed.
  let inventories: number;
  if (inv.length === 1) {
    inventories = inv[0].amount;
  } else {
    const sum = inv.reduce((a, l) => a + l.amount, 0);
    // The total is the line whose remainder matches it best (printed lines are rounded to the
    // nearest million, so the match is allowed one unit per printed line involved).
    let total: number | null = null;
    let best = Infinity;
    for (const l of inv) {
      const residual = Math.abs(l.amount - (sum - l.amount));
      if (residual <= inv.length * 1_000_000 && residual < best) {
        best = residual;
        total = l.amount;
      }
    }
    inventories = total ?? sum;
  }
  return receivables + inventories - payables;
}

const c2Values = remember((c: Company): C2Values | null => {
  const pair = stmtPairOf(c);
  if (!pair) return null;
  const wc0 = workingCapitalOf(pair.prev);
  const wc1 = workingCapitalOf(pair.latest);
  if (wc0 === null || wc1 === null) return null;
  const cf = pair.latest.cashFlowStatement;
  if (!cf) return null;
  const op = cf.find((l) => l.role === "operating-cash-flow")?.amount ?? null;
  const capexLine = cf.find((l) => l.role === "capital-expenditure");
  if (op === null || !capexLine) return null;
  // The acquisition line is filed as an outflow (negative); the gap is stated in outlay amounts.
  const capex = Math.abs(capexLine.amount);
  const dep = cf.find((l) => l.role === "depreciation") ?? null;
  // Only across one filing: the formula promises 同じ有報の前期欄, so two blocks read from different documents are not compared.
  const sameFiling = pair.prev.docId !== undefined && pair.prev.docId === pair.latest.docId;
  const prevCapexLine = sameFiling ? (pair.prev.cashFlowStatement?.find((l) => l.role === "capital-expenditure") ?? null) : null;
  const prevDepLine = sameFiling ? (pair.prev.cashFlowStatement?.find((l) => l.role === "depreciation") ?? null) : null;
  return {
    depreciation: dep?.amount ?? null,
    depreciationLabel: dep?.label ?? null,
    investingCashFlow: cf.find((l) => l.role === "investing-cash-flow")?.amount ?? null,
    prevCapex: prevCapexLine ? Math.abs(prevCapexLine.amount) : null,
    prevDepreciation: prevDepLine?.amount ?? null,
    operatingCashFlow: op,
    capex,
    capexLabel: capexLine.label,
    workingCapital: wc1,
    workingCapitalChange: wc1 - wc0,
    gap: capex + (wc1 - wc0) - op,
  };
});

const c2: DecompModuleDef = {
  id: "c2",
  version: 1,
  title: "資金ギャップ",
  perspectives: ["stability"],
  kind: "calculated",
  run: (company, ctx) => {
    if (!stmtPairOf(company)) return suppressed("明細（財務諸表）が2期分ありません");
    const values = c2Values(company);
    if (!values) return suppressed("キャッシュ・フロー明細または運転資本の材料が揃いません");
    const pair = stmtPairOf(company)!;
    const fiscalYear = pair.latest.fiscalYear;
    const sourceIds = stmtSources(pair);
    const row = (key: string, title: string, formula: string, value: number, kind: AnalysisRow["kind"], read: (v: C2Values) => number | null): AnalysisRow => ({
      key,
      title,
      formula,
      kind,
      unit: "yen",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = c2Values(c);
        return v ? read(v) : null;
      }),
    });
    const rows: AnalysisRow[] = [
      row("c2-operating-cash-flow", "営業キャッシュフロー", "有価証券報告書のキャッシュ・フロー計算書に印字された値", values.operatingCashFlow, "printed", (v) => v.operatingCashFlow),
      row("c2-capex", "設備投資", `投資キャッシュ・フローの「${values.capexLabel}」の支出額`, values.capex, "computed", (v) => v.capex),
      row("c2-working-capital", "運転資本（期末）", "売上債権 + 棚卸資産 − 仕入債務", values.workingCapital, "computed", (v) => v.workingCapital),
      row("c2-working-capital-change", "運転資本の増減", "最新期の運転資本 − 前期の運転資本", values.workingCapitalChange, "computed", (v) => v.workingCapitalChange),
      row("c2-gap", "資金ギャップ", "設備投資 + 運転資本の増減 − 営業キャッシュフロー", values.gap, "computed", (v) => v.gap),
      ...(values.prevCapex !== null && values.prevCapex > 0
        ? [
            {
              key: "c2-capex-growth",
              title: "設備投資の前期比",
              formula: "最新期の設備投資 ÷ 前期の設備投資 − 1（同じ有報の前期欄）",
              kind: "computed" as const,
              unit: "percent-change" as const,
              value: values.capex / values.prevCapex - 1,
              fiscalYear,
              sourceIds,
              industry: position(values.capex / values.prevCapex - 1, ctx.peers, (c) => {
                const v = c2Values(c);
                return v && v.prevCapex !== null && v.prevCapex > 0 ? v.capex / v.prevCapex - 1 : null;
              }),
            } satisfies AnalysisRow,
          ]
        : []),
      ...(values.depreciation !== null
        ? [row("c2-depreciation", values.depreciationLabel ?? "減価償却費", "有価証券報告書のキャッシュ・フロー計算書（営業活動）に印字された値", values.depreciation, "printed", (v) => v.depreciation)]
        : []),
      ...(values.investingCashFlow !== null
        ? [row("c2-investing-cash-flow", "投資キャッシュフロー", "有価証券報告書のキャッシュ・フロー計算書に印字された値", values.investingCashFlow, "printed", (v) => v.investingCashFlow)]
        : []),
      // JCE-122: the year's capex measured against what the year brought in and what it wore out. A ratio whose
      // denominator is not a positive printed figure is not stated (operating CF at or below zero, depreciation
      // absent or zero) — the row is simply not there, as with the other conditional rows of this group.
      ...(capexOperatingRatioOf(values) !== null
        ? [
            {
              key: "c2-capex-operating-ratio",
              title: "設備投資の営業キャッシュフローに対する割合",
              formula: "設備投資 ÷ 営業キャッシュフロー",
              kind: "computed" as const,
              unit: "percent" as const,
              value: capexOperatingRatioOf(values)!,
              fiscalYear,
              sourceIds,
              industry: position(capexOperatingRatioOf(values)!, ctx.peers, (c) => {
                const v = c2Values(c);
                return v ? capexOperatingRatioOf(v) : null;
              }),
            } satisfies AnalysisRow,
          ]
        : []),
      ...(capexDepreciationRatioOf(values) !== null
        ? [
            {
              key: "c2-capex-depreciation-ratio",
              title: "減価償却費に対する設備投資の割合",
              formula: "設備投資 ÷ 減価償却費",
              kind: "computed" as const,
              unit: "percent" as const,
              value: capexDepreciationRatioOf(values)!,
              fiscalYear,
              sourceIds,
              industry: position(capexDepreciationRatioOf(values)!, ctx.peers, (c) => {
                const v = c2Values(c);
                return v ? capexDepreciationRatioOf(v) : null;
              }),
            } satisfies AnalysisRow,
          ]
        : []),
      ...(capexDepreciationRatioPrevOf(values) !== null
        ? [
            {
              key: "c2-capex-depreciation-ratio-prev",
              title: "前期の減価償却費に対する設備投資の割合",
              formula: "前期の設備投資 ÷ 前期の減価償却費（同じ有報の前期欄）",
              kind: "computed" as const,
              unit: "percent" as const,
              value: capexDepreciationRatioPrevOf(values)!,
              fiscalYear: pair.prev.fiscalYear,
              sourceIds,
              industry: position(capexDepreciationRatioPrevOf(values)!, ctx.peers, (c) => {
                const v = c2Values(c);
                return v ? capexDepreciationRatioPrevOf(v) : null;
              }),
            } satisfies AnalysisRow,
          ]
        : []),
      ...(depreciationGrowthOf(values) !== null
        ? [
            {
              key: "c2-depreciation-growth",
              title: `${values.depreciationLabel ?? "減価償却費"}の前期比`,
              formula: `最新期の${values.depreciationLabel ?? "減価償却費"} ÷ 前期の${values.depreciationLabel ?? "減価償却費"} − 1（同じ有報の前期欄）`,
              kind: "computed" as const,
              unit: "percent-change" as const,
              value: depreciationGrowthOf(values)!,
              fiscalYear,
              sourceIds,
              industry: position(depreciationGrowthOf(values)!, ctx.peers, (c) => {
                const v = c2Values(c);
                return v ? depreciationGrowthOf(v) : null;
              }),
            } satisfies AnalysisRow,
          ]
        : []),
    ];
    const notes = ["資金ギャップが正の期は、設備投資と運転資本の増加が営業キャッシュフローを上回り、その分を手元資金や調達で賄ったことを示します。"];
    if (values.capexLabel !== "有形固定資産の取得による支出") {
      notes.push(`設備投資は、有報の投資キャッシュ・フローに「${values.capexLabel}」と印字された行によります。`);
    }
    return { status: "ok", group: { id: "c2", title: "資金ギャップ", rows, note: notes.join("") } };
  },
};

/* ---------- E1: トレンド乖離 (Theil–Sen extrapolation) ---------- */

/** Theil–Sen fit of log values at t = 0..n-1: the median pairwise slope, the median intercept. */
export function theilSen(logValues: number[]): { slope: number; intercept: number } {
  const slopes: number[] = [];
  for (let i = 0; i < logValues.length; i++) {
    for (let j = i + 1; j < logValues.length; j++) slopes.push((logValues[j]! - logValues[i]!) / (j - i));
  }
  const slope = median(slopes)!;
  const intercept = median(logValues.map((y, t) => y - slope * t))!;
  return { slope, intercept };
}

type E1Values = { trendGrowth: number; deviation: number; cagr: number };

const e1Values = remember((c: Company): E1Values | null => {
  const records = byPeriod(c.financials).slice(-5);
  if (records.length < 5) return null;
  const first = records[0]!;
  if (!records.every((r) => r.accountingStandard === first.accountingStandard && r.revenueBasis === first.revenueBasis)) return null;
  if (!records.every((r) => r.revenue !== null && r.revenue > 0)) return null;
  for (let i = 1; i < records.length; i++) {
    if (shortGap(records[i - 1]!, records[i]!)) return null;
    if (Math.abs(records[i]!.revenue! / records[i - 1]!.revenue! - 1) > 0.3) return null;
  }
  const { slope, intercept } = theilSen(records.slice(0, 4).map((r) => Math.log(r.revenue!)));
  const predicted = Math.exp(intercept + slope * 4);
  const actual = records[4]!.revenue!;
  return {
    trendGrowth: Math.exp(slope) - 1,
    deviation: actual / predicted - 1,
    cagr: Math.pow(actual / records[0]!.revenue!, 1 / 4) - 1,
  };
});

const e1: DecompModuleDef = {
  id: "e1",
  version: 1,
  title: "トレンドと乖離",
  perspectives: ["growth"],
  kind: "estimated",
  run: (company, ctx) => {
    const values = e1Values(company);
    if (!values) return suppressed("5期分の売上高が揃わないか、基準の変更・決算期変更・大きな変動を含む系列です");
    const records = byPeriod(company.financials).slice(-5);
    const latest = records.at(-1)!;
    const fiscalYear = latest.fiscalYear;
    const sourceIds = unionSources(records);
    const row = (key: string, title: string, formula: string, kind: AnalysisRow["kind"], value: number, read: (v: E1Values) => number): AnalysisRow => ({
      key,
      title,
      formula,
      kind,
      unit: "percent-change",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = e1Values(c);
        return v ? read(v) : null;
      }),
    });
    return {
      status: "ok",
      group: {
        id: "e1",
        title: "トレンドと乖離（推計）",
        rows: [
          row("e1-trend-growth", "トレンド成長率", "前4期の売上高の対数に Theil–Sen 法で当てはめた傾き", "estimated", values.trendGrowth, (v) => v.trendGrowth),
          row("e1-deviation", "トレンドからの乖離", "最新期の売上高 ÷ トレンドの外挿値 − 1", "estimated", values.deviation, (v) => v.deviation),
          row("e1-cagr", "4年平均成長率", "（最新期の売上高 ÷ 4期前の売上高）の4乗根 − 1", "computed", values.cagr, (v) => v.cagr),
        ],
        note: "簡易推計（4期、外挿）です。当てはめには最新期を含めていません。",
      },
    };
  },
};

/* ---------- F2: 利益率の安定性 ---------- */

type F2Values = { sd: number; range: number; label: string };

const f2Values = remember((c: Company): F2Values | null => {
  const records = byPeriod(c.financials).slice(-5);
  if (records.length < 5) return null;
  const first = records[0]!;
  if (!records.every((r) => r.accountingStandard === first.accountingStandard && r.revenueBasis === first.revenueBasis)) return null;
  if (!records.every((r) => r.revenue !== null && r.revenue > 0)) return null;
  let margins: number[] | null = null;
  let label: string | null = null;
  if (records.every((r) => marginReadable(r) && r.netIncome !== null)) {
    margins = records.map((r) => r.netIncome! / r.revenue!);
    label = "純利益率";
  } else {
    const kind = profitLineKind(first.profitLabel);
    if (kind && records.every((r) => profitLineKind(r.profitLabel) === kind && r.profit !== null)) {
      margins = records.map((r) => r.profit! / r.revenue!);
      label = `${kind}率`;
    }
  }
  if (!margins || !label) return null;
  return { sd: popStd(margins), range: Math.max(...margins) - Math.min(...margins), label };
});

const f2: DecompModuleDef = {
  id: "f2",
  version: 1,
  title: "利益率の安定性",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    const values = f2Values(company);
    if (!values) return suppressed("5期分の利益率が揃いません");
    const records = byPeriod(company.financials).slice(-5);
    const latest = records.at(-1)!;
    const fiscalYear = latest.fiscalYear;
    const sourceIds = unionSources(records);
    const row = (key: string, title: string, formula: string, value: number, read: (v: F2Values) => number): AnalysisRow => ({
      key,
      title,
      formula,
      kind: "computed",
      unit: "percent",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = f2Values(c);
        return v && v.label === values.label ? read(v) : null;
      }),
    });
    return {
      status: "ok",
      group: {
        id: "f2",
        title: "利益率の安定性",
        rows: [
          row("f2-margin-sd", `${values.label}のばらつき（標準偏差）`, `5期の${values.label}の標準偏差`, values.sd, (v) => v.sd),
          row("f2-margin-range", `${values.label}の最大と最小の差`, `5期の${values.label}の最大 − 最小`, values.range, (v) => v.range),
        ],
      },
    };
  },
};

/* ---------- F3: 成長の資産効率 ---------- */

const f3Value = remember((c: Company): number | null => {
  const checked = pairCheck(c, { scope: true });
  if ("reason" in checked) return null;
  const { prev, latest } = checked.pair;
  if (prev.revenue === null || latest.revenue === null || prev.totalAssets === null || latest.totalAssets === null) return null;
  if (prev.revenue <= 0 || prev.totalAssets <= 0) return null;
  return latest.revenue / prev.revenue - 1 - (latest.totalAssets / prev.totalAssets - 1);
});

const f3: DecompModuleDef = {
  id: "f3",
  version: 1,
  title: "成長の資産効率",
  perspectives: ["growth"],
  kind: "calculated",
  run: (company, ctx) => {
    const checked = pairCheck(company, { scope: true });
    if ("reason" in checked) return suppressed(checked.reason);
    const value = f3Value(company);
    if (value === null) return suppressed("売上高または総資産の印字値がありません");
    const { prev, latest } = checked.pair;
    return {
      status: "ok",
      group: {
        id: "f3",
        title: "成長の資産効率",
        rows: [
          {
            key: "f3-growth-gap",
            title: "売上と総資産の伸びの差",
            formula: "売上高の前期比 − 総資産の前期比",
            kind: "computed",
            unit: "percent-change",
            value,
            fiscalYear: latest.fiscalYear,
            sourceIds: unionSources([prev, latest]),
            industry: position(value, ctx.peers, f3Value),
          },
        ],
      },
    };
  },
};

/* ---------- D1: 純資産利益率 (ROE の近似) — analysis layer only (JCE-096) ---------- */

type D1Values = { pooled: number; sd: number; incremental: number | null };

const d1Values = remember((c: Company): D1Values | null => {
  const records = byPeriod(c.financials).slice(-5);
  if (records.length < 5) return null;
  const first = records[0]!;
  if (!records.every((r) => r.accountingStandard === first.accountingStandard)) return null;
  if (!records.every((r) => r.netIncome !== null && r.netAssets !== null && r.netAssets > 0)) return null;
  const pooled = records.reduce((a, r) => a + r.netIncome!, 0) / records.reduce((a, r) => a + r.netAssets!, 0);
  const sd = popStd(records.map((r) => r.netIncome! / r.netAssets!));
  const den = records[3]!.netAssets! - first.netAssets!;
  const incremental = den > 0 && den >= 0.05 * first.netAssets! ? (records[4]!.netIncome! - records[1]!.netIncome!) / den : null;
  return { pooled, sd, incremental };
});

const d1: DecompModuleDef = {
  id: "d1",
  version: 1,
  title: "純資産利益率（ROEの近似）",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    const values = d1Values(company);
    if (!values) return suppressed("5期分の純利益・純資産が揃わないか、純資産が正でない期を含みます");
    const records = byPeriod(company.financials).slice(-5);
    const latest = records.at(-1)!;
    const fiscalYear = latest.fiscalYear;
    const sourceIds = unionSources(records);
    const row = (key: string, title: string, formula: string, value: number, read: (v: D1Values) => number | null): AnalysisRow => ({
      key,
      title,
      formula,
      kind: "computed",
      unit: "percent",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = d1Values(c);
        return v ? read(v) : null;
      }),
    });
    const rows: AnalysisRow[] = [
      row("d1-pooled-roe", "純資産利益率（ROEの近似）", "5期の当期純利益の合計 ÷ 5期の純資産の合計", values.pooled, (v) => v.pooled),
      row("d1-roe-sd", "純資産利益率のばらつき（標準偏差）", "各期の当期純利益 ÷ 純資産（期末）の標準偏差（5期）", values.sd, (v) => v.sd),
      ...(values.incremental !== null
        ? [row("d1-incremental-roe", "増分純資産利益率（3年）", "（最新期の純利益 − 3期前の純利益）÷（前期の純資産 − 4期前の純資産）", values.incremental, (v) => v.incremental)]
        : []),
    ];
    return { status: "ok", group: { id: "d1", title: "純資産利益率（ROEの近似）", rows } };
  },
};

/* ---------- D2: 増分ROIC (JCE-098) — analysis layer only, like D1 ---------- */

/** The spec's tax clip: an effective rate outside 0–50% is a one-off distortion, not a rate to capitalise. */
const clipTaxRate = (taxes: number, preTax: number): number => Math.min(0.5, Math.max(0, taxes / preTax));

type D2Values = { incrementalRoic: number; nopatChange: number; icChange: number; fundingRate: number | null };

/**
 * The incremental return on the capital a company actually added (the spec's D2):
 * 増分ROIC = Δ(営業利益 × (1 − τ)) ÷ Δ投下資本, with τ each year's own effective tax rate clipped
 * to 0–50%, and 投下資本 = 純資産 + 純有利子負債 (the totals of the schedules of borrowings and bonds,
 * minus cash and deposits). The balance sheet's own rows are not used: one that was not read would
 * count as no loan (JCE-407). The family's denominator rule applies:
 * the increment is read only where capital grew by at least 5% of its opening level; a shrinking
 * capital base is a different question and the module is suppressed. Finance is out (the spec),
 * and the average funding rate is shown only where the interest line itself is printed.
 */
type D2Year = { nopat: number; grossDebt: number; ic: number };

/** One year's D2 inputs, or null where a line the module rests on is not printed that year. */
function d2Year(s: FinancialStatements, grossDebt: number | null): D2Year | null {
  const op = sLine(s, "incomeStatement", "operating-income");
  const preTax = sLine(s, "incomeStatement", "income-before-income-taxes");
  const taxes = sLine(s, "incomeStatement", "income-taxes");
  const netAssets = sLine(s, "balanceSheet", "total-net-assets");
  const cash = sLine(s, "balanceSheet", "cash-and-deposits");
  if (op === null || preTax === null || preTax <= 0 || taxes === null || netAssets === null || cash === null || grossDebt === null) return null;
  const ic = netAssets + (grossDebt - cash);
  if (ic <= 0) return null;
  return { nopat: op * (1 - clipTaxRate(taxes, preTax)), grossDebt, ic };
}

const d2Years = (c: Company, pair: StmtPair) =>
  [d2Year(pair.prev, interestBearingDebt(c, pair.latest.periodEnd, "opening")), d2Year(pair.latest, interestBearingDebt(c, pair.latest.periodEnd, "closing"))] as const;

const d2Values = remember((c: Company): D2Values | null => {
  if (primaryIndustry(c) === "finance") return null;
  const pair = stmtPairOf(c);
  if (!pair) return null;
  const [y0, y1] = d2Years(c, pair);
  if (!y0 || !y1) return null;
  const icChange = y1.ic - y0.ic;
  if (icChange <= 0 || icChange < 0.05 * y0.ic) return null;
  const nopatChange = y1.nopat - y0.nopat;
  const interest = pair.latest.incomeStatement.find((l) => l.role === "non-operating-expense-item" && l.label.startsWith("支払利息"))?.amount ?? null;
  const avgDebt = (y0.grossDebt + y1.grossDebt) / 2;
  return {
    incrementalRoic: nopatChange / icChange,
    nopatChange,
    icChange,
    fundingRate: interest !== null && avgDebt > 0 ? interest / avgDebt : null,
  };
});

const d2: DecompModuleDef = {
  id: "d2",
  version: 2,
  title: "増分ROIC",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    if (primaryIndustry(company) === "finance") return suppressed("金融業は対象外です");
    const pair = stmtPairOf(company);
    if (!pair) return suppressed("明細（財務諸表）が2期分ありません");
    if (interestBearingDebt(company, pair.latest.periodEnd, "closing") === null) return suppressed("借入金等明細表と社債明細表の合計がそろっていません");
    if (d2Years(company, pair).includes(null)) return suppressed("営業利益・税引前利益・法人税等・純資産・現金及び預金の明細が両期そろっていません");
    const values = d2Values(company);
    if (!values) return suppressed("投下資本が増えていないか、増分が期首の5%未満です");
    const fiscalYear = pair.latest.fiscalYear;
    const sourceIds = stmtSources(pair);
    const row = (key: string, title: string, formula: string, unit: AnalysisRow["unit"], value: number, read: (v: D2Values) => number | null): AnalysisRow => ({
      key,
      title,
      formula,
      kind: "computed",
      unit,
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = d2Values(c);
        return v ? read(v) : null;
      }),
    });
    const rows: AnalysisRow[] = [
      row("d2-incremental-roic", "増分ROIC", "税引後営業利益の増減 ÷ 投下資本の増減", "percent", values.incrementalRoic, (v) => v.incrementalRoic),
      ...(values.fundingRate !== null
        ? [row("d2-funding-rate", "平均調達金利", "支払利息 ÷ 有利子負債の平均（前期末と最新期末）", "percent" as const, values.fundingRate, (v) => v.fundingRate)]
        : []),
      row("d2-nopat-change", "税引後営業利益の増減", "（営業利益 ×（1 − 実効税率））の増減。実効税率は0%から50%の範囲に収めて計算", "yen", values.nopatChange, (v) => v.nopatChange),
      row("d2-ic-change", "投下資本の増減", "（純資産 + 純有利子負債）の増減", "yen", values.icChange, (v) => v.icChange),
    ];
    const notes = ["投下資本は、純資産と純有利子負債（借入金等明細表と社債明細表の合計から現金及び預金を差し引いたもの。リース債務を含みます）の合計です。"];
    if (values.fundingRate !== null) {
      notes.push(
        values.incrementalRoic > values.fundingRate
          ? "増分ROICは平均調達金利を上回っています。"
          : values.incrementalRoic < values.fundingRate
            ? "増分ROICは平均調達金利を下回っています。"
            : "増分ROICは平均調達金利と同水準です。",
      );
    }
    return { status: "ok", group: { id: "d2", title: "増分ROIC（追加した資本の収益率）", rows, note: notes.join("") } };
  },
};

/* ---------- F1: DuPont 3要因 + ΔROE の Shapley 分解 — analysis layer only (JCE-096) ---------- */

/**
 * The Shapley split of a change in a product of three factors: each factor's contribution is its average
 * marginal effect over the six orders in which the factors can be switched from the old to the new value.
 * The three contributions add up to the change itself, exactly.
 */
export function shapleyProduct3(oldF: [number, number, number], newF: [number, number, number]): [number, number, number] {
  const perms: [number, number, number][] = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  const product = (v: number[]): number => v[0]! * v[1]! * v[2]!;
  const contrib: [number, number, number] = [0, 0, 0];
  for (const perm of perms) {
    const cur = [...oldF];
    for (const idx of perm) {
      const before = product(cur);
      cur[idx] = newF[idx]!;
      contrib[idx] += product(cur) - before;
    }
  }
  return [contrib[0] / 6, contrib[1] / 6, contrib[2] / 6];
}

type F1Values = { roePrev: number; roeLatest: number; effects: [number, number, number] };

const f1Values = remember((c: Company): F1Values | null => {
  const records = byPeriod(c.financials).slice(-3);
  if (records.length < 3) return null;
  const [base, prev, latest] = records as [FinancialRecord, FinancialRecord, FinancialRecord];
  if (!records.every((r) => r.accountingStandard === base.accountingStandard && r.revenueBasis === base.revenueBasis)) return null;
  const year = (r: FinancialRecord, before: FinancialRecord): { m: number; t: number; l: number; roe: number } | null => {
    if (r.revenue === null || r.revenue <= 0 || r.netIncome === null || !marginReadable(r)) return null;
    if (r.totalAssets === null || before.totalAssets === null || r.netAssets === null || before.netAssets === null) return null;
    const avgA = (r.totalAssets + before.totalAssets) / 2;
    const avgE = (r.netAssets + before.netAssets) / 2;
    if (avgA <= 0 || avgE <= 0) return null;
    return { m: r.netIncome / r.revenue, t: r.revenue / avgA, l: avgA / avgE, roe: r.netIncome / avgE };
  };
  const y0 = year(prev, base);
  const y1 = year(latest, prev);
  if (!y0 || !y1) return null;
  return { roePrev: y0.roe, roeLatest: y1.roe, effects: shapleyProduct3([y0.m, y0.t, y0.l], [y1.m, y1.t, y1.l]) };
});

const f1: DecompModuleDef = {
  id: "f1",
  version: 1,
  title: "純資産利益率の分解（DuPont）",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    const values = f1Values(company);
    if (!values) return suppressed("3期分の印字値が揃わないか、平均純資産・平均総資産が正ではありません");
    const records = byPeriod(company.financials).slice(-3);
    const latest = records.at(-1)!;
    const fiscalYear = latest.fiscalYear;
    const sourceIds = unionSources(records);
    const effect = (key: string, title: string, value: number, read: (v: F1Values) => number): AnalysisRow => ({
      key,
      title,
      formula: "前期との差のうち、この要因の変化による分（Shapley 分解）",
      kind: "computed",
      unit: "points",
      value,
      fiscalYear,
      sourceIds,
      industry: position(value, ctx.peers, (c) => {
        const v = f1Values(c);
        return v ? read(v) : null;
      }),
    });
    const rows: AnalysisRow[] = [
      {
        key: "f1-roe",
        title: "純資産利益率（ROEの近似）",
        formula: "当期純利益 ÷ 平均純資産（前期末と最新期末の平均）",
        kind: "computed",
        unit: "percent",
        value: values.roeLatest,
        fiscalYear,
        sourceIds,
        industry: position(values.roeLatest, ctx.peers, (c) => f1Values(c)?.roeLatest ?? null),
      },
      {
        key: "f1-roe-change",
        title: "純資産利益率の増減",
        formula: "最新期の純資産利益率 − 前期の純資産利益率",
        kind: "computed",
        unit: "points",
        value: values.roeLatest - values.roePrev,
        fiscalYear,
        sourceIds,
        industry: position(values.roeLatest - values.roePrev, ctx.peers, (c) => {
          const v = f1Values(c);
          return v ? v.roeLatest - v.roePrev : null;
        }),
      },
      effect("f1-margin-effect", "利益率の効果", values.effects[0], (v) => v.effects[0]),
      effect("f1-turnover-effect", "総資産回転率の効果", values.effects[1], (v) => v.effects[1]),
      effect("f1-leverage-effect", "財務レバレッジの効果", values.effects[2], (v) => v.effects[2]),
    ];
    return { status: "ok", group: { id: "f1", title: "純資産利益率の分解（DuPont 3要因）", rows } };
  },
};

/* ---------- cash-flow pattern and what moved apart (JCE-396) ---------- */

const CASH_LINES = [
  ["operatingCashFlow", "営業活動によるキャッシュ・フロー"],
  ["investingCashFlow", "投資活動によるキャッシュ・フロー"],
  ["financingCashFlow", "財務活動によるキャッシュ・フロー"],
] as const;

/** What a sign says happened, never what it is worth: a company investing beyond its cash can be growing or short. */
const CASH_SIGNS: [plus: string, minus: string][] = [
  ["営業活動ではお金が入り", "営業活動ではお金が出ていき"],
  ["投資活動でもお金が入り（資産の売却や投資の回収が、買った分を上回った）", "投資活動ではお金が出ていき（設備や会社、証券などを買った分が、売った分を上回った）"],
  ["財務活動ではお金が入った（借入や株式の発行などが、返済や配当などを上回った）", "財務活動ではお金が出ていった（返済・配当・自己株式の取得などが、新しい調達を上回った）"],
];

const c3: DecompModuleDef = {
  id: "c3",
  version: 1,
  title: "お金の流れの型",
  perspectives: ["stability"],
  kind: "calculated",
  run: (company, ctx) => {
    if (ctx.finance) return suppressed("金融業では、預金や貸出が営業活動に含まれ、型の意味が違います");
    const latest = latestOf(company);
    const amounts = CASH_LINES.flatMap(([key]) => latest?.[key] || []);
    if (!latest || amounts.length !== CASH_LINES.length) return suppressed("3つのキャッシュ・フローがそろっていません");
    return {
      status: "ok",
      group: {
        id: "c3",
        title: "お金の流れの型",
        rows: CASH_LINES.map(([key, title], i): AnalysisRow => ({ key: `c3-${key}`, title, formula: "有価証券報告書の経営指標等の表に印字された値", kind: "printed", unit: "yen", value: amounts[i]!, fiscalYear: latest.fiscalYear, sourceIds: latest.sourceIds, industry: null })),
        note: `この期は、${amounts.map((v, i) => CASH_SIGNS[i]![v > 0 ? 0 : 1]).join("、")}形です。同じ型でも理由は会社ごとに違い、型だけで良し悪しは決まりません。`,
      },
    };
  },
};

/** Lines that usually move with sales, beside how far sales moved: a gap is a question for the notes, not a finding. */
const c4: DecompModuleDef = {
  id: "c4",
  version: 1,
  title: "売上の動きとの差",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    if (ctx.finance) return suppressed("金融業では、売上債権や棚卸資産を売上と比べられません");
    const latest = latestOf(company);
    const s = company.financialStatements?.find((x) => x.periodEnd === latest?.periodEnd);
    const change = statementChanges(company);
    if (!latest || !s || change.revenue === null) return suppressed("比べられる前期がありません");
    const sales = change.revenue;
    const gap = (key: string, name: string, value: number | null): AnalysisRow[] =>
      value === null || value > 2 ? [] : [{ key: `c4-${key}`, title: `${name}の伸びと売上高の伸びの差`, formula: `${name}の前期比 − 売上高の前期比`, kind: "computed", unit: "points", value: value - sales, fiscalYear: latest.fiscalYear, sourceIds: s.sourceIds, industry: null }];
    const rows = [...gap("receivables", "売上債権", change.receivables), ...gap("inventories", "棚卸資産", change.inventories), ...gap("employees", "従業員数", change.employees)];
    return rows.length === 0
      ? suppressed("売上と比べられる行がありません")
      : {
          status: "ok",
          group: {
            id: "c4",
            title: "売上の動きとの差",
            rows,
            note: "前期の3倍を超えた行は、もとの額が小さく率が意味を持たないため出していません。差が大きいことは、問題があるという意味ではありません。新しい取引先、買収、期末の日付、仕入れの時期などでも動きます。理由は、有価証券報告書の経営者による分析や注記で確かめられます。",
          },
        };
  },
};

/* ---------- registry and entry point ---------- */

/**
 * Sales as 100 yen (JCE-400): where each 100 yen went, in whole yen that add up to 100. Only where the printed rows close —
 * 売上高 − 売上原価 − 販管費 = 営業利益 — so a filing with 営業総利益, その他の収益 or an unread row says nothing.
 */
const c5Values = remember((c: Company): { cost: number; sga: number; operating: number; net: number } | null => {
  const latest = latestOf(c);
  const s = c.financialStatements?.find((x) => x.periodEnd === latest?.periodEnd);
  if (!latest || !s || latest.netIncome === null) return null;
  const only = (role: string) => {
    const rows = s.incomeStatement.filter((l) => l.role === role);
    return rows.length === 1 ? rows[0]!.amount : null;
  };
  const [revenue, cost, sga, operating] = [only("revenue"), only("cost-of-sales"), only("selling-general-and-administrative-expenses"), only("operating-income")];
  if (revenue === null || cost === null || sga === null || operating === null || revenue <= 0) return null;
  // Rows printed in millions, each cut off below: three of them can miss by three units.
  if (Math.abs(revenue - cost - sga - operating) > Math.min(3_000_000, revenue * 0.002)) return null;
  const per = (v: number) => (v / revenue) * 100;
  // The largest item takes the rounding, so the three whole numbers always make 100.
  const parts = [per(cost), per(sga), per(operating)].map(Math.round) as [number, number, number];
  const big = per(cost) >= per(sga) ? 0 : 1;
  parts[big] += 100 - (parts[0] + parts[1] + parts[2]);
  return { cost: parts[0], sga: parts[1], operating: parts[2], net: Math.round(per(latest.netIncome)) };
});

const c5: DecompModuleDef = {
  id: "c5",
  version: 1,
  title: "売上高を100円とすると",
  perspectives: ["profitability"],
  kind: "calculated",
  run: (company, ctx) => {
    if (ctx.finance) return suppressed("金融業には、売上原価にあたる行がありません");
    const latest = latestOf(company);
    const values = c5Values(company);
    if (!latest || !values) return suppressed("売上高から営業利益までの行がそろっていません");
    // Before sales begin, as at a drug developer, 100 yen of revenue stands against thousands of yen of cost.
    if (values.sga > 300 || values.cost > 300) return suppressed("費用が売上高の3倍を超え、100円に置き換えると読み違えやすくなります");
    const s = company.financialStatements!.find((x) => x.periodEnd === latest.periodEnd)!;
    const sourceIds = [...new Set([...s.sourceIds, ...latest.sourceIds])];
    const row = (key: keyof typeof values, title: string, formula: string): AnalysisRow => ({ key: `c5-${key}`, title, formula, kind: "computed", unit: "yen", value: values[key], fiscalYear: latest.fiscalYear, sourceIds, industry: position(values[key], ctx.peers, (c) => c5Values(c)?.[key] ?? null) });
    return {
      status: "ok",
      group: {
        id: "c5",
        title: "売上高を100円とすると",
        rows: [
          row("cost", "売ったものにかかった費用（売上原価）", "売上原価 ÷ 売上高 × 100"),
          row("sga", "販売と管理にかかった費用（販管費）", "販売費及び一般管理費 ÷ 売上高 × 100"),
          row("operating", "本業で残った利益（営業利益）", "営業利益 ÷ 売上高 × 100"),
          row("net", "利息・特別な損益・税金などのあとに残った利益（純利益）", "純利益 ÷ 売上高 × 100"),
        ],
        note: "上の3つを足すと100円です。円未満を丸めています。利益は、手元に残った現金とは違います。原価と販管費のどちらに入れるかは会社によって違うため、内訳だけで費用のかけ方の上手下手は決まりません。",
      },
    };
  },
};

export const DECOMP_MODULES: DecompModuleDef[] = [c5, a1, aFull, a2, a3, a4, a5, a6, b1, b2, c1, c2, c3, c4, e1, f2, f3, d1, d2, f1];

function runDef(def: DecompModuleDef, company: Company, companies: Company[]): DecompResult {
  const peers = comparablePeers(company, companies);
  return def.run(company, { peers, finance: primaryIndustry(company) === "finance" });
}

/** One module's result for a company — the handle tests and administration use to read suppressed reasons. */
export function runDecompModule(id: string, company: Company, companies: Company[]): DecompResult {
  const def = DECOMP_MODULES.find((d) => d.id === id);
  if (!def) throw new Error(`unknown decomposition module: ${id}`);
  return runDef(def, company, companies);
}

/** Every module that can be computed for this company, placed under its perspective(s). */
export function decompositionGroups(company: Company, companies: Company[]): { perspective: AnalysisPerspectiveId; group: AnalysisGroup }[] {
  const peers = comparablePeers(company, companies);
  const ctx: Ctx = { peers, finance: primaryIndustry(company) === "finance" };
  const out: { perspective: AnalysisPerspectiveId; group: AnalysisGroup }[] = [];
  for (const def of DECOMP_MODULES) {
    const result = def.run(company, ctx);
    if (result.status !== "ok") continue;
    for (const perspective of def.perspectives) out.push({ perspective, group: result.group });
  }
  return out;
}
