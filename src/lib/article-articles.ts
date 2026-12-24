import { buildDigest, type DigestEvent } from "@/lib/digest";
import { buildUpdates, shortRevenueLabel, type UpdateKind } from "@/lib/engagement-data";
import {
  formatIndicatorValue,
  indicators,
  latestObservation,
  observationPeriodLabel,
  previousObservation,
} from "@/lib/indicators";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { formatYen } from "@/lib/utils/format";
import type { Article, ArticleBlock } from "@/types/article";
import type { Company } from "@/types/company";
import type { Indicator } from "@/types/indicator";
import type { Revision } from "@/types/revision";

/**
 * The articles are built, not stored (JCE-180, on the features' pattern JCE-074): a weekly earnings
 * article is the digest's own aggregation of one fixed week, and the indicators digest is the fifteen
 * snapshots' latest published values in one page. Every figure below is computed from the released
 * companies' printed figures, the filing events (JCE-071/JCE-082) or the publishers' values — the
 * prose is templates around those numbers, and counts are labelled 計算値 in the text that shows them.
 * Nothing here forecasts, recommends or scores.
 */

/**
 * Last substantive revision of the two existing articles (JCE-299): the analysis charts added on
 * 2026-12-03 (JCE-183). Adding the byline does not move it.
 */
const UPDATED_AT_JCE183 = "2026-12-03";
/** The weekly article gained the list of every filing it counts (JCE-374). */
const UPDATED_AT_JCE374 = "2026-12-25";

const md = (iso: string) => `${Number(iso.slice(5, 7))}月${Number(iso.slice(8, 10))}日`;
const KIND_JA: Record<UpdateKind, string> = { yuho: "有価証券報告書", hanki: "半期報告書", tanshin: "決算短信", correction: "訂正" };

// ---------------------------------------------------------------------------------------------------------------
// Weekly earnings — one fixed week of the digest, re-arranged as an article

/** The week the first weekly article reads (Mon–Sun). A later week is a new entry here, nothing else. */
const WEEKLY_WEEKS = [{ start: "2026-11-23", end: "2026-11-29", publishedAt: "2026-11-30" }];

type FilingFigures = { period: string; revenueLabel: string; revenue: number | null; netIncome: number | null };

/** The printed figures behind one digest event, read from the same record the digest's summary came from. */
function figuresFor(event: DigestEvent, company: Company | undefined): FilingFigures | null {
  if (!company) return null;
  const dateOf = (ids: string[]) => ids.map((id) => company.sources.find((s) => s.id === id)?.publishedAt).find(Boolean);
  if (event.kind === "yuho") {
    const fy = event.title.replace(/の有価証券報告書$/, "");
    const recs = company.financials.filter((f) => f.fiscalYear === fy);
    const rec = recs.find((r) => dateOf(r.sourceIds) === event.date) ?? recs[0];
    return rec ? { period: rec.fiscalYear, revenueLabel: shortRevenueLabel(rec.revenueLabel), revenue: rec.revenue, netIncome: rec.netIncome } : null;
  }
  if (event.kind === "hanki") {
    const fy = event.title.replace(/の半期報告書$/, "");
    const recs = (company.interimFinancials ?? []).filter((h) => h.fiscalYear === fy);
    const rec = recs.find((r) => dateOf(r.sourceIds) === event.date) ?? recs[0];
    return rec ? { period: `${rec.fiscalYear} 中間期`, revenueLabel: shortRevenueLabel(rec.revenueLabel), revenue: rec.revenue, netIncome: rec.netIncome } : null;
  }
  if (event.kind === "tanshin") {
    const q = (company.quarterlyEarnings ?? []).find((x) => x.disclosedAt === event.date);
    return q ? { period: `${q.fiscalYear} 第${q.quarter}四半期（累計）`, revenueLabel: "売上", revenue: q.revenue, netIncome: q.netIncome } : null;
  }
  return null;
}

const figuresText = (f: FilingFigures): string => {
  const parts: string[] = [];
  if (f.revenue !== null) parts.push(`${f.revenueLabel} ${formatYen(f.revenue)}`);
  if (f.netIncome !== null) parts.push(`純利益 ${formatYen(f.netIncome)}`);
  return parts.join("、");
};

