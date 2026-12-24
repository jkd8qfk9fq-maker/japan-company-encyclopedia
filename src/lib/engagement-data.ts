import { filingTablesOf } from "@/lib/filing-tables-data";
import { runDecompModule } from "@/lib/analysis-decomposition";
import { buildIndustryFigures } from "@/lib/industry-figures";
import { companyMetrics } from "@/lib/company-metrics";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { meaningSummary, sentenceText } from "@/lib/meaning-layer";
import { quarterlyView } from "@/lib/quarterly";
import { firstSentence, toPlainText } from "@/lib/rich-text";
import { formatYen } from "@/lib/utils/format";
import type { Company, IndustryId, RelationshipKind } from "@/types/company";
import type { Revision } from "@/types/revision";

/**
 * The data behind the engagement features (JCE-052), built at build time as static files so the pages stay static
 * and nothing about a reader is sent anywhere: the connection graph (/connections.json), the filing events
 * (/updates.json) and the quiz pool (/quiz.json). Every fact is the entries' own; the quiz is generated from printed
 * figures and the entries' own descriptions, never written.
 */

const primary = (c: Company): IndustryId | null => (c.industries.find((i) => i.primary) ?? c.industries[0])?.industryId ?? null;
const latest = (c: Company) => [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
const plain = (text: string | null, limit = 90) => {
  if (!text) return "";
  const s = toPlainText(firstSentence(text));
  return s.length > limit ? `${s.slice(0, limit - 1)}…` : s;
};

// ---------------------------------------------------------------------------------------------------------------
// Connections

export type ConnectionsData = {
  nodes: { id: string; name: string; industry: IndustryId | null; industryName: string | null; description: string }[];
  /** [from, to, kind]: the relation as stored on `from`. The explorer reads it from both ends. */
  edges: [string, string, RelationshipKind][];
  /** Seller industry → buyer industry, as the industry map counts them. */
  industryFlows: { from: IndustryId; to: IndustryId; fromName: string; toName: string; ties: number }[];
};

export function buildConnections(companies: Company[]): ConnectionsData {
  const released = new Set(companies.map((c) => c.id));
  const edges: ConnectionsData["edges"] = [];
  const seen = new Set<string>();
  for (const c of companies) {
    for (const r of c.relatedCompanies) {
      if (!released.has(r.companyId) || r.companyId === c.id) continue;
      const key = `${c.id}>${r.companyId}>${r.relationship}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([c.id, r.companyId, r.relationship]);
    }
  }
  // A main customer the 有報 names with an amount (JCE-369) is a stated relation as well, whether or not the entry's
  // relation text has it (JCE-373).
  const traded = new Set(edges.filter(([, , k]) => k === "supplier" || k === "customer").flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]));
  for (const c of companies) {
    for (const { company: seller } of filingTablesOf(c.id).sellers) {
      if (!released.has(seller.id) || traded.has(`${seller.id}>${c.id}`)) continue;
      edges.push([seller.id, c.id, "customer"]);
    }
  }
  const linked = new Set(edges.flatMap(([a, b]) => [a, b]));
  return {
    nodes: companies
      .filter((c) => linked.has(c.id))
      .map((c) => {
        const ind = primary(c);
        return { id: c.id, name: c.name, industry: ind, industryName: ind ? INDUSTRY_LABELS[ind].name : null, description: plain(c.description) };
      }),
    edges,
    industryFlows: buildIndustryFigures(companies).flows.map((f) => ({ ...f, fromName: INDUSTRY_LABELS[f.from].name, toName: INDUSTRY_LABELS[f.to].name })),
  };
}

export type ConnectionAmounts = {
  /** [seller, buyer, yen, the seller's year-end]: revenue from a main customer, as the seller's 有報 states it. */
  sales: [string, string, number, string][];
  /** [holder, issuer, yen, the holder's year-end]: 特定投資株式 as the holder's 有報 states it. */
  holdings: [string, string, number, string][];
};

/** What the filings state for the ties of the graph. A tie without an amount is simply not here: unknown, never zero. */
export function buildConnectionAmounts(companies: Company[], edges: ConnectionsData["edges"]): ConnectionAmounts {
  const tied = new Set(edges.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]));
  const released = new Set(companies.map((c) => c.id));
  const out: ConnectionAmounts = { sales: [], holdings: [] };
  for (const c of companies) {
    const { sellers, holders } = filingTablesOf(c.id);
    for (const s of sellers) if (released.has(s.company.id)) out.sales.push([s.company.id, c.id, s.amount, s.periodEnd]);
    for (const h of holders) if (tied.has(`${h.company.id}>${c.id}`) && h.holding.amount) out.holdings.push([h.company.id, c.id, h.holding.amount, h.periodEnd]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Filing events

export type UpdateKind = "yuho" | "hanki" | "tanshin" | "correction";
export type UpdatesData = {
  /** The newest date any event may carry: events are kept for the last `days` days before it. */
  asOf: string;
  days: number;
  names: Record<string, string>;
  /**
   * [companyId, kind, date (YYYY-MM-DD), title, summary?]. The summary (JCE-071) is what the filing itself says —
   * the period and its printed revenue and net income — and is absent on a correction and on a filing whose
   * figures the entry does not hold. Optional, so a file written before it existed still reads.
   */
  events: [string, UpdateKind, string, string, string?][];
};

const UPDATE_DAYS = 120;
const shiftDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * What a filing says, in one line (JCE-071): the period it reports and the entry's own printed figures for that
 * period — revenue and net income, the two figures prose may cite (invariant 4), under the labels the record
 * carries. No change rate is computed; a figure the record does not hold is left out, and a period with neither
 * figure gets no summary.
 */
/**
 * The top line's name as a reader says it: the filing's own word, without the annotations a five-year table carries
 * (「売上収益（IFRS）」→ 売上収益, 「売上高(営業収益)」→ 売上高). The company page keeps the full label.
 */
export const shortRevenueLabel = (label: string) => label.replace(/[（(].*$/, "").replace(/[：:].*$/, "").trim() || label;

/**
 * Net income is written 純利益 in an alert, as the quarterly section writes it: the filings' labels for the same line
 * run to 「親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）」, which no notification can show.
 * A loss keeps its minus sign, so 純利益 −5億円 is read as a loss.
 */
const NET_INCOME = "純利益";

const summaryOf = (period: string, revenueLabel: string, revenue: number | null, netIncomeLabel: string, netIncome: number | null): string | undefined => {
  const parts: string[] = [];
  if (revenue !== null) parts.push(`${revenueLabel} ${formatYen(revenue)}`);
  if (netIncome !== null) parts.push(`${netIncomeLabel} ${formatYen(netIncome)}`);
  return parts.length > 0 ? `${period}：${parts.join("、")}` : undefined;
};

/** What each company filed recently, from its own sources and the corrections recorded for it. */
export function buildUpdates(companies: Company[], revisions: Revision[], today: string): UpdatesData {
  const from = shiftDays(today, -UPDATE_DAYS);
  const events: UpdatesData["events"] = [];
  const names: Record<string, string> = {};
  const push = (c: Company, kind: UpdateKind, date: string | undefined, title: string, summary?: string) => {
    if (!date || date < from || date > today) return;
    names[c.id] = c.name;
    events.push(summary ? [c.id, kind, date, title, summary] : [c.id, kind, date, title]);
  };
  const byId = new Map(companies.map((c) => [c.id, c]));
  for (const c of companies) {
    const sourceDate = (ids: string[]) => ids.map((id) => c.sources.find((s) => s.id === id)?.publishedAt).find(Boolean);
    // One event per filing, named after the newest period it reports: a 半期報告書 also prints the same half a year
    // earlier, and that older half is not news.
    const perFiling = <T extends { sourceIds: string[]; periodEnd: string }>(records: T[]) =>
      [...new Map([...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).map((r) => [r.sourceIds[0], r])).values()];
    for (const f of perFiling(c.financials))
      push(c, "yuho", sourceDate(f.sourceIds), `${f.fiscalYear}の有価証券報告書`, summaryOf(f.fiscalYear, shortRevenueLabel(f.revenueLabel), f.revenue, NET_INCOME, f.netIncome));
    for (const h of perFiling(c.interimFinancials ?? []))
      push(c, "hanki", sourceDate(h.sourceIds), `${h.fiscalYear}の半期報告書`, summaryOf(`${h.fiscalYear} 中間期`, shortRevenueLabel(h.revenueLabel), h.revenue, NET_INCOME, h.netIncome));
    // A 決算短信 record carries no labels of its own; the quarterly section calls the same two lines 売上 and 純利益.
    for (const q of c.quarterlyEarnings ?? [])
      push(c, "tanshin", q.disclosedAt, `${q.fiscalYear} 第${q.quarter}四半期の決算短信`, summaryOf(`${q.fiscalYear} 第${q.quarter}四半期（累計）`, "売上", q.revenue, NET_INCOME, q.netIncome));
  }
  for (const r of revisions) {
    if (r.targetType !== "company" || !/-correct(ed|ion)(-\d+)?$/.test(r.id)) continue;
    const c = byId.get(r.targetId);
    if (c) push(c, "correction", r.changedAt.slice(0, 10), "掲載内容の訂正");
  }
  // One event per company, kind and title: a filing cited by several years is one filing.
  const unique = [...new Map(events.map((e) => [`${e[0]}|${e[1]}|${e[3]}`, e])).values()];
  unique.sort((a, b) => b[2].localeCompare(a[2]) || a[0].localeCompare(b[0]));
  return { asOf: today, days: UPDATE_DAYS, names, events: unique };
}

// ---------------------------------------------------------------------------------------------------------------
// Quiz

export type QuizQuestion = {
  id: string;
  kind: "revenue" | "overseas" | "describe" | "segment" | "quarterly" | "decompose";
  prompt: string;
  /**
   * The prompt in English, from the same template with the industry's and companies' English names (JCE-148).
   * The prompt is the one part of a generated question a template can carry across: the explanation and the
   * "describe" clue interpolate the filings' own labels, periods and segment names, whose English is a parallel
   * generation, not a lookup — they stay Japanese. Absent where the template would have to name a company whose
   * filing gives no English name.
   */
  promptEn?: string;
  /** For "describe": the company's own description with its name hidden. */
  clue?: string;
  options: { id: string; label: string; labelEn?: string }[];
  answer: string;
  /** What the answer rests on, in the entries' words and printed figures. */
  explain: string;
  industry: string | null;
  /** The filing records the answer rests on — both companies' for a comparison question. */
  sourceIds: string[];
  /** The answer company's source title, shown as the citation; the explanation names the other side. */
  sourceTitle: string;
  /** The period the figures belong to — both companies' years when they differ. Always shown. */
  period: string;
  /** Where the answer screen links to; absent, each option is a company and links to its page. */
  links?: { href: string; label: string; labelEn?: string }[];
};

/** An option's English label: the English name the company's filing gives, when it gives one (JCE-148). */
const labelEnOf = (c: Company) => (c.nameEn ? { labelEn: c.nameEn } : {});

const yen = (v: number) => {
  const oku = Math.round(v / 1e8);
  if (oku >= 10000) return `${Math.floor(oku / 10000).toLocaleString("ja-JP")}兆${oku % 10000 ? `${(oku % 10000).toLocaleString("ja-JP")}億` : ""}円`;
  return `${oku.toLocaleString("ja-JP")}億円`;
};
/** A stable pseudo-random order, so the pool and each day's question do not change between builds of the same data. */
const hash = (s: string) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};

/** The title of the first of `ids` the entry holds — undefined when the citation cannot be resolved. */
const sourceTitleOf = (c: Company, ids: string[]): string | undefined => c.sources.find((s) => ids.includes(s.id))?.title;

/** Two periods as one display string: one year when they agree, both when they differ. */
const periodsOf = (...years: string[]) => [...new Set(years)].join("／");

export function buildQuizPool(companies: Company[]): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const groups = new Map<IndustryId, Company[]>();
  for (const c of companies) {
    const ind = primary(c);
    if (ind) groups.set(ind, [...(groups.get(ind) ?? []), c]);
  }
  for (const [ind, members] of groups) {
    const industryName = INDUSTRY_LABELS[ind].name;
    // 売上高が大きいのは？ — two companies of one industry whose latest revenues differ by at least 30%, so the answer
    // is the printed figure and not a coin toss between near-equals.
    const withRevenue = members
      .map((c) => ({ c, r: latest(c) }))
      .filter((x) => x.r && x.r.revenue !== null && x.r.revenue > 0)
      .sort((a, b) => hash(a.c.id) - hash(b.c.id));
    for (let i = 0; i + 1 < withRevenue.length && i < 16; i += 2) {
      const [a, b] = [withRevenue[i], withRevenue[i + 1]];
      const big = a.r!.revenue! >= b.r!.revenue! ? a : b;
      const small = big === a ? b : a;
      if (big.r!.revenue! < small.r!.revenue! * 1.3) continue;
      const title = sourceTitleOf(big.c, big.r!.sourceIds);
      if (!title) continue; // a comparison whose answer cannot be cited gets no question
      questions.push({
        id: `revenue-${a.c.id}-${b.c.id}`,
        kind: "revenue",
        prompt: `${industryName}の2社。最新期の売上高が大きいのはどっち？`,
        promptEn: `Two ${INDUSTRY_LABELS[ind].nameEn} companies. Which had higher revenue in its latest fiscal year?`,
        options: [a, b].map((x) => ({ id: x.c.id, label: x.c.name, ...labelEnOf(x.c) })),
        answer: big.c.id,
        explain: `${big.c.name}：${big.r!.revenueLabel} ${yen(big.r!.revenue!)}（${big.r!.fiscalYear}）／${small.c.name}：${small.r!.revenueLabel} ${yen(small.r!.revenue!)}（${small.r!.fiscalYear}）。どちらも有価証券報告書の数値です。`,
        industry: ind,
        sourceIds: [...new Set([...a.r!.sourceIds, ...b.r!.sourceIds])],
        sourceTitle: title,
        period: periodsOf(a.r!.fiscalYear, b.r!.fiscalYear),
      });
    }
    // 海外売上高比率が高いのは？ — computed from each filing's regional revenue (計算値, JCE-038), 15 points apart.
    const withOverseas = members
      .map((c) => ({ c, o: companyMetrics(c)?.overseasSalesRatio ?? null }))
      .filter((x): x is { c: Company; o: NonNullable<typeof x.o> } => x.o !== null)
      .sort((a, b) => hash(`o${a.c.id}`) - hash(`o${b.c.id}`));
    for (let i = 0; i + 1 < withOverseas.length && i < 8; i += 2) {
      const [a, b] = [withOverseas[i], withOverseas[i + 1]];
      if (Math.abs(a.o.percent - b.o.percent) < 15) continue;
      const hi = a.o.percent > b.o.percent ? a : b;
      const lo = hi === a ? b : a;
      const title = sourceTitleOf(hi.c, hi.o.sourceIds);
      if (!title) continue;
      questions.push({
        id: `overseas-${a.c.id}-${b.c.id}`,
        kind: "overseas",
        prompt: `売上のうち海外の割合が高いのはどっち？`,
        promptEn: `Which company earns a larger share of its revenue overseas?`,
        options: [a, b].map((x) => ({ id: x.c.id, label: x.c.name, ...labelEnOf(x.c) })),
        answer: hi.c.id,
        explain: `${hi.c.name}：${hi.o.percent}%（${hi.o.fiscalYear}）／${lo.c.name}：${lo.o.percent}%（${lo.o.fiscalYear}）。計算値：${hi.o.formula}。`,
        industry: ind,
        sourceIds: [...new Set([...a.o.sourceIds, ...b.o.sourceIds])],
        sourceTitle: title,
        period: periodsOf(a.o.fiscalYear, b.o.fiscalYear),
      });
    }
    // 事業別の売上 — the largest business's share of the segment note's total (計算値, JCE-038), 15 points apart so
    // the answer is the printed breakdown and not a coin toss between near-equals (JCE-072).
    const withSegment = members
      .map((c) => {
        const seg = c.segmentRevenue;
        if (!seg || seg.items.length < 2) return null;
        const total = seg.items.reduce((sum, i) => sum + i.amount, 0);
        const top = [...seg.items].sort((a, b) => b.amount - a.amount)[0]!;
        const business = c.businesses.find((b) => b.id === top.businessId);
        if (total <= 0 || top.amount <= 0 || !business) return null;
        return { c, share: Math.round((top.amount / total) * 1000) / 10, topName: business.shortName ?? business.name, topAmount: top.amount, fiscalYear: seg.fiscalYear, label: seg.label, sourceIds: seg.sourceIds };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => hash(`s${a.c.id}`) - hash(`s${b.c.id}`));
    for (let i = 0; i + 1 < withSegment.length && i < 8; i += 2) {
      const [a, b] = [withSegment[i], withSegment[i + 1]];
      if (Math.abs(a.share - b.share) < 15) continue;
      const hi = a.share > b.share ? a : b;
      const lo = hi === a ? b : a;
      const title = sourceTitleOf(hi.c, hi.sourceIds);
      if (!title) continue;
      questions.push({
        id: `segment-${a.c.id}-${b.c.id}`,
        kind: "segment",
        prompt: `${industryName}の2社。売上のうち、いちばん大きな事業が占める割合が高いのはどっち？`,
        promptEn: `Two ${INDUSTRY_LABELS[ind].nameEn} companies. In which one does the largest business account for a larger share of revenue?`,
        options: [a, b].map((x) => ({ id: x.c.id, label: x.c.name, ...labelEnOf(x.c) })),
        answer: hi.c.id,
        explain: `${hi.c.name}：最大の事業は「${hi.topName}」で ${hi.share}%（${hi.fiscalYear}）／${lo.c.name}：「${lo.topName}」で ${lo.share}%。計算値：事業別の${hi.label}のうち最大の事業の金額 ÷ 事業別の合計。`,
        industry: ind,
        sourceIds: [...new Set([...a.sourceIds, ...b.sourceIds])],
        sourceTitle: title,
        period: periodsOf(a.fiscalYear, b.fiscalYear),
      });
    }
    // 四半期の動き — the newest cumulative quarter's revenue growth against the same period a year earlier, as the
    // company page's 四半期の動き computes it (JCE-049), 10 points apart (JCE-072).
    const withQuarterly = members
      .map((c) => {
        const view = quarterlyView(c);
        const point = view?.points.filter((p) => p.key !== "fy" && p.revenueChange !== null).at(-1);
        if (!view || !point || point.revenue === null || point.priorRevenue === null || point.revenueChange === null) return null;
        return { c, view, point, change: Math.round(point.revenueChange * 1000) / 10 };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => hash(`q${a.c.id}`) - hash(`q${b.c.id}`));
    for (let i = 0; i + 1 < withQuarterly.length && i < 8; i += 2) {
      const [a, b] = [withQuarterly[i], withQuarterly[i + 1]];
      if (Math.abs(a.change - b.change) < 10) continue;
      const hi = a.change > b.change ? a : b;
      const lo = hi === a ? b : a;
      const pct = (v: number) => `${v > 0 ? "+" : ""}${v}%`;
      const side = (x: typeof hi) => `${x.c.name}：${x.view.fiscalYear} ${x.point.label}（累計）の売上 ${yen(x.point.revenue!)}（前年の同じ時期 ${yen(x.point.priorRevenue!)}、${pct(x.change)}）`;
      const title = sourceTitleOf(hi.c, hi.point.sourceIds);
      if (!title) continue;
      questions.push({
        id: `quarterly-${a.c.id}-${b.c.id}`,
        kind: "quarterly",
        prompt: `${industryName}の2社。今期の四半期（累計）で、前年の同じ時期より売上の伸びが大きいのはどっち？`,
        promptEn: `Two ${INDUSTRY_LABELS[ind].nameEn} companies. Which grew its revenue more in the current fiscal year's cumulative quarter than in the same period a year earlier?`,
        options: [a, b].map((x) => ({ id: x.c.id, label: x.c.name, ...labelEnOf(x.c) })),
        answer: hi.c.id,
        explain: `${side(hi)}／${side(lo)}。計算値：今期の売上 ÷ 前年の同じ時期の売上 − 1。四半期の売上は決算短信と半期報告書の数値です。`,
        industry: ind,
        sourceIds: [...new Set([...a.point.sourceIds, ...b.point.sourceIds])],
        sourceTitle: title,
        period: periodsOf(`${a.view.fiscalYear} ${a.point.label}`, `${b.view.fiscalYear} ${b.point.label}`),
      });
    }
    // この説明はどの会社？ — the company's own first sentence with its names hidden, against three of its industry peers.
    const described = members.filter((c) => c.description).sort((a, b) => hash(`d${a.id}`) - hash(`d${b.id}`));
    for (const c of described.slice(0, 6)) {
      const others = members.filter((o) => o.id !== c.id).sort((a, b) => hash(`${c.id}${a.id}`) - hash(`${c.id}${b.id}`)).slice(0, 3);
      if (others.length < 3) continue;
      const hidden = [c.name, c.officialName, c.shortNameEn, c.nameEn]
        .filter((n): n is string => Boolean(n) && n!.length > 1)
        .reduce((text, n) => text.split(n).join("この会社"), plain(c.description, 140));
      // A clue that still names the company, or is too short to be a description, is not a fair question.
      if (hidden.includes(c.name) || hidden.length < 20) continue;
      // The clue is the entry's own one-sentence description — a summary of the business structure — so it is
      // attributed to the filing the structure cites, and to the year that filing reports. A description whose
      // basis cannot be named gets no question (JCE-085).
      const businessSourceIds = [...new Set(c.businesses.flatMap((b) => b.sourceIds))];
      const rec = [...c.financials]
        .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
        .reverse()
        .find((r) => r.sourceIds.some((id) => businessSourceIds.includes(id)));
      const title = rec ? sourceTitleOf(c, rec.sourceIds) : undefined;
      if (!rec || !title) continue;
      const options = [c, ...others].sort((a, b) => hash(`${c.id}:${a.id}`) - hash(`${c.id}:${b.id}`)).map((x) => ({ id: x.id, label: x.name, ...labelEnOf(x) }));
      questions.push({
        id: `describe-${c.id}`,
        kind: "describe",
        prompt: `次の説明はどの会社？（${industryName}）`,
        promptEn: `Which company is this describing? (${INDUSTRY_LABELS[ind].nameEn})`,
        clue: hidden,
        options,
        answer: c.id,
        explain: `${c.name}の説明です。${title}（${rec.fiscalYear}）の事業の内容から。`,
        industry: ind,
        sourceIds: rec.sourceIds,
        sourceTitle: title,
        period: rec.fiscalYear,
      });
    }
    // 読み解き（JCE-110）— the meaning layer's own question, asked before its answer is shown: a profit change, and which
    // of its two parts (A1: 売上の増減による分 / 利益率の変化による分) moved it more. Only where one part is at least twice the
    // other, so the answer is the decomposition and not a toss-up; the explanation is the 「この会社の今」 sentence itself.
    const decomposed = members
      .map((c) => {
        const result = runDecompModule("a1", c, [c]);
        if (result.status !== "ok") return null;
        const row = (key: string) => result.group.rows.find((r) => r.key === key);
        const [rev, margin, change] = [row("a1-revenue-effect"), row("a1-margin-effect"), row("a1-profit-change")];
        if (!rev || !margin || !change || change.value === 0) return null;
        const [big, small] = Math.abs(rev.value) >= Math.abs(margin.value) ? [rev, margin] : [margin, rev];
        if (Math.abs(big.value) < 2 * Math.abs(small.value)) return null;
        const sentence = meaningSummary([result.group]).find((s) => s.id === "q1-profit-split");
        return sentence ? { c, group: result.group, change, answer: big.key, sentence } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => hash(`a1${a.c.id}`) - hash(`a1${b.c.id}`));
    for (const x of decomposed.slice(0, 4)) {
      const title = sourceTitleOf(x.c, x.change.sourceIds);
      if (!title) continue;
      const line = x.change.title.replace(/の増減$/, "");
      // The decomposed line is one of the three kinds profitLineKind admits, so its English is a fixed map (JCE-148).
      const lineEn = { 営業利益: "operating income", 経常利益: "ordinary income", 税引前利益: "income before income taxes" }[line];
      questions.push({
        id: `decompose-${x.c.id}`,
        kind: "decompose",
        prompt: `${x.c.name}の${line}は前期から${x.change.value > 0 ? "増えました" : "減りました"}。この増減に大きく効いたのは？`,
        ...(x.c.nameEn && lineEn
          ? { promptEn: `${x.c.nameEn}'s ${lineEn} ${x.change.value > 0 ? "increased" : "decreased"} from the previous fiscal year. What contributed more to that change?` }
          : {}),
        options: [
          { id: "a1-revenue-effect", label: "売上の増減", labelEn: "The change in revenue" },
          { id: "a1-margin-effect", label: "利益率の変化", labelEn: "The change in profit margin" },
        ],
        answer: x.answer,
        explain: `${sentenceText(x.sentence)}（計算値。売上の増減による分 ＝ 売上高の増減 ×（前期と最新期の利益率の平均）、利益率の変化による分 ＝ 利益率の増減 ×（前期と最新期の売上高の平均）。二つを足すと${line}の増減になります。）`,
        industry: ind,
        sourceIds: x.change.sourceIds,
        sourceTitle: title,
        period: x.change.fiscalYear,
        links: [
          {
            href: `/companies/${x.c.id}/report`,
            label: `${x.c.name}の分析（この会社の今）を見る`,
            ...(x.c.nameEn ? { labelEn: `See the analysis of ${x.c.nameEn} (where the company stands now)` } : {}),
          },
        ],
      });
    }
  }
  return questions.sort((a, b) => hash(a.id) - hash(b.id));
}