function buildWeeklyEarnings(companies: Company[], revisions: Revision[], week: (typeof WEEKLY_WEEKS)[number]): Article {
  const byId = new Map(companies.map((c) => [c.id, c]));
  const events = buildDigest(buildUpdates(companies, revisions, week.end), week.end).thisWeek;
  const withFigures = events
    .map((event) => ({ event, figures: figuresFor(event, byId.get(event.companyId)) }))
    .filter((x): x is { event: DigestEvent; figures: FilingFigures } => x.figures !== null);
  const count = (kind: UpdateKind) => events.filter((e) => e.kind === kind).length;
  const total = events.length;
  const yuho = count("yuho");
  const hanki = count("hanki");
  const tanshin = count("tanshin");
  const losses = withFigures
    .filter((x) => x.figures.netIncome !== null && x.figures.netIncome < 0)
    .sort((a, b) => (a.figures.netIncome ?? 0) - (b.figures.netIncome ?? 0));

  const blocks: ArticleBlock[] = [];

  blocks.push({ type: "heading", en: "BY THE NUMBERS", jp: "数字で見る" });
  blocks.push({
    type: "stats",
    stats: [
      { value: `${total}件`, caption: `${md(week.start)}〜${md(week.end)}の開示（計算値）` },
      { value: `${yuho}件`, caption: "有価証券報告書（計算値）" },
      { value: `${hanki}件`, caption: "半期報告書（計算値）" },
      { value: `${losses.length}社`, caption: "純利益がマイナスと印字された会社（計算値）" },
    ],
  });

  // Per-day counts, enumerated from the events themselves.
  const days = [...new Set(events.map((e) => e.date))].sort();
  blocks.push({
    type: "paragraph",
    text: `日ごとの件数は、${days.map((d) => `${md(d)}が${events.filter((e) => e.date === d).length}件`).join("、")}でした（いずれも決算定期便の掲載件数から数えた計算値）。`,
  });
  blocks.push({
    type: "table",
    columns: ["日付", "件数", "内訳"],
    rows: days.map((d) => {
      const dayEvents = events.filter((e) => e.date === d);
      const parts = (Object.keys(KIND_JA) as UpdateKind[])
        .map((k) => ({ k, n: dayEvents.filter((e) => e.kind === k).length }))
        .filter((x) => x.n > 0)
        .map((x) => `${KIND_JA[x.k]} ${x.n}件`);
      return { label: md(d), cells: [`${dayEvents.length}件`, parts.join("・")] };
    }),
    note: "件数は決算定期便の掲載内容から数えた計算値です。",
  });
  // The same per-day counts as columns, stacked by kind, so the week's shape reads at a glance (JCE-183).
  const kindsPresent = (Object.keys(KIND_JA) as UpdateKind[]).filter((k) => count(k) > 0);
  blocks.push({
    type: "bar-chart",
    bars: days.map((d) => {
      const dayEvents = events.filter((e) => e.date === d);
      return {
        label: `${Number(d.slice(8, 10))}日`,
        segments: kindsPresent
          .map((k) => ({ label: KIND_JA[k], value: dayEvents.filter((e) => e.kind === k).length }))
          .filter((s) => s.value > 0),
      };
    }),
    legend: kindsPresent.length > 1 ? kindsPresent.map((k) => KIND_JA[k]) : undefined,
    note: "棒は日ごとの件数、積み上げは開示の種類別です。件数は決算定期便の掲載内容から数えた計算値です。",
  });

  const highlights = withFigures
    .filter((x) => x.figures.revenue !== null)
    .sort((a, b) => (b.figures.revenue ?? 0) - (a.figures.revenue ?? 0))
    .slice(0, 6);
  if (highlights.length > 0) {
    blocks.push({ type: "heading", en: "HIGHLIGHTS", jp: "大きな開示" });
    blocks.push({
      type: "paragraph",
      text: "売上高（銀行・金融グループは経常収益）の印字値が大きな開示を、大きな順に並べます。いずれも各社の開示が載せた数字そのものです。",
    });
    blocks.push({
      type: "table",
      columns: ["会社", "開示", "数字（印字値）"],
      rows: highlights.map(({ event, figures }) => ({
        label: event.companyName,
        href: `/companies/${event.companyId}`,
        cells: [`${md(event.date)} ・ ${KIND_JA[event.kind]}（${figures.period}）`, figuresText(figures)],
      })),
    });
  }

  // The week's faces, counted by each company's primary industry.
  const industryCounts = new Map<string, number>();
  for (const e of events) {
    const c = byId.get(e.companyId);
    const primary = c?.industries.find((i) => i.primary) ?? c?.industries[0];
    if (primary) industryCounts.set(primary.industryId, (industryCounts.get(primary.industryId) ?? 0) + 1);
  }
  const industryRows = [...industryCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (industryRows.length > 0) {
    blocks.push({ type: "heading", en: "THE LINEUP", jp: "顔ぶれ" });
    blocks.push({
      type: "paragraph",
      text: "開示した会社を、主たる業界ごとに数えました。この週にどの業界の決算が重なったかが、件数だけで見えます。",
    });
    blocks.push({
      type: "table",
      columns: ["業界", "件数"],
      rows: industryRows.map(([industryId, n]) => ({
        label: INDUSTRY_LABELS[industryId as keyof typeof INDUSTRY_LABELS]?.name ?? industryId,
        href: `/industries/${industryId}`,
        cells: [`${n}件`],
      })),
      note: "件数は各社の主たる業界で数えた計算値です。",
    });
    blocks.push({
      type: "row-chart",
      rows: industryRows.map(([industryId, n]) => ({
        label: INDUSTRY_LABELS[industryId as keyof typeof INDUSTRY_LABELS]?.name ?? industryId,
        href: `/industries/${industryId}`,
        value: n,
        valueText: `${n}件`,
      })),
      note: "件数は各社の主たる業界で数えた計算値です。",
    });
  }

  if (losses.length > 0) {
    blocks.push({ type: "heading", en: "IN THE RED", jp: "純利益がマイナスと印字された会社" });
    blocks.push({
      type: "paragraph",
      text: `${total}件のうち、純利益がマイナスと印字された会社は${losses.length}社でした。純利益の印字値が小さい順に並べます。赤字の会社が上場企業全体のどれくらいあるかは、特集「赤字の会社はどれくらいあるか」で、最新期の全社データから数えています。`,
    });
    blocks.push({
      type: "list",
      items: losses.slice(0, 10).map(({ event, figures }) => ({
        text: `${event.companyName}：純利益 ${formatYen(figures.netIncome ?? 0)}（${figures.period}${figures.revenue !== null ? `、${figures.revenueLabel} ${formatYen(figures.revenue)}` : ""}）`,
        href: `/companies/${event.companyId}`,
      })),
    });
    if (losses.length > 10) blocks.push({ type: "paragraph", text: `ほか${losses.length - 10}社にも、純利益がマイナスの印字があります。` });
  }

  // Every filing the counts above were made from, so a reader can count them again (JCE-374).
  const figuresOf = new Map(withFigures.map((x) => [x.event, x.figures]));
  blocks.push({ type: "heading", en: "ALL FILINGS", jp: "数えた開示の一覧" });
  blocks.push({
    type: "table",
    folded: `${total}件すべてを見る`,
    columns: ["会社", "開示", "数字（印字値）"],
    rows: [...events]
      .sort((a, b) => a.date.localeCompare(b.date) || a.companyName.localeCompare(b.companyName, "ja"))
      .map((event) => {
        const figures = figuresOf.get(event);
        return { label: event.companyName, href: `/companies/${event.companyId}`, cells: [`${md(event.date)} ・ ${KIND_JA[event.kind]}${figures ? `（${figures.period}）` : ""}`, (figures && figuresText(figures)) || "—"] };
      }),
    note: "この記事の件数は、すべてこの一覧から数えています。「—」は、このサイトが数字を持っていない開示です。",
  });

  const kindText = [
    yuho > 0 ? `有価証券報告書${yuho}件` : null,
    hanki > 0 ? `半期報告書${hanki}件` : null,
    tanshin > 0 ? `決算短信${tanshin}件` : null,
    count("correction") > 0 ? `訂正${count("correction")}件` : null,
  ]
    .filter(Boolean)
    .join("、");

  return {
    id: `weekly-earnings-${week.start}`,
    kind: "weekly-earnings",
    kindLabel: "週次",
    tags: "Weekly Earnings, Digest",
    title: `今週の決算情報｜${md(week.start)}〜${md(week.end)}の開示${total}件を読む`,
    lead: `この週に決算定期便へ掲載された開示は${total}件（${kindText}）でした。件数と、各社の開示に印字された数字だけで並べ直します。評価や予測は入れません。`,
    publishedAt: week.publishedAt,
    updatedAt: UPDATED_AT_JCE374,
    blocks,
    sourceNote: `本記事の数字は、日本企業百科事典「決算定期便」に掲載された各社の開示（有価証券報告書・半期報告書・決算短信）の印字値です。各社の企業ページにも同じ数字を掲載しています。件数の集計（${total}件など）は同ページの掲載内容から数えた計算値です。対象期間は${md(week.start)}〜${md(week.end)}の開示分。予測・推奨は含みません。`,
    readNext: [
      { type: "feature", id: "net-margin-and-loss-making" },
      { type: "feature", id: "equity-ratio-by-industry" },
    ],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Indicators digest — the fifteen snapshots' latest published values, in one page

const indicatorGroup = (ind: Indicator): "japan" | "us" | "fx" => (ind.id === "usd-jpy" ? "fx" : ind.id.startsWith("us-") ? "us" : "japan");
const GROUP_HEADS: { key: "japan" | "us" | "fx"; en: string; jp: string }[] = [
  { key: "japan", en: "JAPAN", jp: "日本の指標" },
  { key: "us", en: "UNITED STATES", jp: "米国の指標" },
  { key: "fx", en: "EXCHANGE", jp: "為替" },
];

function buildIndicatorsDigest(): Article {
  // One page, refreshed whenever the indicators are: its address and first date stay, only the update date moves.
  // An id taken from the data's date would leave a dead link each month.
  const publishedAt = "2026-11-24";
  const updatedAt = [UPDATED_AT_JCE183, ...indicators.map((i) => i.updatedAt)].sort().at(-1)!;
  const blocks: ArticleBlock[] = [];
  blocks.push({
    type: "paragraph",
    text: "掲載している経済指標について、直近の公表値と、その一つ前の公表値を並べます。値は公表元が発表したそのままで、差の計算や解釈は加えていません。各指標の直近の推移は、この記事の図と、それぞれの指標ページで見られます。",
  });
  const counts = GROUP_HEADS.map((g) => ({ ...g, n: indicators.filter((i) => indicatorGroup(i) === g.key).length }));
  blocks.push({
    type: "stats",
    stats: [
      { value: `${indicators.length}指標`, caption: "掲載している経済指標" },
      ...counts.map((g) => ({ value: `${g.n}`, caption: g.jp })),
    ],
  });
  for (const g of GROUP_HEADS) {
    const members = indicators.filter((i) => indicatorGroup(i) === g.key && latestObservation(i));
    if (members.length === 0) continue;
    blocks.push({ type: "heading", en: g.en, jp: g.jp });
    blocks.push({
      type: "table",
      columns: ["指標", "対象期間", "公表値", "前回", "出典"],
      rows: members.map((ind) => {
        const latest = latestObservation(ind)!;
        const prev = previousObservation(ind);
        return {
          label: ind.name,
          href: `/indicators/${ind.id}`,
          cells: [
            observationPeriodLabel(ind, latest.date),
            `${formatIndicatorValue(ind, latest.value)} ${ind.unit}`,
            prev ? `${formatIndicatorValue(ind, prev.value)}（${observationPeriodLabel(ind, prev.date)}）` : "—",
            ind.source.name,
          ],
        };
      }),
    });
    // One line per indicator, straight after the group's table (JCE-183): the recent window of the
    // publisher's own observations — monthly the last 24 months, quarterly the last 12 quarters. Series
    // are never combined (their units differ) and never resampled; the note names the window and source.
    for (const ind of members) {
      const windowSize = ind.frequency === "monthly" ? 24 : 12;
      const points = ind.observations.slice(-windowSize);
      if (points.length < 2) continue;
      blocks.push({
        type: "line-chart",
        title: ind.name,
        href: `/indicators/${ind.id}`,
        unit: ind.unit,
        points: points.map((o) => ({ label: observationPeriodLabel(ind, o.date), value: o.value, valueText: formatIndicatorValue(ind, o.value) })),
        note: `直近${windowSize}${ind.frequency === "monthly" ? "か月" : "四半期"}（${observationPeriodLabel(ind, points[0].date)}〜${observationPeriodLabel(ind, points.at(-1)!.date)}）の公表値。出典：${ind.source.name}。`,
      });
    }
  }
  return {
    id: "indicators-digest-2026-11",
    kind: "indicators-digest",
    kindLabel: "月次",
    tags: "Indicators, Data",
    title: `経済指標ダイジェスト｜${indicators.length}指標の直近の公表値`,
    lead: `物価・生産・雇用・景気判断など、掲載している${indicators.length}の経済指標について、直近の公表値を対象期間と公表元つきで並べます。数字は公表元の発表した値そのものです。`,
    publishedAt,
    updatedAt,
    blocks,
    sourceNote: `本記事の値は、各指標の公表元（総務省統計局・日本銀行・経済産業省・厚生労働省・財務省・FRED ほか）が発表した公表値そのものです。百科事典の指標データは${md(updatedAt)}時点までに取り込んだ公表値で、各指標ページに推移と出典を掲載しています。差分の計算・予測・解釈は含みません。`,
    readNext: [
      { type: "page", href: "/indicators", title: "経済指標｜掲載指標の推移と出典", tags: "Indicators, Data", kindLabel: "指標" },
      { type: "article", id: `weekly-earnings-${WEEKLY_WEEKS[0].start}` },
    ],
  };
}

/** Every article the hub publishes, newest first. Built from the same data the pages themselves show. */
export function buildArticles(companies: Company[], revisions: Revision[]): Article[] {
  return [...WEEKLY_WEEKS.map((w) => buildWeeklyEarnings(companies, revisions, w)), buildIndicatorsDigest()].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt),
  );
}
