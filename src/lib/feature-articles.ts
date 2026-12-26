import headquartersJson from "@/data/headquarters.json";
import { companyMetrics } from "@/lib/company-metrics";
import { headquartersSchema, parseContent } from "@/lib/content/schemas";
import { PREFECTURES } from "@/lib/prefectures";
import { buildIndustryFigures, median, revenueGrowth5y } from "@/lib/industry-figures";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { workplaceFacts } from "@/lib/workplace-facts-data";
import type { Company, IndustryId } from "@/types/company";
import type { Feature, FeatureBlock } from "@/types/feature";
import type { Source } from "@/types/source";

/**
 * The editorial features (JCE-074): cross-cutting readings of the encyclopedia, built at build time
 * from the released companies only. Every figure in the prose and in the tables is computed here from the
 * entries' printed figures — the same inputs `buildIndustryFigures` and `companyMetrics` use — and
 * interpolated into the sentences, so a number in the text cannot drift from the data. Aggregates are
 * labelled 計算値 in each table's note, with their formula and scope, as the rankings do (JCE-038/JCE-062).
 * Prose cites no figure but revenue and net income (invariant 4); the ratios and medians shown are the
 * computed layer, never a valuation measure.
 */

const HEADQUARTERS = parseContent(headquartersSchema, headquartersJson, "src/data/headquarters.json");

const EDINET: Source = {
  id: "edinet",
  title: "EDINET（有価証券報告書等の開示書類に関する電子開示システム）",
  publisher: "金融庁",
  url: "https://disclosure2.edinet-fsa.go.jp/",
  accessedAt: "2026-11-20",
};

const PUBLISHED_AT = "2026-11-20";

/** The four features added by JCE-159 carry their own publication date; the original six keep theirs. */
const PUBLISHED_AT_JCE159 = "2026-11-29";

/** The three features added for the AdSense re-review (features expansion) carry this date. */
const PUBLISHED_AT_FEATURES_EXPANSION = "2026-11-29";

/**
 * Last substantive revision of each existing feature (JCE-299): the 対象期・母数・出典 scope line
 * added to every feature on 2026-12-08 (JCE-237). The two five-year features were revised again
 * on 2026-12-12, when their base year was corrected to five periods back (JCE-280), and the
 * salary-and-tenure feature on 2026-12-17, when the average-age table was added (JCE-299).
 * Recomputing figures at publish time never moves these dates.
 */
const UPDATED_AT_JCE237 = "2026-12-08";
const UPDATED_AT_JCE280 = "2026-12-12";
const PUBLISHED_AT_JCE299 = "2026-12-17";
const UPDATED_AT_JCE299 = "2026-12-17";

const oku = (v: number) =>
  `${(v / 100_000_000).toLocaleString("ja-JP", { maximumFractionDigits: 0 })}億円`;

/**
 * The cash-flow rows of a company's latest statement block (JCE-102's rows, read the same way the
 * analysis layer's C2 module reads them): the acquisition-of-fixed-assets outflow (filed negative,
 * taken here as an outlay amount), the depreciation line of the operating section, and the operating
 * total. Null unless all three are printed in that block — a partial set is never compared.
 */
function latestCashFlow(company: Company): { fiscalYear: string; capex: number; depreciation: number; operatingCashFlow: number } | null {
  const blocks = (company.financialStatements ?? []).filter((b) => b.cashFlowStatement);
  if (blocks.length === 0) return null;
  const latest = [...blocks].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1)!;
  const lines = latest.cashFlowStatement!;
  const capex = lines.find((l) => l.role === "capital-expenditure");
  const depreciation = lines.find((l) => l.role === "depreciation");
  const operating = lines.find((l) => l.role === "operating-cash-flow");
  if (!capex || !depreciation || !operating) return null;
  return { fiscalYear: latest.fiscalYear, capex: Math.abs(capex.amount), depreciation: depreciation.amount, operatingCashFlow: operating.amount };
}

const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;
const times2 = (v: number) => `${v.toFixed(2)}倍`;
const manYen = (v: number) =>
  `${(v / 10000).toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}万円`;
const count = (n: number) => `${n.toLocaleString("ja-JP")}社`;
const countEn = (n: number) => `${n.toLocaleString("en-US")} companies`;
const people = (n: number) => `${n.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}人`;
const manYen0 = (v: number) => `${Math.round(v / 10000).toLocaleString("ja-JP")}万円`;
const yen = (v: number) => `${Number.isInteger(v) ? v.toLocaleString("ja-JP") : v.toFixed(1)}円`;

/** The latest printed year of a company, by period end — the year every "latest" figure below reads. */
function latestRecord(company: Company) {
  return [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);
}

/** The industry a company is counted under, the same primary-industry rule as `buildIndustryFigures`. */
function primaryIndustryId(company: Company) {
  return (company.industries.find((ref) => ref.primary) ?? company.industries[0])?.industryId ?? null;
}

/** Average age of the filing company as printed (JCE-261), in years — months folded in where the filing prints them. */
function ageOf(company: Company): number | null {
  const w = company.workforce;
  if (!w || w.averageAgeYears == null) return null;
  return w.averageAgeYears + (w.averageAgeMonths ?? 0) / 12;
}

/** Overseas ratio of one company, from its 地域ごとの情報 as printed (the JCE-038 ratio, via companyMetrics). */
function overseasOf(company: Company): { ratio: number; fiscalYear: string } | null {
  const ratio = companyMetrics(company)?.overseasSalesRatio;
  return ratio ? { ratio: ratio.percent / 100, fiscalYear: ratio.fiscalYear } : null;
}

function overseasArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const withRatio = companies
    .map((c) => ({ company: c, o: overseasOf(c) }))
    .filter((x): x is { company: Company; o: { ratio: number; fiscalYear: string } } => x.o !== null)
    .sort((a, b) => b.o.ratio - a.o.ratio);
  const ratios = withRatio.map((x) => x.o.ratio);
  const medianRatio = median(ratios)!;
  const over50 = ratios.filter((r) => r >= 0.5).length;

  let domestic = 0;
  let overseas = 0;
  for (const c of companies) {
    const items = c.regionalRevenue?.items;
    if (!items || items.filter((i) => i.domestic).length !== 1) continue;
    domestic += items.filter((i) => i.domestic).reduce((acc, i) => acc + i.amount, 0);
    overseas += items.filter((i) => !i.domestic).reduce((acc, i) => acc + i.amount, 0);
  }
  const weighted = overseas / (domestic + overseas);

  const industryRows = data.industries
    .filter((i) => i.overseasSalesRatio && i.overseasSalesRatio.companies >= 3)
    .sort((a, b) => b.overseasSalesRatio!.value - a.overseasSalesRatio!.value);
  const top = withRatio.slice(0, 10);
  const topCompany = top[0]!;
  const lowest = withRatio.at(-1)!;
  const topCallout: FeatureBlock[] = topCompany.company.description
    ? [{ type: "company-callout", companyId: topCompany.company.id, text: topCompany.company.description }]
    : [];

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `日本の上場企業は、売上のどれだけを海外で得ているのでしょうか。有価証券報告書の「地域ごとの情報」に地域別の売上高を印字した会社は、掲載企業${count(companies.length)}のうち${count(withRatio.length)}でした。この特集は、その${count(withRatio.length)}だけを対象に、海外売上高比率（日本以外の売上高 ÷ 地域別売上高の合計、計算値）を集計したものです。地域別の情報を出していない会社は「海外売上がない」のではなく「わからない」ため、対象から除いています。`,
      sourceIds: ["edinet"],
    },
    {
      type: "paragraph",
      text: `対象${count(withRatio.length)}の中央値は${pct1(medianRatio)}で、比率が50%以上、つまり売上の半分以上を海外で得ている会社が${count(over50)}ありました。売上高の金額で重みづけした集計では海外が${pct1(weighted)}になります。地域別情報をあえて開示する会社は、もともと海外で事業をしている会社に偏ります。それを割り引いても、「海外で稼ぐ会社」の姿は、輸出のイメージよりも広い業種に及んでいます。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：電子部品と医薬品が先行する" },
    {
      type: "data-table",
      title: "業界別の海外売上高比率（中央値）",
      columns: ["海外売上高比率（計算値）", "対象"],
      rows: industryRows.map((i) => ({
        label: INDUSTRY_LABELS[i.id].name,
        href: `/features/overseas-sales-geography/rankings/${i.id}`,
        values: [pct1(i.overseasSalesRatio!.value), count(i.overseasSalesRatio!.companies)],
        bar: i.overseasSalesRatio!.value,
      })),
      note: "計算値：日本以外の売上高 ÷ 地域別売上高の合計を会社ごとに求め、業界の中央値を取ったもの。対象は地域別の売上高を印字した会社のみで、対象が3社未満の業界は載せていません。有価証券報告書に基づく集計で、業界ランキング（海外売上高比率）と同じ算出方法です。",
    },
    {
      type: "paragraph",
      text: `もっとも高いのは[[industry:semiconductors|半導体]]と[[industry:electronics|電機・エレクトロニクス]]で、中央値でも売上の8割を超えています。装置や部品は、顧客である世界の製造業に合わせて売るため、国内市場だけでは成り立たない業界です。[[industry:pharmaceuticals|医薬品]]が続くのは、新薬の販売が欧米を中心に広がる会社の比率が高いためです。一方で[[industry:food|食品]]の中央値が5割を超えているのは、地域別情報を出す食品会社自体が、調味料や飲料で海外展開している会社に限られるからで、食品業界全体の姿ではありません。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：9割を超える会社も" },
    {
      type: "data-table",
      title: "海外売上高比率の高い会社",
      columns: ["海外売上高比率（計算値）", "対象期"],
      rows: top.map(({ company, o }) => ({
        label: company.name,
        href: `/companies/${company.id}`,
        values: [pct1(o.ratio), o.fiscalYear],
        bar: o.ratio,
      })),
      note: "計算値：日本以外の売上高 ÷ 地域別売上高の合計（各社の有価証券報告書「地域ごとの情報」の印字値から算出）。対象期は地域別情報の対象となった事業年度です。",
    },
    {
      type: "paragraph",
      text: `首位の[[company:${topCompany.company.id}|${topCompany.company.name}]]は${pct1(topCompany.o.ratio)}で、売上のほとんどが海外です。上位には半導体製造装置や電子部品、工作機械、タイヤのように、産業財を世界に売る会社が並びます。反対に、対象${count(withRatio.length)}の中で比率がもっとも低かったのは[[company:${lowest.company.id}|${lowest.company.name}]]の${pct1(lowest.o.ratio)}でした。国内の事業が中心でも、地域別の内訳を開示している会社があることがわかります。`,
      sourceIds: ["edinet"],
    },
    ...topCallout,
    {
      type: "paragraph",
      text: "海外売上高比率は、各社の企業ページと業界ページでも、地域別情報を印字した会社について計算値として表示しています。比率そのものよりも、「その会社の顧客はどこにいるのか」を読む手がかりとして使うのが、この数字の役割です。",
    },
  ];

  return {
    id: "overseas-sales-geography",
    scope: { period: { ja: "地域別売上高の対象事業年度（会社により異なります）", en: "Fiscal year of each company's regional revenue (varies by company)" }, coverage: { ja: count(withRatio.length), en: countEn(withRatio.length) } },
    topic: "海外売上",
    keyFigures: [
      { value: pct1(medianRatio), label: `海外売上高比率の中央値（対象${count(withRatio.length)}）` },
      { value: count(over50), label: "売上の半分以上を海外で得ている会社" },
      { value: pct1(weighted), label: "売上高で重みづけした海外の割合" },
    ],
    takeaways: [
      `業界の中央値で最も高いのは[[industry:${industryRows[0]!.id}|${INDUSTRY_LABELS[industryRows[0]!.id].name}]]の${pct1(industryRows[0]!.overseasSalesRatio!.value)}。`,
      `会社で最も高いのは[[company:${topCompany.company.id}|${topCompany.company.name}]]の${pct1(topCompany.o.ratio)}。`,
      `対象は地域別の売上高を開示した${count(withRatio.length)}だけで、開示していない会社は「わからない」として除いています。`,
    ],
    title: "海外売上高比率から見る日本の上場企業",
    subtitle: "売上のどれだけを海外で得ているか。地域別の売上高を開示した会社だけを集計すると、輸出産業のイメージとは少し違う地図が見えてきます。",
    body,
    relatedCompanies: [...top.slice(0, 6).map((x) => x.company.id), lowest.company.id],
    relatedIndustries: ["semiconductors", "electronics", "pharmaceuticals", "automotive", "machinery", "chemicals", "food"],
    relatedTerms: ["segment", "annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function salaryArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const salaries = companies.map((c) => c.workforce?.averageAnnualSalary ?? null).filter((v): v is number => v !== null);
  const overall = median(salaries)!;
  const rows = data.industries
    .filter((i) => i.salaryMedian && i.salaryMedian.companies >= 10)
    .sort((a, b) => b.salaryMedian!.value - a.salaryMedian!.value);
  const topRow = rows[0]!;
  const bottomRow = rows.at(-1)!;
  const gap = topRow.salaryMedian!.value / bottomRow.salaryMedian!.value;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「従業員の状況」には、提出会社（単体）の平均年間給与が印字されています。掲載企業${count(companies.length)}のうち${count(salaries.length)}がこの金額を載せており、全体の中央値は${manYen(overall)}でした。この特集では、対象が10社以上ある業界について、業界ごとの中央値を並べます。金額はすべて報告書の印字どおりで、計算値は中央値と倍率だけです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：平均年間給与の中央値" },
    {
      type: "data-table",
      title: "業界別の平均年間給与（中央値）",
      columns: ["平均年間給与の中央値", "対象"],
      rows: rows.map((i) => ({
        label: INDUSTRY_LABELS[i.id].name,
        href: `/features/average-salary-by-industry/rankings/${i.id}`,
        values: [manYen(i.salaryMedian!.value), count(i.salaryMedian!.companies)],
        bar: i.salaryMedian!.value,
      })),
      note: "各社の金額は有価証券報告書「従業員の状況」の平均年間給与（提出会社）の印字どおり。中央値とその算出は計算値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `上位は[[industry:finance|金融]]（${manYen(topRow.salaryMedian!.value)}）、エネルギー、半導体、医薬品と続きます。下位は人材サービスと[[industry:retail|小売]]（${manYen(bottomRow.salaryMedian!.value)}）で、首位の業界との差は${times2(gap)}でした。専門職の比率が高い業界が上に来て、店舗や現場の従業員を多く抱える業界が下に来る並びです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "読むときの注意：これは「提出会社」の平均です" },
    {
      type: "paragraph",
      text: "この金額は連結グループ全体ではなく、報告書を提出した会社単体の平均です。持株会社では、単体の従業員が経営層や専門職に限られるため、金額が高く出ることがあります。逆に、店舗や工場の従業員を単体で直接雇用する会社では、現場の構成がそのまま平均に表れます。業界の中央値どうしの比較でも、雇用の形の違いが混ざっている点には注意が必要です。",
    },
    {
      type: "paragraph",
      text: "もう一つ、平均年間給与は年齢や勤続の構成にも左右されます。各社の企業ページでは、平均年間給与と並んで平均勤続年数も印字どおりに載せています。給与の水準だけを取り出すのではなく、どんな人が働く会社なのかと合わせて読むための数字です。",
    },
  ];

  return {
    id: "average-salary-by-industry",
    scope: { period: { ja: "「従業員の状況」の対象期（会社により異なります）", en: "Period in each report's employee-status section (varies by company)" }, coverage: { ja: count(salaries.length), en: countEn(salaries.length) } },
    topic: "給与",
    keyFigures: [
      { value: manYen(overall), label: `平均年間給与の中央値（対象${count(salaries.length)}）` },
      { value: manYen(topRow.salaryMedian!.value), label: `最も高い業界：${INDUSTRY_LABELS[topRow.id].name}` },
      { value: times2(gap), label: "最も高い業界と低い業界の差" },
    ],
    takeaways: [
      `業界の中央値は[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]の${manYen(topRow.salaryMedian!.value)}が最も高く、[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]の${manYen(bottomRow.salaryMedian!.value)}が最も低い。`,
      "金額は連結グループではなく提出会社単体の平均で、持株会社では高く出ることがあります。",
    ],
    title: "平均年間給与の業界地図",
    subtitle: "有価証券報告書に印字された提出会社の平均年間給与を、業界ごとに中央値で並べた地図です。雇用の形の違いと合わせて読みます。",
    body,
    relatedCompanies: [],
    relatedIndustries: ["finance", "energy", "semiconductors", "pharmaceuticals", "retail", "human-resources"],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function growthArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const withGrowth = companies
    .map((c) => ({ company: c, growth: revenueGrowth5y(c) }))
    .filter((x): x is { company: Company; growth: number } => x.growth !== null);
  const growths = withGrowth.map((x) => x.growth);
  const medianGrowth = median(growths)!;
  const up = growths.filter((g) => g > 1).length;
  const down = growths.filter((g) => g < 1).length;

  const rows = data.industries
    .filter((i) => i.revenueGrowth5y && i.revenueGrowth5y.companies >= 10)
    .sort((a, b) => b.revenueGrowth5y!.value - a.revenueGrowth5y!.value);
  const topRow = rows[0]!;
  const bottomRow = rows.at(-1)!;

  const bigBase = withGrowth
    .map((x) => {
      const records = [...x.company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
      return { ...x, first: records.at(-5)!, last: records.at(-1)! };
    })
    .filter((x) => x.first.revenue !== null && x.first.revenue >= 10_000_000_000)
    .sort((a, b) => b.growth - a.growth);
  const bigTop = bigBase.slice(0, 8);
  const bigBottom = bigBase.slice(-5).reverse();

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `掲載企業のうち、5期分の売上高がそろったのは${count(withGrowth.length)}でした。各社について「最新期の売上高 ÷ 5期前の売上高」（計算値）を求めると、中央値は${times2(medianGrowth)}、伸びた会社が${count(up)}（${pct1(up / withGrowth.length)}）、縮んだ会社が${count(down)}（${pct1(down / withGrowth.length)}）でした。起点となる期には、コロナ禍で売上が落ち込んだ時期を含む会社が多いため、伸びには落ち込みからの戻りも混ざっています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：売上の伸びの中央値" },
    {
      type: "data-table",
      title: "業界別の5期の売上成長（中央値）",
      columns: ["5期の伸び（計算値）", "対象"],
      rows: rows.map((i) => ({
        label: INDUSTRY_LABELS[i.id].name,
        href: `/features/five-year-revenue-growth/rankings/${i.id}`,
        values: [times2(i.revenueGrowth5y!.value), count(i.revenueGrowth5y!.companies)],
        bar: i.revenueGrowth5y!.value,
      })),
      note: "計算値：最新期の売上高 ÷ 5期前の売上高を会社ごとに求め、業界の中央値を取ったもの。売上高は有価証券報告書の印字値。5期分がそろわない会社は除き、対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `業界の中央値で見ると、もっとも伸びが大きいのは[[industry:entertainment|エンターテインメント]]（${times2(topRow.revenueGrowth5y!.value)}）で、金融、IT・ソフトウェア、不動産が続きます。もっとも小さい[[industry:media|メディア]]でも${times2(bottomRow.revenueGrowth5y!.value)}と、中央値が1.00倍を下回る業界はありませんでした。つまりこの5期で「縮んだ業界」はなく、縮小は業界単位ではなく、会社ごとに起きています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：大きく伸びた会社、縮んだ会社" },
    {
      type: "data-table",
      title: "5期で大きく伸びた会社（5期前の売上高が100億円以上の会社）",
      columns: ["5期の伸び（計算値）", "期間"],
      rows: bigTop.map((x) => ({
        label: x.company.name,
        href: `/companies/${x.company.id}`,
        values: [times2(x.growth), `${x.first.fiscalYear}→${x.last.fiscalYear}`],
        bar: x.growth,
      })),
      note: "計算値：最新期の売上高 ÷ 5期前の売上高。母数が小さいと倍率が大きく振れるため、5期前の売上高が100億円未満の会社は除いています。売上高は各社の有価証券報告書の印字値です。",
    },
    {
      type: "data-table",
      title: "5期で縮んだ会社（5期前の売上高が100億円以上の会社）",
      columns: ["5期の伸び（計算値）", "期間"],
      rows: bigBottom.map((x) => ({
        label: x.company.name,
        href: `/companies/${x.company.id}`,
        values: [times2(x.growth), `${x.first.fiscalYear}→${x.last.fiscalYear}`],
        bar: x.growth,
      })),
      note: "計算値：最新期の売上高 ÷ 5期前の売上高。1.00倍未満が縮小です。対象の限定は上の表と同じです。",
    },
    {
      type: "paragraph",
      text: "伸びの上位には、コロナ禍で落ち込んだ空港や旅行に関わる会社の戻りと、買収や新規事業で売上そのものを組み替えた会社が混ざっています。倍率だけでは、その伸びが「同じ事業が育った」のか「会社の形が変わった」のかはわかりません。各社の企業ページにある5期の売上と事業の説明と合わせて読むと、倍率の意味が見えてきます。",
    },
  ];

  return {
    id: "five-year-revenue-growth",
    scope: { period: { ja: "最新期と5期前", en: "Latest period and five periods earlier" }, coverage: { ja: count(withGrowth.length), en: countEn(withGrowth.length) } },
    topic: "成長",
    keyFigures: [
      { value: times2(medianGrowth), label: `5期の売上の伸びの中央値（対象${count(withGrowth.length)}）` },
      { value: count(up), label: "5期前より売上が増えた会社" },
      { value: count(down), label: "5期前より売上が減った会社" },
    ],
    takeaways: [
      `業界の中央値で最も伸びたのは[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]の${times2(topRow.revenueGrowth5y!.value)}、最も小さいのは[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]の${times2(bottomRow.revenueGrowth5y!.value)}。`,
      `5期前の売上高が100億円以上の会社で最も伸びたのは[[company:${bigTop[0]!.company.id}|${bigTop[0]!.company.name}]]の${times2(bigTop[0]!.growth)}。`,
      "倍率だけでは、同じ事業が育ったのか、買収などで会社の形が変わったのかは区別できません。",
    ],
    title: "5期の売上成長で見る業界の伸びと縮み",
    subtitle: "5期分の売上高がそろった会社について、伸びの中央値を業界ごとに並べ、大きく伸びた会社と縮んだ会社を見ます。",
    body,
    relatedCompanies: [...bigTop.slice(0, 4).map((x) => x.company.id), ...bigBottom.slice(0, 2).map((x) => x.company.id)],
    relatedIndustries: ["entertainment", "finance", "it", "media", "chemicals"],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT,
    updatedAt: UPDATED_AT_JCE280,
  };
}

function employeesArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const withEmp = companies
    .map((c) => ({ company: c, latest: latestRecord(c) }))
    .filter(
      (x): x is { company: Company; latest: NonNullable<ReturnType<typeof latestRecord>> } =>
        x.latest !== undefined && x.latest.employees !== null,
    );
  const total = data.totals.employees;
  const overallMedian = median(withEmp.map((x) => x.latest.employees!))!;
  const over10000 = withEmp.filter((x) => x.latest.employees! >= 10000).length;
  const under100 = withEmp.filter((x) => x.latest.employees! < 100).length;

  const totalRows = [...data.industries].sort((a, b) => b.employees.total - a.employees.total);
  const top3Share = totalRows.slice(0, 3).reduce((acc, i) => acc + i.employees.total, 0) / total;
  const telecom = data.industries.find((i) => i.id === "telecommunications")!;
  const ntt = withEmp.find((x) => x.company.id === "ntt")!;
  const nttShare = ntt.latest.employees! / telecom.employees.total;

  const medianRows = data.industries
    .map((i) => {
      const values = withEmp.filter((x) => primaryIndustryId(x.company) === i.id).map((x) => x.latest.employees!);
      return { industry: i, median: median(values), n: values.length };
    })
    .filter((x): x is { industry: (typeof data.industries)[number]; median: number; n: number } => x.median !== null && x.n >= 10)
    .sort((a, b) => b.median - a.median);
  const topMedian = medianRows[0]!;
  const bottomMedian = medianRows.at(-1)!;

  const topCompanies = [...withEmp].sort((a, b) => b.latest.employees! - a.latest.employees!).slice(0, 10);

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `掲載企業${count(companies.length)}のうち、最新期の従業員数を印字したのは${count(withEmp.length)}で、その人数を合計すると${people(total)}になります。ここでの従業員数は、有価証券報告書の「主要な経営指標等の推移」に印字された人数で、連結財務諸表を作る会社ではグループ全体の人数です。各社のページにある「従業員の状況」（提出会社だけの人数）とは数え方が違うため、混ぜずにこちらだけを使います。会社の規模の中央値は${people(overallMedian)}でした。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：従業員の合計" },
    {
      type: "data-table",
      title: "業界別の従業員数（合計）",
      columns: ["従業員数の合計", "対象"],
      rows: totalRows.map((i) => ({
        label: INDUSTRY_LABELS[i.id].name,
        href: `/features/employees-by-industry/rankings/${i.id}`,
        values: [people(i.employees.total), count(i.employees.companies)],
        bar: i.employees.total,
      })),
      note: "従業員数は各社の有価証券報告書「主要な経営指標等の推移」の印字どおりで、合計はその単純な足し算です（計算値は合計と割合だけです）。最新期に人数を印字していない会社は対象に含みません。",
    },
    {
      type: "paragraph",
      text: `もっとも多いのは[[industry:automotive|自動車]]で、[[industry:electronics|電機・エレクトロニクス]]、[[industry:chemicals|化学]]が続きます。この3業界で全体の${pct1(top3Share)}を占めます。顔ぶれは、部品メーカーまで含めた製造業の裾野の広さを映したものです。一方、[[industry:telecommunications|通信]]は${count(telecom.companies)}しかないのに${people(telecom.employees.total)}と上位に入ります。そのうち[[company:ntt|NTT]]1社が${people(ntt.latest.employees!)}で、業界の${pct1(nttShare)}です。会社の少ない業界では、1社の大きさがそのまま業界の姿になります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社の大きさで見る：中央値の地図" },
    {
      type: "data-table",
      title: "業界別の従業員数（中央値）",
      columns: ["従業員数の中央値（計算値）", "対象"],
      rows: medianRows.map((x) => ({
        label: INDUSTRY_LABELS[x.industry.id].name,
        href: `/features/employees-by-industry/rankings/${x.industry.id}`,
        values: [people(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：最新期の従業員数を会社ごとに取り、業界の中央値を取ったもの。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `合計ではなく中央値で見ると、[[industry:automotive|自動車]]（${people(topMedian.median)}）がここでも首位で、大企業が集まる業界であることがわかります。対照的なのは[[industry:it|IT・ソフトウェア]]で、会社数は全業界でもっとも多いのに中央値は小さく、小さな会社が多い業界です。もっとも小さいのは[[industry:real-estate|不動産]]（${people(bottomMedian.median)}）で、資産を持って回す事業は少ない人数で成り立ちます。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：10万人を超える会社" },
    {
      type: "data-table",
      title: "従業員数の多い会社",
      columns: ["従業員数", "対象期"],
      rows: topCompanies.map((x) => ({
        label: x.company.name,
        href: `/companies/${x.company.id}`,
        values: [people(x.latest.employees!), x.latest.fiscalYear],
        bar: x.latest.employees!,
      })),
      note: "従業員数は各社の有価証券報告書「主要な経営指標等の推移」の印字どおりで、計算値ではありません。並びはその人数によるものです。",
    },
    {
      type: "paragraph",
      text: `規模の幅も見えてきます。従業員が1万人以上の会社は${count(over10000)}ある一方で、100人未満の会社も${count(under100)}あります。「上場企業」という同じ枠の中に、数十万人のグループと、数十人の会社が並んでいます。`,
      sourceIds: ["edinet"],
    },
  ];

  return {
    id: "employees-by-industry",
    scope: { period: { ja: "各社の最新期（会社により決算期が異なります）", en: "Each company's latest period (fiscal year-ends vary)" }, coverage: { ja: count(withEmp.length), en: countEn(withEmp.length) } },
    topic: "雇用",
    keyFigures: [
      { value: people(total), label: `掲載企業の従業員数の合計` },
      { value: pct1(top3Share), label: "上位3業界が占める割合" },
      { value: people(overallMedian), label: "1社あたりの従業員数の中央値" },
    ],
    takeaways: [
      `従業員の合計が最も多い業界は[[industry:${totalRows[0]!.id}|${INDUSTRY_LABELS[totalRows[0]!.id].name}]]。`,
      `1社あたりの中央値で最も大きいのは[[industry:${topMedian.industry.id}|${INDUSTRY_LABELS[topMedian.industry.id].name}]]の${people(topMedian.median)}。`,
      `従業員数が最も多い会社は[[company:${topCompanies[0]!.company.id}|${topCompanies[0]!.company.name}]]の${people(topCompanies[0]!.latest.employees!)}。`,
    ],
    title: "従業員の人数から見る業界地図",
    subtitle: "最新期の従業員数を業界ごとに合計し、会社の規模の中央値と並べた地図です。合計の大きさと、典型的な会社の大きさは、別の姿を見せます。",
    body,
    relatedCompanies: topCompanies.slice(0, 6).map((x) => x.company.id),
    relatedIndustries: ["automotive", "electronics", "chemicals", "transportation", "telecommunications", "it", "real-estate"],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function dividendsArticle(companies: Company[]): Feature {
  const withDiv = companies.filter((c) => c.shareFacts && c.shareFacts.dividendPerShare !== null);
  const paying = withDiv.filter((c) => c.shareFacts!.dividendPerShare! > 0);
  const zero = withDiv
    .filter((c) => c.shareFacts!.dividendPerShare! === 0)
    .sort((a, b) => a.id.localeCompare(b.id));
  const noFigure = companies.length - withDiv.length;
  const share = paying.length / withDiv.length;
  const medianDiv = median(paying.map((c) => c.shareFacts!.dividendPerShare!))!;

  const industryRows = [...new Set(withDiv.map((c) => primaryIndustryId(c)).filter((v): v is NonNullable<typeof v> => v !== null))]
    .map((id) => {
      const cs = withDiv.filter((c) => primaryIndustryId(c) === id);
      const pay = cs.filter((c) => c.shareFacts!.dividendPerShare! > 0).length;
      return { id, n: cs.length, pay, share: pay / cs.length };
    })
    .filter((x) => x.n >= 10)
    .sort((a, b) => b.share - a.share || b.n - a.n);
  const bottomRow = industryRows.at(-1)!;

  const bands: { label: string; test: (v: number) => boolean }[] = [
    { label: "10円未満", test: (v) => v < 10 },
    { label: "10円以上50円未満", test: (v) => v >= 10 && v < 50 },
    { label: "50円以上100円未満", test: (v) => v >= 50 && v < 100 },
    { label: "100円以上", test: (v) => v >= 100 },
  ];
  const bandRows = bands.map((b) => {
    const n = paying.filter((c) => b.test(c.shareFacts!.dividendPerShare!)).length;
    return { label: b.label, n, share: n / paying.length };
  });

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「主要な経営指標等の推移」には、1株当たり配当額が印字されています（提出会社の金額）。掲載企業のうち、この金額が読み取れたのは${count(withDiv.length)}でした。そのうち配当額が0円でなかった会社は${count(paying.length)}で、割合は${pct1(share)}です。残りの${count(noFigure)}は、この表から配当額が読み取れなかった会社で、配当を出していないとは限りません。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：配当を出す会社の割合" },
    {
      type: "data-table",
      title: "業界別の配当を出す会社の割合",
      columns: ["割合（計算値）", "配当を出す会社", "対象"],
      rows: industryRows.map((x) => ({
        label: INDUSTRY_LABELS[x.id].name,
        href: `/features/how-many-companies-pay-dividends/rankings/${x.id}`,
        values: [pct1(x.share), count(x.pay), count(x.n)],
        bar: x.share,
      })),
      note: "割合は計算値：1株当たり配当額が0円でない会社 ÷ 配当額が印字された会社。金額そのものは各社の有価証券報告書「主要な経営指標等の推移」の印字どおりです。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `業界ごとの差はほとんどありません。もっとも低い[[industry:human-resources|人材サービス]]でも${pct1(bottomRow.share)}で、並べた全業界が98%を超えています。「配当を出すかどうか」は、業界の色を分けるものではなく、上場企業にほぼ共通する前提に近いことがわかります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "0円だった7社" },
    {
      type: "data-table",
      title: "1株当たり配当額が0円と印字された会社",
      columns: ["1株当たり配当額", "対象期"],
      rows: zero.map((c) => ({
        label: c.name,
        href: `/companies/${c.id}`,
        values: [yen(0), c.shareFacts!.fiscalYear],
      })),
      note: "1株当たり配当額は各社の有価証券報告書「主要な経営指標等の推移」の印字どおりで、計算値ではありません。",
    },
    {
      type: "paragraph",
      text: `0円と印字されたのは${count(zero.length)}だけでした。顔ぶれは塗料、機械、食品、教育などに散らばっていて、特定の業界に固まったものではありません。配当額が読み取れた会社の中では、0円のほうが例外です。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: `金額の分布：中央値は${yen(medianDiv)}` },
    {
      type: "data-table",
      title: "1株当たり配当額の分布（配当を出す会社）",
      columns: ["割合（計算値）", "会社数"],
      rows: bandRows.map((b) => ({ label: b.label, values: [pct1(b.share), count(b.n)], bar: b.share })),
      note: "金額は各社の有価証券報告書の印字どおり。会社数と割合は、その金額の幅に入る会社を数えた計算値です。",
    },
    {
      type: "paragraph",
      text: `配当を出す会社の1株当たり配当額の中央値は${yen(medianDiv)}でした。ただし、この金額は株式分割の経緯や発行済株式数の違いで大きく変わるため、金額の大小を会社どうしで比べても、株主への戻し方の手厚さは測れません。株価から求める配当利回りは、このサイトでは株価を扱わないため出しません。金額そのものは、各社の企業ページに、発行済株式総数と並べて印字どおりに載せています。`,
      sourceIds: ["edinet"],
    },
  ];

  return {
    id: "how-many-companies-pay-dividends",
    scope: { period: { ja: "1株当たり配当額の対象期（会社により異なります）", en: "Period of each company's dividend per share (varies by company)" }, coverage: { ja: count(withDiv.length), en: countEn(withDiv.length) } },
    topic: "配当",
    keyFigures: [
      { value: pct1(share), label: `配当を出す会社の割合（対象${count(withDiv.length)}）` },
      { value: yen(medianDiv), label: "1株当たり配当額の中央値（配当を出す会社）" },
      { value: count(zero.length), label: "1株当たり配当額が0円の会社" },
    ],
    takeaways: [
      `1株当たり配当額が印字された${count(withDiv.length)}のうち、${pct1(share)}が配当を出しています。`,
      `配当を出す会社の割合が最も低い業界は[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]の${pct1(bottomRow.share)}。`,
      "配当額は提出会社の印字値で、株価に対する利回りなどは計算していません。",
    ],
    title: "配当を出す会社はどれくらいあるか",
    subtitle: "有価証券報告書に印字された1株当たり配当額を数えると、「出すかどうか」よりも「0円が例外」という姿が見えてきます。",
    body,
    relatedCompanies: zero.map((c) => c.id),
    relatedIndustries: ["finance", "trading", "retail", "human-resources", "energy", "construction"],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function revenuePerEmployeeArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const withRpe = companies
    .map((c) => ({ company: c, latest: latestRecord(c) }))
    .filter(
      (x): x is { company: Company; latest: NonNullable<ReturnType<typeof latestRecord>> } =>
        x.latest !== undefined && x.latest.revenue !== null && x.latest.employees !== null && x.latest.employees > 0,
    )
    .map((x) => ({ company: x.company, value: x.latest.revenue! / x.latest.employees! }));
  const overallMedian = median(withRpe.map((x) => x.value))!;
  const ratioOfSums = data.reference.revenuePerEmployee!;

  const industryRows = data.industries
    .map((i) => {
      const values = withRpe.filter((x) => primaryIndustryId(x.company) === i.id).map((x) => x.value);
      return { industry: i, median: median(values), n: values.length };
    })
    .filter((x): x is { industry: (typeof data.industries)[number]; median: number; n: number } => x.median !== null && x.n >= 10)
    .sort((a, b) => b.median - a.median);
  const topRow = industryRows[0]!;
  const bottomRow = industryRows.at(-1)!;
  const gap = topRow.median / bottomRow.median;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `各社について、同じ期の売上高と従業員数から「売上高 ÷ 従業員数」（計算値）を求めました。両方がそろった${count(withRpe.length)}の中央値は${manYen0(overallMedian)}です。一方、全社の売上高の合計を従業員数の合計で割ると${manYen0(ratioOfSums)}になり、中央値より大きくなります。売上の大きな会社に引っ張られる合計ベースと、典型的な会社を見る中央値とで、姿が変わります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：1人あたり売上高の中央値" },
    {
      type: "data-table",
      title: "業界別の従業員1人あたり売上高（中央値）",
      columns: ["1人あたり売上高の中央値（計算値）", "対象"],
      rows: industryRows.map((x) => ({
        label: INDUSTRY_LABELS[x.industry.id].name,
        href: `/features/revenue-per-employee-by-industry/rankings/${x.industry.id}`,
        values: [manYen0(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：最新期の売上高 ÷ 従業員数を会社ごとに求め、業界の中央値を取ったもの。売上高と従業員数は有価証券報告書「主要な経営指標等の推移」の印字値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `上位は[[industry:trading|商社]]（${manYen0(topRow.median)}）、[[industry:energy|エネルギー]]、[[industry:real-estate|不動産]]で、下位は[[industry:it|IT・ソフトウェア]]と[[industry:human-resources|人材サービス]]（${manYen0(bottomRow.median)}）です。首位と最下位の差は${times2(gap)}あります。商社のように商品の取扱高がそのまま売上になる事業や、装置と資産で回す事業では、人数の割に売上が大きくなります。反対に、人の労働そのものを提供する事業では、売上は人数にほぼ比例して増えるため、1人あたりは小さくなります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "読むときの注意：範囲の混ざりと、効率ではないこと" },
    {
      type: "paragraph",
      text: "各社の数字は、その会社の報告書が印字した同じ期の売上高と従業員数です。連結財務諸表を作る会社は連結の数字、作らない会社は単体の数字で、区分は会社によって異なります。子会社に工場や店舗を持つかどうかで、同じ事業でも数字の範囲が変わるため、業界をまたいだ比較には、この混ざりがついて回ります。",
    },
    {
      type: "paragraph",
      text: "もう一つ、この数字は効率の順位ではありません。売上を人数で割ったものは、事業の形の違い——何を売り、どんな資産と人で回しているか——を映す数字です。業界ページの「数字」でも、合計ベースの従業員1人あたり売上高を計算値として表示しています。中央値と合計ベースの両方から読むのが、この特集の使い方です。",
    },
  ];

  return {
    id: "revenue-per-employee-by-industry",
    scope: { period: { ja: "各社の最新期（売上高と従業員数は同じ期）", en: "Each company's latest period (revenue and employees from the same period)" }, coverage: { ja: count(withRpe.length), en: countEn(withRpe.length) } },
    topic: "生産性",
    keyFigures: [
      { value: manYen0(overallMedian), label: `従業員1人あたり売上高の中央値（対象${count(withRpe.length)}）` },
      { value: times2(gap), label: "最も高い業界と低い業界の中央値の差" },
      { value: manYen0(topRow.median), label: `最も高い業界：${INDUSTRY_LABELS[topRow.industry.id].name}` },
    ],
    takeaways: [
      `業界の中央値は[[industry:${topRow.industry.id}|${INDUSTRY_LABELS[topRow.industry.id].name}]]が最も高く、[[industry:${bottomRow.industry.id}|${INDUSTRY_LABELS[bottomRow.industry.id].name}]]が最も低い（差は${times2(gap)}）。`,
      "差は効率の良し悪しではなく、仕入れの大きさや人の働き方といった事業の形の違いを表します。",
    ],
    title: "従業員1人あたり売上高の業界差",
    subtitle: `同じ期の売上高と従業員数から計算すると、業界の中央値の差は${times2(gap)}あります。効率ではなく、事業の形の違いとして読みます。`,
    body,
    relatedCompanies: [],
    relatedIndustries: ["trading", "energy", "real-estate", "retail", "it", "human-resources"],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function equityRatioArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const withEq = companies
    .map((c) => ({ company: c, latest: latestRecord(c) }))
    .filter(
      (x): x is { company: Company; latest: NonNullable<ReturnType<typeof latestRecord>> } =>
        x.latest !== undefined && x.latest.netAssets !== null && x.latest.totalAssets !== null && x.latest.totalAssets > 0,
    )
    .map((x) => ({ ...x, ratio: x.latest.netAssets! / x.latest.totalAssets! }));
  const overallMedian = median(withEq.map((x) => x.ratio))!;
  const weighted = data.reference.equityRatio!;
  const over70 = withEq.filter((x) => x.ratio >= 0.7).length;
  const under30 = withEq.filter((x) => x.ratio >= 0 && x.ratio < 0.3).length;
  const negative = withEq.filter((x) => x.ratio < 0).sort((a, b) => a.ratio - b.ratio);

  const industryRows = data.industries
    .map((i) => {
      const values = withEq.filter((x) => primaryIndustryId(x.company) === i.id).map((x) => x.ratio);
      return { industry: i, median: median(values), n: values.length };
    })
    .filter(
      (x): x is { industry: (typeof data.industries)[number]; median: number; n: number } =>
        x.median !== null && x.n >= 10,
    )
    .sort((a, b) => b.median - a.median);
  const topRow = industryRows[0]!;
  const bottomRow = industryRows.at(-1)!;

  const bands: { label: string; test: (v: number) => boolean }[] = [
    { label: "マイナス", test: (v) => v < 0 },
    { label: "0%以上30%未満", test: (v) => v >= 0 && v < 0.3 },
    { label: "30%以上50%未満", test: (v) => v >= 0.3 && v < 0.5 },
    { label: "50%以上70%未満", test: (v) => v >= 0.5 && v < 0.7 },
    { label: "70%以上", test: (v) => v >= 0.7 },
  ];
  const bandRows = bands.map((b) => {
    const n = withEq.filter((x) => b.test(x.ratio)).length;
    return { label: b.label, n, share: n / withEq.length };
  });

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「主要な経営指標等の推移」には、総資産額と純資産額が印字されています。最新期に両方がそろったのは掲載企業${count(companies.length)}のうち${count(withEq.length)}で、各社について「純資産額 ÷ 総資産額」（計算値、このサイトで自己資本比率と呼ぶ割合）を求めると、中央値は${pct1(overallMedian)}でした。全社の純資産の合計を総資産の合計で割ると${pct1(weighted)}になります。大きな会社の資産に引っ張られる合計ベースと、典型的な会社を見る中央値とで、姿が変わります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：自己資本比率の中央値" },
    {
      type: "data-table",
      title: "業界別の自己資本比率（中央値）",
      columns: ["自己資本比率の中央値（計算値）", "対象"],
      rows: industryRows.map((x) => ({
        label: INDUSTRY_LABELS[x.industry.id].name,
        href: `/features/equity-ratio-by-industry/rankings/${x.industry.id}`,
        values: [pct1(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：最新期の純資産額 ÷ 総資産額を会社ごとに求め、業界の中央値を取ったもの。純資産額と総資産額は有価証券報告書の印字値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `中央値がもっとも高いのは[[industry:${topRow.industry.id}|${INDUSTRY_LABELS[topRow.industry.id].name}]]（${pct1(topRow.median)}）で、もっとも低いのは[[industry:${bottomRow.industry.id}|${INDUSTRY_LABELS[bottomRow.industry.id].name}]]（${pct1(bottomRow.median)}）でした。預金や借入金で大きな資産を回す事業では、資産に対する純資産の割合は低くなります。反対に、大きな設備や借入を持たずに事業を回す会社では高くなります。水準の違いは、まず事業の形の違いとして表れます。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "分布で見る：厚い会社と薄い会社" },
    {
      type: "data-table",
      title: "自己資本比率の分布",
      columns: ["割合（計算値）", "会社数"],
      rows: bandRows.map((b) => ({ label: b.label, values: [pct1(b.share), count(b.n)], bar: b.share })),
      note: "比率そのものは各社の印字値から求めた計算値です。会社数と割合は、その幅に入る会社を数えた計算値です。",
    },
    {
      type: "paragraph",
      text: `70%以上が${count(over70)}（${pct1(over70 / withEq.length)}）ある一方で、30%未満も${count(under30)}あります。同じ「上場企業」という枠の中でも、資産の持ち方と、その裏付けになる純資産の厚みは、会社ごとに大きく違います。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: `自己資本比率がマイナスだった${count(negative.length)}` },
    {
      type: "data-table",
      title: "自己資本比率がマイナスの会社",
      columns: ["自己資本比率（計算値）", "対象期"],
      rows: negative.map((x) => ({
        label: x.company.name,
        href: `/companies/${x.company.id}`,
        values: [pct1(x.ratio), x.latest.fiscalYear],
      })),
      note: "計算値：最新期の純資産額 ÷ 総資産額。純資産額と総資産額は各社の有価証券報告書の印字値です。",
    },
    {
      type: "paragraph",
      text: "自己資本比率がマイナスということは、純資産がマイナス、つまり負債が資産を上回る状態（債務超過）を、その期の報告書が印字しているということです。理由は会社ごとに違うため、この特集では並べるだけにします。各社の企業ページに5期分の総資産と純資産が印字どおりに載っているので、1期だけの姿か、続いている状態かは、そこで確かめられます。",
    },
    {
      type: "paragraph",
      text: "この比率は財務の良し悪しの順位ではありません。借入を使って事業を回す会社では低い水準が通常の姿であり、高いことがそのまま安全を意味するわけでもありません。業界ページでも自己資本比率を表示していますが、あちらは合計ベース（純資産の合計 ÷ 総資産の合計）です。この特集の中央値と並べて読むと、大きな会社の影響を除いた姿が見えます。",
    },
  ];

  return {
    id: "equity-ratio-by-industry",
    scope: { period: { ja: "各社の最新期（会社により決算期が異なります）", en: "Each company's latest period (fiscal year-ends vary)" }, coverage: { ja: count(withEq.length), en: countEn(withEq.length) } },
    topic: "自己資本",
    keyFigures: [
      { value: pct1(overallMedian), label: `自己資本比率の中央値（対象${count(withEq.length)}）` },
      { value: count(over70), label: "自己資本比率が70%以上の会社" },
      { value: count(negative.length), label: "自己資本比率がマイナスの会社" },
    ],
    takeaways: [
      `自己資本比率の中央値は${pct1(overallMedian)}、全社の合計ベースでは${pct1(weighted)}。`,
      `業界の中央値で最も高いのは[[industry:${topRow.industry.id}|${INDUSTRY_LABELS[topRow.industry.id].name}]]の${pct1(topRow.median)}、最も低いのは[[industry:${bottomRow.industry.id}|${INDUSTRY_LABELS[bottomRow.industry.id].name}]]の${pct1(bottomRow.median)}。`,
      `マイナス（純資産がマイナス）の会社は${count(negative.length)}だけでした。`,
    ],
    title: "自己資本比率から見る財務の厚み",
    subtitle: "最新期の純資産と総資産から計算した自己資本比率を、業界の中央値と分布で並べます。水準は財務の順位ではなく、事業の形の違いとして読みます。",
    body,
    relatedCompanies: negative.map((x) => x.company.id),
    relatedIndustries: [topRow.industry.id, bottomRow.industry.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE159,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function netMarginArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const withNI = companies
    .map((c) => ({ company: c, latest: latestRecord(c) }))
    .filter(
      (x): x is { company: Company; latest: NonNullable<ReturnType<typeof latestRecord>> } =>
        x.latest !== undefined && x.latest.netIncome !== null,
    );
  const loss = withNI.filter((x) => x.latest.netIncome! < 0);
  const lossShare = loss.length / withNI.length;
  const withMargin = withNI
    .filter((x) => x.latest.revenue !== null && x.latest.revenue > 0)
    .map((x) => ({ ...x, margin: x.latest.netIncome! / x.latest.revenue! }));
  const overallMedianMargin = median(withMargin.map((x) => x.margin))!;

  const lossRows = data.industries
    .map((i) => {
      const cs = withNI.filter((x) => primaryIndustryId(x.company) === i.id);
      const l = cs.filter((x) => x.latest.netIncome! < 0).length;
      return { industry: i, n: cs.length, loss: l, share: cs.length > 0 ? l / cs.length : 0 };
    })
    .filter((x) => x.n >= 10)
    .sort((a, b) => b.share - a.share || b.n - a.n);
  const topLoss = lossRows[0]!;
  const bottomLoss = lossRows.at(-1)!;

  const marginRows = data.industries
    .map((i) => {
      const values = withMargin.filter((x) => primaryIndustryId(x.company) === i.id).map((x) => x.margin);
      return { industry: i, median: median(values), n: values.length };
    })
    .filter(
      (x): x is { industry: (typeof data.industries)[number]; median: number; n: number } =>
        x.median !== null && x.n >= 10,
    )
    .sort((a, b) => b.median - a.median);
  const topMargin = marginRows[0]!;
  const bottomMargin = marginRows.at(-1)!;

  const bands: { label: string; test: (v: number) => boolean }[] = [
    { label: "マイナス（赤字）", test: (v) => v < 0 },
    { label: "0%以上5%未満", test: (v) => v >= 0 && v < 0.05 },
    { label: "5%以上10%未満", test: (v) => v >= 0.05 && v < 0.1 },
    { label: "10%以上", test: (v) => v >= 0.1 },
  ];
  const bandRows = bands.map((b) => {
    const n = withMargin.filter((x) => b.test(x.margin)).length;
    return { label: b.label, n, share: n / withMargin.length };
  });

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「主要な経営指標等の推移」には、各期の純利益が印字されています。最新期の純利益が読み取れたのは掲載企業${count(companies.length)}のうち${count(withNI.length)}で、そのうち純利益がマイナス（最終赤字）だったのは${count(loss.length)}、割合は${pct1(lossShare)}でした。売上高もそろった${count(withMargin.length)}について「純利益 ÷ 売上高」（計算値、純利益率）を求めると、中央値は${pct1(overallMedianMargin)}です。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：赤字の割合" },
    {
      type: "data-table",
      title: "業界別の赤字の割合",
      columns: ["赤字の割合（計算値）", "赤字の会社", "対象"],
      rows: lossRows.map((x) => ({
        label: INDUSTRY_LABELS[x.industry.id].name,
        href: `/features/net-margin-and-loss-making/rankings/${x.industry.id}`,
        values: [pct1(x.share), count(x.loss), count(x.n)],
        bar: x.share,
      })),
      note: "割合は計算値：最新期の純利益がマイナスの会社 ÷ 純利益が印字された会社。純利益は各社の有価証券報告書の印字どおりです。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `もっとも高いのは[[industry:${topLoss.industry.id}|${INDUSTRY_LABELS[topLoss.industry.id].name}]]（${pct1(topLoss.share)}）で、もっとも低い[[industry:${bottomLoss.industry.id}|${INDUSTRY_LABELS[bottomLoss.industry.id].name}]]（${pct1(bottomLoss.share)}）とは大きな開きがあります。開発に費用が先行する事業や、1件の成否で利益が振れる事業では、赤字の会社が出やすくなります。反対に、積み上げ型の売上が利益を安定させる事業では、赤字は例外に近くなります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "純利益率の中央値" },
    {
      type: "data-table",
      title: "業界別の純利益率（中央値）",
      columns: ["純利益率の中央値（計算値）", "対象"],
      rows: marginRows.map((x) => ({
        label: INDUSTRY_LABELS[x.industry.id].name,
        href: `/features/net-margin-and-loss-making/rankings/${x.industry.id}`,
        values: [pct1(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：最新期の純利益 ÷ 売上高を会社ごとに求め、業界の中央値を取ったもの。純利益と売上高は有価証券報告書の印字値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `中央値がもっとも高いのは[[industry:${topMargin.industry.id}|${INDUSTRY_LABELS[topMargin.industry.id].name}]]（${pct1(topMargin.median)}）で、もっとも低いのは[[industry:${bottomMargin.industry.id}|${INDUSTRY_LABELS[bottomMargin.industry.id].name}]]（${pct1(bottomMargin.median)}）でした。赤字の割合と純利益率の中央値は、同じ業界でも違う顔を見せます。赤字の会社が混ざっても中央値が保たれる業界と、全体が薄く広がる業界とでは、利益の出方が違います。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "分布で見る：利益の厚み" },
    {
      type: "data-table",
      title: "純利益率の分布",
      columns: ["割合（計算値）", "会社数"],
      rows: bandRows.map((b) => ({ label: b.label, values: [pct1(b.share), count(b.n)], bar: b.share })),
      note: "純利益率は各社の印字値から求めた計算値です。会社数と割合は、その幅に入る会社を数えた計算値です。",
    },
    {
      type: "paragraph",
      text: "純利益は、本業の利益に特別利益・特別損失と税金費用を加えた後の数字です。資産の売却や減損、税効果のような、その期だけの出来事で大きく振れることがあります。この特集が見ているのは最新1期の姿で、赤字かどうかは、その年の出来事の結果でもあります。黒字・赤字は会社の良し悪しの判定ではありません。5期分の純利益は各社の企業ページに印字どおりに載っています。",
    },
  ];

  return {
    id: "net-margin-and-loss-making",
    scope: { period: { ja: "各社の最新期（会社により決算期が異なります）", en: "Each company's latest period (fiscal year-ends vary)" }, coverage: { ja: `純利益が分かる${count(withNI.length)}`, en: `Companies with known net income: ${countEn(withNI.length)}` } },
    topic: "利益",
    keyFigures: [
      { value: pct1(lossShare), label: `最終赤字の会社の割合（対象${count(withNI.length)}）` },
      { value: count(loss.length), label: "最終赤字の会社" },
      { value: pct1(overallMedianMargin), label: "純利益率の中央値" },
    ],
    takeaways: [
      `最新期が最終赤字の会社は${count(withNI.length)}のうち${count(loss.length)}（${pct1(lossShare)}）。`,
      `赤字の割合が最も高い業界は[[industry:${topLoss.industry.id}|${INDUSTRY_LABELS[topLoss.industry.id].name}]]の${pct1(topLoss.share)}、最も低いのは[[industry:${bottomLoss.industry.id}|${INDUSTRY_LABELS[bottomLoss.industry.id].name}]]の${pct1(bottomLoss.share)}。`,
      `純利益率の中央値は${pct1(overallMedianMargin)}。純利益はその期だけの出来事でも振れるため、1期の姿として読む数字です。`,
    ],
    title: "赤字の会社はどれくらいあるか",
    subtitle: "最新期の純利益を数えると、赤字は1割ほどでした。業界ごとの赤字の割合と、純利益率の中央値を並べます。",
    body,
    relatedCompanies: [],
    relatedIndustries: [...new Set([topLoss.industry.id, bottomLoss.industry.id, topMargin.industry.id])],
    relatedTerms: ["annual-securities-report", "net-income-attributable-to-owners-of-parent"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE159,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function tenureArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const tenures = companies.map((c) => c.workforce?.averageTenureYears ?? null).filter((v): v is number => v !== null);
  const overall = median(tenures)!;
  const years1 = (v: number) => `${v.toFixed(1)}年`;

  const rows = data.industries
    .map((i) => {
      const values = companies
        .filter((c) => primaryIndustryId(c) === i.id)
        .map((c) => c.workforce?.averageTenureYears ?? null)
        .filter((v): v is number => v !== null);
      return { industry: i, median: median(values), n: values.length };
    })
    .filter(
      (x): x is { industry: (typeof data.industries)[number]; median: number; n: number } =>
        x.median !== null && x.n >= 10,
    )
    .sort((a, b) => b.median - a.median);
  const topRow = rows[0]!;
  const bottomRow = rows.at(-1)!;
  const gap = topRow.median / bottomRow.median;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「従業員の状況」には、提出会社（単体）の平均勤続年数が印字されています。掲載企業${count(companies.length)}のうち${count(tenures.length)}がこの年数を載せており、全体の中央値は${years1(overall)}でした。この特集では、対象が10社以上ある業界について、業界ごとの中央値を並べます。年数はすべて報告書の印字どおりで、計算値は中央値と倍率だけです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：勤続の中央値" },
    {
      type: "data-table",
      title: "業界別の平均勤続年数（中央値）",
      columns: ["平均勤続年数の中央値", "対象"],
      rows: rows.map((x) => ({
        label: INDUSTRY_LABELS[x.industry.id].name,
        href: `/features/average-tenure-by-industry/rankings/${x.industry.id}`,
        values: [years1(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "各社の年数は有価証券報告書「従業員の状況」の平均勤続年数（提出会社）の印字どおり。中央値とその算出は計算値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `上位は[[industry:${topRow.industry.id}|${INDUSTRY_LABELS[topRow.industry.id].name}]]（${years1(topRow.median)}）、下位は[[industry:${bottomRow.industry.id}|${INDUSTRY_LABELS[bottomRow.industry.id].name}]]（${years1(bottomRow.median)}）で、差は${times2(gap)}でした。平均勤続年数は、会社の年齢、採用の仕方（新卒中心か中途中心か）、人の入れ替わりの多さで決まります。長く同じ事業を続けてきた会社が多い業界が上に来て、若い会社や採用の流動が大きい業界が下に来る並びです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "読むときの注意：長さそのものは良し悪しではありません" },
    {
      type: "paragraph",
      text: "この年数は連結グループ全体ではなく、報告書を提出した会社単体の平均です。持株会社では、単体の従業員が経営層や専門職に限られるため、グループの姿とは違う平均になることがあります。また、勤続の長さは、長ければ良い・短ければ悪いという数字ではありません。成長して採用を増やしている会社では、若い年次の従業員が増えて平均は短くなります。",
    },
    {
      type: "paragraph",
      text: "各社の企業ページでは、平均勤続年数と並んで平均年間給与も印字どおりに載せています。給与の特集と並べて読むと、どんな人が、どれくらい長く働く会社なのかが見えてきます。",
    },
  ];

  return {
    id: "average-tenure-by-industry",
    scope: { period: { ja: "「従業員の状況」の対象期（会社により異なります）", en: "Period in each report's employee-status section (varies by company)" }, coverage: { ja: count(tenures.length), en: countEn(tenures.length) } },
    topic: "勤続",
    keyFigures: [
      { value: years1(overall), label: `平均勤続年数の中央値（対象${count(tenures.length)}）` },
      { value: years1(topRow.median), label: `最も長い業界の中央値（${INDUSTRY_LABELS[topRow.industry.id].name}）` },
      { value: times2(gap), label: "最も長い業界と最も短い業界の差" },
    ],
    takeaways: [
      `平均勤続年数の中央値は${years1(overall)}。`,
      `業界の中央値で最も長いのは[[industry:${topRow.industry.id}|${INDUSTRY_LABELS[topRow.industry.id].name}]]の${years1(topRow.median)}、最も短いのは[[industry:${bottomRow.industry.id}|${INDUSTRY_LABELS[bottomRow.industry.id].name}]]の${years1(bottomRow.median)}で、差は${times2(gap)}。`,
      "勤続年数は提出会社の印字値で、長さそのものは良し悪しを示しません。",
    ],
    title: "平均勤続年数の業界地図",
    subtitle: "有価証券報告書に印字された提出会社の平均勤続年数を、業界ごとに中央値で並べた地図です。会社の年齢や採用の仕方と合わせて読みます。",
    body,
    relatedCompanies: [],
    relatedIndustries: [topRow.industry.id, bottomRow.industry.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE159,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function segmentConcentrationArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const withSeg = companies
    .map((c) => ({ company: c, segmentRevenue: c.segmentRevenue }))
    .filter(
      (x): x is { company: Company; segmentRevenue: NonNullable<Company["segmentRevenue"]> } =>
        x.segmentRevenue !== undefined && x.segmentRevenue.items.length >= 2,
    )
    .map((x) => {
      const total = x.segmentRevenue.items.reduce((acc, i) => acc + i.amount, 0);
      const max = Math.max(...x.segmentRevenue.items.map((i) => i.amount));
      return { company: x.company, total, share: total > 0 ? max / total : null, segments: x.segmentRevenue.items.length, fiscalYear: x.segmentRevenue.fiscalYear };
    })
    .filter((x): x is { company: Company; total: number; share: number; segments: number; fiscalYear: string } => x.share !== null);
  const overallMedian = median(withSeg.map((x) => x.share))!;
  const over90 = withSeg.filter((x) => x.share >= 0.9).length;
  const over50 = withSeg.filter((x) => x.share >= 0.5).length;

  const industryRows = data.industries
    .map((i) => {
      const values = withSeg.filter((x) => primaryIndustryId(x.company) === i.id).map((x) => x.share);
      return { industry: i, median: median(values), n: values.length };
    })
    .filter(
      (x): x is { industry: (typeof data.industries)[number]; median: number; n: number } =>
        x.median !== null && x.n >= 10,
    )
    .sort((a, b) => b.median - a.median);
  const topRow = industryRows[0]!;
  const bottomRow = industryRows.at(-1)!;

  const byName = (a: (typeof withSeg)[number], b: (typeof withSeg)[number]) => a.company.name.localeCompare(b.company.name, "ja");
  const concentrated = [...withSeg].sort((a, b) => b.share - a.share || byName(a, b)).slice(0, 10);
  const diversified = [...withSeg].sort((a, b) => a.share - b.share || byName(a, b)).slice(0, 10);

  const companyTable = (title: string, rows: typeof withSeg): FeatureBlock => ({
    type: "data-table",
    title,
    columns: ["最大の事業の割合（計算値）", "事業の数", "対象期"],
    rows: rows.map((x) => ({
      label: x.company.name,
      href: `/companies/${x.company.id}`,
      values: [pct1(x.share), `${x.segments}事業`, x.fiscalYear],
      bar: x.share,
    })),
    note: "計算値：事業別の売上高のうち最大のもの ÷ 事業別の売上高の合計。金額は各社の有価証券報告書「セグメント情報」の印字値（外部顧客への売上高）です。対象期はセグメント情報の対象となった事業年度です。",
  });

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「セグメント情報」には、事業ごとの売上高が印字されています。事業別の売上高が読み取れたのは掲載企業${count(companies.length)}のうち${count(withSeg.length)}で、各社について「最も大きな事業の売上高 ÷ 事業別の売上高の合計」（計算値）を求めると、中央値は${pct1(overallMedian)}でした。売上の9割以上が1つの事業という会社が${count(over90)}、半分以上が${count(over50)}あります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：集中の中央値" },
    {
      type: "data-table",
      title: "業界別の最大の事業の割合（中央値）",
      columns: ["最大の事業の割合の中央値（計算値）", "対象"],
      rows: industryRows.map((x) => ({
        label: INDUSTRY_LABELS[x.industry.id].name,
        href: `/features/segment-concentration/rankings/${x.industry.id}`,
        values: [pct1(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：事業別の売上高のうち最大のもの ÷ 合計を会社ごとに求め、業界の中央値を取ったもの。金額は有価証券報告書「セグメント情報」の印字値（外部顧客への売上高）です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `中央値がもっとも高いのは[[industry:${topRow.industry.id}|${INDUSTRY_LABELS[topRow.industry.id].name}]]（${pct1(topRow.median)}）で、もっとも低いのは[[industry:${bottomRow.industry.id}|${INDUSTRY_LABELS[bottomRow.industry.id].name}]]（${pct1(bottomRow.median)}）でした。割合が高い業界は、事業の柱が1本に定まった会社が多い顔ぶれです。低い業界では、複数の事業を組み合わせて売上を作る会社が多くなります。ただし、事業の分け方は各社の報告の単位で、似た事業でも会社によって分け方が違う点には注意が必要です。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：1つの事業に寄る会社、広げる会社" },
    companyTable("最も大きな事業の割合が高い会社", concentrated),
    companyTable("最も大きな事業の割合が低い会社", diversified),
    {
      type: "paragraph",
      text: "セグメント情報を載せていない会社は、この特集の対象ではありません。載せていないことは、事業が1つであることも、複数であることも意味しません（事業が1つの会社では、セグメント情報の記載自体が省略されることがあります）。割合は事業の集中の良し悪しではなく、会社の形を示す数字です。各社の企業ページでは、事業ごとの売上高とその割合を計算値として表示しています。",
    },
  ];

  return {
    id: "segment-concentration",
    scope: { period: { ja: "セグメント情報の対象事業年度（会社により異なります）", en: "Fiscal year of each company's segment information (varies by company)" }, coverage: { ja: count(withSeg.length), en: countEn(withSeg.length) } },
    topic: "事業構成",
    keyFigures: [
      { value: pct1(overallMedian), label: `最大の事業の売上割合の中央値（対象${count(withSeg.length)}）` },
      { value: count(over90), label: "売上の9割以上が1つの事業の会社" },
      { value: count(withSeg.length), label: "事業別の売上高を印字した会社" },
    ],
    takeaways: [
      `最大の事業の売上割合の中央値は${pct1(overallMedian)}。`,
      `業界の中央値で最も高いのは[[industry:${topRow.industry.id}|${INDUSTRY_LABELS[topRow.industry.id].name}]]の${pct1(topRow.median)}、最も低いのは[[industry:${bottomRow.industry.id}|${INDUSTRY_LABELS[bottomRow.industry.id].name}]]の${pct1(bottomRow.median)}。`,
      "セグメント情報を載せていない会社は対象に含めていません。載せていないことは事業の数を示しません。",
    ],
    title: "事業の集中と分散：最大の事業は売上のどれくらいか",
    subtitle: "事業別の売上高を印字した会社について、最も大きな事業が売上全体に占める割合を計算し、業界と会社で並べます。",
    body,
    relatedCompanies: [...concentrated.slice(0, 3).map((x) => x.company.id), ...diversified.slice(0, 3).map((x) => x.company.id)],
    relatedIndustries: [topRow.industry.id, bottomRow.industry.id],
    relatedTerms: ["segment", "annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE159,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function capexDepreciationArticle(companies: Company[]): Feature {
  const withCf = companies
    .map((c) => ({ company: c, cf: latestCashFlow(c) }))
    .filter((x): x is { company: Company; cf: NonNullable<ReturnType<typeof latestCashFlow>> } => x.cf !== null)
    .filter((x) => x.cf.depreciation > 0)
    .map((x) => ({ ...x, ratio: x.cf.capex / x.cf.depreciation }));
  const overallMedian = median(withCf.map((x) => x.ratio))!;
  const over1 = withCf.filter((x) => x.ratio >= 1).length;
  const weighted = withCf.reduce((acc, x) => acc + x.cf.capex, 0) / withCf.reduce((acc, x) => acc + x.cf.depreciation, 0);
  const ocfNegative = withCf.filter((x) => x.cf.operatingCashFlow < 0).length;
  const ocfPositive = withCf.filter((x) => x.cf.operatingCashFlow > 0);
  const capexOverOcf = ocfPositive.filter((x) => x.cf.capex > x.cf.operatingCashFlow).length;

  const industryRows = [...new Set(withCf.map((x) => primaryIndustryId(x.company)).filter((v): v is NonNullable<typeof v> => v !== null))]
    .map((id) => {
      const values = withCf.filter((x) => primaryIndustryId(x.company) === id).map((x) => x.ratio);
      return { id, median: median(values), n: values.length };
    })
    .filter((x): x is { id: NonNullable<ReturnType<typeof primaryIndustryId>>; median: number; n: number } => x.median !== null && x.n >= 10)
    .sort((a, b) => b.median - a.median);
  const topRow = industryRows[0]!;
  const bottomRow = industryRows.at(-1)!;

  const bands: { label: string; test: (v: number) => boolean }[] = [
    { label: "0.5倍未満", test: (v) => v < 0.5 },
    { label: "0.5倍以上1.0倍未満", test: (v) => v >= 0.5 && v < 1 },
    { label: "1.0倍以上2.0倍未満", test: (v) => v >= 1 && v < 2 },
    { label: "2.0倍以上", test: (v) => v >= 2 },
  ];
  const bandRows = bands.map((b) => {
    const n = withCf.filter((x) => b.test(x.ratio)).length;
    return { label: b.label, n, share: n / withCf.length };
  });

  const topCapex = [...withCf].sort((a, b) => b.cf.capex - a.cf.capex).slice(0, 10);

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書のキャッシュ・フロー計算書には、設備への支出（有形固定資産の取得による支出など）と、営業活動の内訳としての減価償却費が印字されています。最新期の計算書でこの2つと営業キャッシュ・フローの3つがそろったのは、掲載企業${count(companies.length)}のうち${count(withCf.length)}でした。各社について「固定資産の取得による支出の金額 ÷ 減価償却費」（計算値）を求めると、中央値は${times2(overallMedian)}で、1.00倍以上、つまりその期の設備への支出が減価償却費を上回った会社が${count(over1)}（${pct1(over1 / withCf.length)}）ありました。`,
      sourceIds: ["edinet"],
    },
    {
      type: "paragraph",
      text: "この2つの数字を並べる意味は、支出と費用のずれにあります。設備への支出は、出した年にそのまま費用になるのではなく、減価償却を通じて複数の年に分かれて費用になります。そのため、大きく投資をしている会社は、支出の大きさのわりにその期の費用（減価償却費）が小さく、利益が少なく見えることがあります。逆に、支出が減価償却費を下回る年が続けば、設備は少しずつ古くなっていきます。倍率は、その会社が「設備を増やしている局面か、維持の局面か」を読むための目安です。",
    },
    { type: "heading", text: "業界で見る：支出と償却の倍率の中央値" },
    {
      type: "data-table",
      title: "業界別の設備投資 ÷ 減価償却費（中央値）",
      columns: ["倍率の中央値（計算値）", "対象"],
      rows: industryRows.map((x) => ({
        label: INDUSTRY_LABELS[x.id].name,
        href: `/features/capital-investment-and-depreciation/rankings/${x.id}`,
        values: [times2(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：最新期の固定資産の取得による支出の金額（流出額の絶対値）÷ 減価償却費を会社ごとに求め、業界の中央値を取ったもの。金額は各社の有価証券報告書キャッシュ・フロー計算書の印字値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `中央値がもっとも高いのは[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]（${times2(topRow.median)}）で、[[industry:transportation|運輸]]、[[industry:food|食品]]、[[industry:semiconductors|半導体]]が続きます。大きな建物や車両、工場を持つ事業が上に来ます。もっとも低いのは[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]（${times2(bottomRow.median)}）で、設備そのものを持たずに人の働きで事業を回す業界では、支出も償却も小さくなります。全社の支出の合計を償却の合計で割ると${times2(weighted)}になり、中央値より高くなります。大きな設備投資をする少数の会社が、合計を引き上げています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "分布で見る：増やす会社と維持の会社" },
    {
      type: "data-table",
      title: "設備投資 ÷ 減価償却費の分布",
      columns: ["割合（計算値）", "会社数"],
      rows: bandRows.map((b) => ({ label: b.label, values: [pct1(b.share), count(b.n)], bar: b.share })),
      note: "倍率そのものは各社の印字値から求めた計算値です。会社数と割合は、その幅に入る会社を数えた計算値です。",
    },
    {
      type: "paragraph",
      text: `営業キャッシュ・フローとの関係も見ておきます。営業キャッシュ・フローがマイナスだった会社は${count(ocfNegative)}ありました。プラスだった${count(ocfPositive.length)}のうち、設備への支出が営業キャッシュ・フローを上回った会社は${count(capexOverOcf)}（${pct1(capexOverOcf / ocfPositive.length)}）です。その差は、借入や手元の現金、資産の売却などでまかなわれます。支出が本業の稼ぎを超えること自体は、投資の局面では珍しいことではありません。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：設備への支出が大きい会社" },
    {
      type: "data-table",
      title: "固定資産の取得による支出が大きい会社",
      columns: ["支出額", "減価償却費", "対象期"],
      rows: topCapex.map((x) => ({
        label: x.company.name,
        href: `/companies/${x.company.id}`,
        values: [oku(x.cf.capex), oku(x.cf.depreciation), x.cf.fiscalYear],
        bar: x.cf.capex,
      })),
      note: "支出額と減価償却費は各社の有価証券報告書キャッシュ・フロー計算書の印字値（支出は流出額の絶対値）で、計算値ではありません。取得支出の行の範囲は会社により異なり、有形固定資産のみの会社と、無形資産を含む会社があります。",
    },
    {
      type: "paragraph",
      text: "読むときの注意が2つあります。1つは、取得支出の行の範囲が会社によって違うことです。有形固定資産だけを数える会社と、有形・無形を合わせて数える会社があり、減価償却費の行にも無形資産の償却を含む会社があります。もう1つは、これは最新1期の姿だということです。大きな工場や建物への支出は数年に一度に偏るため、1期の倍率だけで会社の姿勢は決まりません。各社の企業ページと分析では、キャッシュ・フローの明細を印字どおりに確かめられます。",
    },
  ];

  return {
    id: "capital-investment-and-depreciation",
    scope: { period: { ja: "最新期のキャッシュ・フロー計算書", en: "Latest cash-flow statement of each company" }, coverage: { ja: count(withCf.length), en: countEn(withCf.length) } },
    topic: "設備投資",
    keyFigures: [
      { value: times2(overallMedian), label: `設備投資 ÷ 減価償却費の中央値（対象${count(withCf.length)}）` },
      { value: count(over1), label: "設備への支出が減価償却費を上回った会社" },
      { value: times2(weighted), label: "全社の合計ベースの倍率" },
    ],
    takeaways: [
      `設備投資 ÷ 減価償却費の中央値は${times2(overallMedian)}。1.00倍以上の会社が${count(over1)}（${pct1(over1 / withCf.length)}）ありました。`,
      `業界の中央値で最も高いのは[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]の${times2(topRow.median)}、最も低いのは[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]の${times2(bottomRow.median)}。`,
      "取得支出の行の範囲は会社により異なり、倍率は最新1期の姿です。",
    ],
    title: "設備投資と減価償却：投資と利益の関係",
    subtitle: "最新期のキャッシュ・フロー計算書から、固定資産への支出と減価償却費の倍率を計算しました。支出が償却を上回る会社は、設備を増やしている局面にあります。",
    body,
    relatedCompanies: topCapex.slice(0, 6).map((x) => x.company.id),
    relatedIndustries: [topRow.id, "transportation", "semiconductors", bottomRow.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_FEATURES_EXPANSION,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function researchAndDevelopmentArticle(companies: Company[]): Feature {
  const withRd = companies
    .map((c) => {
      const rd = c.researchAndDevelopment;
      if (!rd) return null;
      const record = c.financials.find((f) => f.periodEnd === rd.periodEnd && f.revenue !== null && f.revenue > 0);
      if (!record) return null;
      return { company: c, rd, revenue: record.revenue!, ratio: rd.amount / record.revenue! };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const overallMedian = median(withRd.map((x) => x.ratio))!;
  const over5 = withRd.filter((x) => x.ratio >= 0.05).length;
  const over10 = withRd.filter((x) => x.ratio >= 0.1).length;

  const industryRows = [...new Set(withRd.map((x) => primaryIndustryId(x.company)).filter((v): v is NonNullable<typeof v> => v !== null))]
    .map((id) => {
      const values = withRd.filter((x) => primaryIndustryId(x.company) === id).map((x) => x.ratio);
      return { id, median: median(values), n: values.length };
    })
    .filter((x): x is { id: NonNullable<ReturnType<typeof primaryIndustryId>>; median: number; n: number } => x.median !== null && x.n >= 10)
    .sort((a, b) => b.median - a.median);
  const topRow = industryRows[0]!;
  const bottomRow = industryRows.at(-1)!;

  const bands: { label: string; test: (v: number) => boolean }[] = [
    { label: "1%未満", test: (v) => v < 0.01 },
    { label: "1%以上3%未満", test: (v) => v >= 0.01 && v < 0.03 },
    { label: "3%以上5%未満", test: (v) => v >= 0.03 && v < 0.05 },
    { label: "5%以上10%未満", test: (v) => v >= 0.05 && v < 0.1 },
    { label: "10%以上", test: (v) => v >= 0.1 },
  ];
  const bandRows = bands.map((b) => {
    const n = withRd.filter((x) => b.test(x.ratio)).length;
    return { label: b.label, n, share: n / withRd.length };
  });

  const topRatio = withRd.filter((x) => x.revenue >= 1_000_000_000).sort((a, b) => b.ratio - a.ratio).slice(0, 10);
  const topAmount = [...withRd].sort((a, b) => b.rd.amount - a.rd.amount)[0]!;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書には、研究開発費の金額を印字した会社があります。「研究開発活動」の節に総額を載せる会社、販売費及び一般管理費の内訳として載せる会社、IFRSで当期に費用として認識した金額を注記する会社があり、この特集ではその印字された金額を使います。金額が読み取れ、同じ期の売上高とそろったのは掲載企業${count(companies.length)}のうち${count(withRd.length)}でした。各社について「研究開発費 ÷ 売上高」（計算値）を求めると、中央値は${pct1(overallMedian)}です。5%以上が${count(over5)}、10%以上が${count(over10)}ありました。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：研究開発費の割合の中央値" },
    {
      type: "data-table",
      title: "業界別の研究開発費 ÷ 売上高（中央値）",
      columns: ["割合の中央値（計算値）", "対象"],
      rows: industryRows.map((x) => ({
        label: INDUSTRY_LABELS[x.id].name,
        href: `/features/research-and-development-intensity/rankings/${x.id}`,
        values: [pct1(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：研究開発費 ÷ 同じ期の売上高を会社ごとに求め、業界の中央値を取ったもの。研究開発費と売上高は有価証券報告書の印字値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `もっとも高いのは[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]（${pct1(topRow.median)}）で、[[industry:semiconductors|半導体]]、[[industry:electronics|電機・エレクトロニクス]]が続きます。新薬や素材、装置のように、研究の成果そのものが商品になる業界が上に来ます。もっとも低いのは[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]（${pct1(bottomRow.median)}）でした。ただし、研究開発費を印字していない会社は対象に含まれません。載せていないことは、研究をしていないことを意味しません。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "分布で見る：割合の広がり" },
    {
      type: "data-table",
      title: "研究開発費 ÷ 売上高の分布",
      columns: ["割合（計算値）", "会社数"],
      rows: bandRows.map((b) => ({ label: b.label, values: [pct1(b.share), count(b.n)], bar: b.share })),
      note: "割合そのものは各社の印字値から求めた計算値です。会社数と割合は、その幅に入る会社を数えた計算値です。",
    },
    {
      type: "paragraph",
      text: `対象の半分近くは1%未満で、割合は一部の業界と会社に偏っています。金額そのものがもっとも大きいのは[[company:${topAmount.company.id}|${topAmount.company.name}]]の${oku(topAmount.rd.amount)}でした。割合の大きさと金額の大きさは別の姿で、売上の大きな会社では、割合が中ほどでも金額は巨額になります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：割合が高い会社" },
    {
      type: "data-table",
      title: "研究開発費の割合が高い会社（売上高10億円以上の会社）",
      columns: ["割合（計算値）", "研究開発費", "対象期"],
      rows: topRatio.map((x) => ({
        label: x.company.name,
        href: `/companies/${x.company.id}`,
        values: [pct1(x.ratio), oku(x.rd.amount), x.rd.fiscalYear],
        bar: x.ratio,
      })),
      note: "計算値：研究開発費 ÷ 同じ期の売上高。研究開発費と売上高は各社の有価証券報告書の印字値です。売上が小さいと割合が大きく振れるため、売上高10億円未満の会社は除いています。",
    },
    {
      type: "paragraph",
      text: "割合が高い会社の顔ぶれは、売上より先に研究費がかかる開発段階の会社と、研究そのものを商品にする会社に分かれます。割合は研究の成果や効率を測る数字ではありません。何に使われたかは、各社の報告書の「研究開発活動」の記述と合わせて読む必要があります。また、研究開発費の範囲は、会社が報告書のどこに金額を載せたかで少しずつ異なります。業界をまたいだ比較には、その違いが混ざる点に注意が必要です。",
    },
  ];

  return {
    id: "research-and-development-intensity",
    scope: { period: { ja: "研究開発費の対象期（同じ期の売上高と対応）", en: "Period of each company's R&D expense (matched with revenue of the same period)" }, coverage: { ja: count(withRd.length), en: countEn(withRd.length) } },
    topic: "研究開発",
    keyFigures: [
      { value: pct1(overallMedian), label: `研究開発費 ÷ 売上高の中央値（対象${count(withRd.length)}）` },
      { value: pct1(topRow.median), label: `最も高い業界の中央値：${INDUSTRY_LABELS[topRow.id].name}` },
      { value: count(over10), label: "割合が10%以上の会社" },
    ],
    takeaways: [
      `研究開発費 ÷ 売上高の中央値は${pct1(overallMedian)}。`,
      `業界の中央値で最も高いのは[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]の${pct1(topRow.median)}、最も低いのは[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]の${pct1(bottomRow.median)}。`,
      "研究開発費を印字していない会社は対象に含まれず、載せていないことは研究をしていないことを意味しません。",
    ],
    title: "研究開発費は売上のどれくらいか",
    subtitle: "有価証券報告書に研究開発費を印字した会社について、売上高に対する割合を計算し、業界の中央値と分布で並べます。",
    body,
    relatedCompanies: [...topRatio.slice(0, 5).map((x) => x.company.id), topAmount.company.id],
    relatedIndustries: [topRow.id, "semiconductors", "electronics", bottomRow.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_FEATURES_EXPANSION,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function employeeGrowthArticle(companies: Company[]): Feature {
  const withGrowth = companies
    .map((c) => {
      const records = [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
      if (records.length < 5) return null;
      const first = records.at(-5)!;
      const last = records.at(-1)!;
      if (first.employees === null || last.employees === null || first.employees <= 0) return null;
      const revGrowth =
        first.revenue !== null && last.revenue !== null && first.revenue > 0 && last.revenue > 0
          ? last.revenue / first.revenue
          : null;
      return { company: c, first, last, ratio: last.employees / first.employees, revGrowth };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const overallMedian = median(withGrowth.map((x) => x.ratio))!;
  const up = withGrowth.filter((x) => x.ratio > 1).length;
  const down = withGrowth.filter((x) => x.ratio < 1).length;
  const same = withGrowth.length - up - down;

  const both = withGrowth.filter((x) => x.revGrowth !== null);
  const revUpEmpUp = both.filter((x) => x.revGrowth! > 1 && x.ratio > 1).length;
  const revUpEmpNotUp = both.filter((x) => x.revGrowth! > 1 && x.ratio <= 1).length;
  const revNotUpEmpUp = both.filter((x) => x.revGrowth! <= 1 && x.ratio > 1).length;
  const revNotUpEmpNotUp = both.filter((x) => x.revGrowth! <= 1 && x.ratio <= 1).length;

  const industryRows = [...new Set(withGrowth.map((x) => primaryIndustryId(x.company)).filter((v): v is NonNullable<typeof v> => v !== null))]
    .map((id) => {
      const values = withGrowth.filter((x) => primaryIndustryId(x.company) === id).map((x) => x.ratio);
      return { id, median: median(values), n: values.length };
    })
    .filter((x): x is { id: NonNullable<ReturnType<typeof primaryIndustryId>>; median: number; n: number } => x.median !== null && x.n >= 10)
    .sort((a, b) => b.median - a.median);
  const topRow = industryRows[0]!;
  const bottomRow = industryRows.at(-1)!;

  const floor = withGrowth.filter((x) => x.first.employees! >= 100);
  const grown = [...floor].sort((a, b) => b.ratio - a.ratio).slice(0, 8);
  const shrunk = [...floor].sort((a, b) => a.ratio - b.ratio).slice(0, 8);
  const companyRows = (rows: typeof floor) =>
    rows.map((x) => ({
      label: x.company.name,
      href: `/companies/${x.company.id}`,
      values: [times2(x.ratio), `${x.first.fiscalYear}→${x.last.fiscalYear}`, `${people(x.first.employees!)}→${people(x.last.employees!)}`],
      bar: x.ratio,
    }));

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `掲載企業のうち、5期分の従業員数がそろったのは${count(withGrowth.length)}でした。各社について「最新期の従業員数 ÷ 最初の期の従業員数」（計算値）を求めると、中央値は${times2(overallMedian)}、増えた会社が${count(up)}、減った会社が${count(down)}、変わらなかった会社が${count(same)}でした。従業員数は、有価証券報告書の「主要な経営指標等の推移」に印字された人数で、連結財務諸表を作る会社ではグループ全体の人数です。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：従業員数の変化の中央値" },
    {
      type: "data-table",
      title: "業界別の5期の従業員数の変化（中央値）",
      columns: ["変化の中央値（計算値）", "対象"],
      rows: industryRows.map((x) => ({
        label: INDUSTRY_LABELS[x.id].name,
        href: `/features/five-year-employee-growth/rankings/${x.id}`,
        values: [times2(x.median), count(x.n)],
        bar: x.median,
      })),
      note: "計算値：最新期の従業員数 ÷ 最初の期の従業員数を会社ごとに求め、業界の中央値を取ったもの。従業員数は有価証券報告書の印字値です。5期分がそろわない会社は除き、対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `中央値がもっとも大きいのは[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]（${times2(topRow.median)}）で、[[industry:it|IT・ソフトウェア]]、[[industry:real-estate|不動産]]が続きます。人の働きそのものを売る事業と、成長して採用を増やした会社が多い業界が上に来ます。もっとも小さいのは[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]（${times2(bottomRow.median)}）で、中央値が1.00倍を下回る業界もありました。売上の伸びの特集では中央値が1.00倍を下回る業界はありませんでしたが、従業員数では姿が違います。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "売上と合わせて見る：増えたのはどちらか" },
    {
      type: "data-table",
      title: "5期の売上と従業員数の組み合わせ",
      columns: ["割合（計算値）", "会社数"],
      rows: [
        { label: "売上も従業員数も増えた", values: [pct1(revUpEmpUp / both.length), count(revUpEmpUp)], bar: revUpEmpUp / both.length },
        { label: "売上は増え、従業員数は増えなかった", values: [pct1(revUpEmpNotUp / both.length), count(revUpEmpNotUp)], bar: revUpEmpNotUp / both.length },
        { label: "売上は増えず、従業員数は増えた", values: [pct1(revNotUpEmpUp / both.length), count(revNotUpEmpUp)], bar: revNotUpEmpUp / both.length },
        { label: "売上も従業員数も増えなかった", values: [pct1(revNotUpEmpNotUp / both.length), count(revNotUpEmpNotUp)], bar: revNotUpEmpNotUp / both.length },
      ],
      note: "計算値：同じ5期について、売上高と従業員数のそれぞれが最初の期より増えたかどうかを数えたもの。売上高と従業員数は有価証券報告書の印字値です。",
    },
    {
      type: "paragraph",
      text: `売上が増えた会社のうち、従業員数も増えたのは${count(revUpEmpUp)}、増えなかったのは${count(revUpEmpNotUp)}でした。売上が増えても人数が増えるとは限らず、人数の増減は採用だけでなく、買収や子会社化、事業の譲渡による範囲の変化でも起きます。倍率だけでは、その増減が「人を採った」結果か「会社の形が変わった」結果かは区別できません。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：大きく増えた会社、減った会社" },
    {
      type: "data-table",
      title: "5期で従業員数が大きく増えた会社（最初の期の従業員数が100人以上の会社）",
      columns: ["変化（計算値）", "期間", "従業員数"],
      rows: companyRows(grown),
      note: "計算値：最新期の従業員数 ÷ 最初の期の従業員数。母数が小さいと倍率が大きく振れるため、最初の期の従業員数が100人未満の会社は除いています。従業員数は各社の有価証券報告書の印字値です。",
    },
    {
      type: "data-table",
      title: "5期で従業員数が大きく減った会社（最初の期の従業員数が100人以上の会社）",
      columns: ["変化（計算値）", "期間", "従業員数"],
      rows: companyRows(shrunk),
      note: "計算値：最新期の従業員数 ÷ 最初の期の従業員数。1.00倍未満が減少です。対象の限定は上の表と同じです。",
    },
    {
      type: "paragraph",
      text: "増減の理由は会社ごとに違います。各社の企業ページにある5期分の従業員数と事業の説明、沿革と合わせて読むと、人数の変化が事業の広がりなのか、会社の組み替えなのかが見えてきます。従業員数の合計や典型的な大きさは、従業員の特集で業界ごとに並べています。",
    },
  ];

  return {
    id: "five-year-employee-growth",
    scope: { period: { ja: "5期分（最新期と最初の期）", en: "Five periods (latest and first)" }, coverage: { ja: count(withGrowth.length), en: countEn(withGrowth.length) } },
    topic: "雇用の変化",
    keyFigures: [
      { value: times2(overallMedian), label: `5期の従業員数の変化の中央値（対象${count(withGrowth.length)}）` },
      { value: count(up), label: "5期で従業員数が増えた会社" },
      { value: count(down), label: "5期で従業員数が減った会社" },
    ],
    takeaways: [
      `5期の従業員数の変化の中央値は${times2(overallMedian)}。増えた会社が${count(up)}、減った会社が${count(down)}でした。`,
      `業界の中央値で最も大きいのは[[industry:${topRow.id}|${INDUSTRY_LABELS[topRow.id].name}]]の${times2(topRow.median)}、最も小さいのは[[industry:${bottomRow.id}|${INDUSTRY_LABELS[bottomRow.id].name}]]の${times2(bottomRow.median)}。`,
      "人数の増減には、買収や事業譲渡による範囲の変化も混ざります。",
    ],
    title: "従業員数は5期でどう変わったか",
    subtitle: "5期分の従業員数がそろった会社について、変化の中央値を業界ごとに並べ、売上の変化と組み合わせて見ます。",
    body,
    relatedCompanies: [...grown.slice(0, 4).map((x) => x.company.id), ...shrunk.slice(0, 2).map((x) => x.company.id)],
    relatedIndustries: [topRow.id, "it", "real-estate", bottomRow.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_FEATURES_EXPANSION,
    updatedAt: UPDATED_AT_JCE280,
  };
}

/** The features, newest data first: a pure function of the released companies, rebuilt with the site. */

/** The six features added by JCE-232 (AdSense low-value-content response) carry this date. */
const PUBLISHED_AT_JCE232 = "2026-12-08";

const choOku = (v: number) =>
  v >= 1_000_000_000_000
    ? `${(v / 1_000_000_000_000).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}兆円`
    : oku(v);

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base]! + rest * (sorted[base + 1]! - sorted[base]!) : sorted[base]!;
}

function revenueScaleArticle(companies: Company[]): Feature {
  const withRevenue = companies
    .map((c) => ({ company: c, latest: latestRecord(c) }))
    .filter((x): x is { company: Company; latest: NonNullable<ReturnType<typeof latestRecord>> } =>
      x.latest !== undefined && x.latest.revenue !== null && x.latest.revenue > 0,
    )
    .sort((a, b) => b.latest.revenue! - a.latest.revenue!);
  const revenues = withRevenue.map((x) => x.latest.revenue!).sort((a, b) => a - b);
  const med = median(revenues)!;
  const q1 = quantile(revenues, 0.25);
  const q3 = quantile(revenues, 0.75);
  const total = revenues.reduce((a, b) => a + b, 0);
  const bands: { label: string; min: number; max: number }[] = [
    { label: "10億円未満", min: 0, max: 1_000_000_000 },
    { label: "10億円以上50億円未満", min: 1_000_000_000, max: 5_000_000_000 },
    { label: "50億円以上100億円未満", min: 5_000_000_000, max: 10_000_000_000 },
    { label: "100億円以上500億円未満", min: 10_000_000_000, max: 50_000_000_000 },
    { label: "500億円以上1,000億円未満", min: 50_000_000_000, max: 100_000_000_000 },
    { label: "1,000億円以上5,000億円未満", min: 100_000_000_000, max: 500_000_000_000 },
    { label: "5,000億円以上1兆円未満", min: 500_000_000_000, max: 1_000_000_000_000 },
    { label: "1兆円以上", min: 1_000_000_000_000, max: Number.POSITIVE_INFINITY },
  ];
  const bandRows = bands.map((b) => {
    const inBand = revenues.filter((r) => r >= b.min && r < b.max);
    return { ...b, n: inBand.length, share: inBand.length / revenues.length };
  });
  const top = withRevenue.slice(0, 10);
  const top10Share = top.reduce((a, x) => a + x.latest.revenue!, 0) / total;
  const data = buildIndustryFigures(companies);
  const industryRows = data.industries
    .filter((i) => i.revenueMedian !== null && i.companies >= 10)
    .sort((a, b) => b.revenueMedian! - a.revenueMedian!);

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `「上場企業」と一口に言っても、売上高の規模は会社によって大きく違います。掲載企業${count(companies.length)}のうち、最新期の売上高を印字した${count(withRevenue.length)}を並べると、中央値は${choOku(med)}、下位4分の1の境目は${choOku(q1)}、上位4分の1の境目は${choOku(q3)}でした。つまり上場企業の半分は、売上高が${choOku(q1)}から${choOku(q3)}の間にある会社です。この特集は、各社の最新期の売上高（有価証券報告書の印字値）の分布を集計したものです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "分布で見る：100億円から500億円がもっとも多い" },
    {
      type: "data-table",
      title: "最新期の売上高の規模分布",
      columns: ["会社数（計算値）", "割合（計算値）"],
      rows: bandRows.map((b) => ({
        label: b.label,
        values: [count(b.n), pct1(b.share)],
        bar: b.share,
      })),
      note: "計算値：各社の最新期の売上高（有価証券報告書の印字値）を規模の帯ごとに数えたもの。対象期は会社ごとに異なります。売上高が0以下の期を最新期とする会社は除いています。",
    },
    {
      type: "paragraph",
      text: `もっとも多い帯は100億円以上500億円未満で、全体の${pct1(bandRows[3]!.share)}を占めます。1兆円以上の会社は${count(bandRows[7]!.n)}で、割合では${pct1(bandRows[7]!.share)}です。一方で、売上高の金額で見ると姿は逆転します。対象${count(withRevenue.length)}の売上高合計は${choOku(total)}で、上位10社だけでその${pct1(top10Share)}を占めています。会社数では中堅規模が中心でも、金額では大規模な会社に集中しているのが上場企業の分布です。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：売上高の大きい会社" },
    {
      type: "data-table",
      title: "最新期の売上高が大きい会社",
      columns: ["売上高", "対象期"],
      rows: top.map(({ company, latest }) => ({
        label: company.name,
        href: `/companies/${company.id}`,
        values: [choOku(latest.revenue!), latest.fiscalYear],
        bar: latest.revenue! / top[0]!.latest.revenue!,
      })),
      note: "各社の最新期の売上高（有価証券報告書の印字どおり）。計算値は並びだけです。対象期は会社ごとに異なります。",
    },
    { type: "heading", text: "業界で見る：中央値の違い" },
    {
      type: "data-table",
      title: "業界別の売上高（中央値）",
      columns: ["売上高の中央値（計算値）", "対象"],
      rows: industryRows.map((i) => ({
        label: INDUSTRY_LABELS[i.id].name,
        href: `/features/revenue-scale-distribution/rankings/${i.id}`,
        values: [choOku(i.revenueMedian!), count(i.companies)],
        bar: i.revenueMedian! / industryRows[0]!.revenueMedian!,
      })),
      note: "計算値：各社の最新期の売上高（印字値）の業界ごとの中央値。対象が10社未満の業界は載せていません。金融など売上高の印字の形が異なる業界では、中央値の読み方に注意が必要です。",
    },
    {
      type: "paragraph",
      text: `業界の中央値がもっとも大きいのは[[industry:${industryRows[0]!.id}|${INDUSTRY_LABELS[industryRows[0]!.id].name}]]の${choOku(industryRows[0]!.revenueMedian!)}、もっとも小さいのは[[industry:${industryRows.at(-1)!.id}|${INDUSTRY_LABELS[industryRows.at(-1)!.id].name}]]の${choOku(industryRows.at(-1)!.revenueMedian!)}でした。規模の分布を知っておくと、1社の売上高を見たときに、それが上場企業の中でどのあたりの大きさなのかを置いて読めるようになります。`,
      sourceIds: ["edinet"],
    },
  ];

  return {
    id: "revenue-scale-distribution",
    scope: { period: { ja: "各社の最新期（会社により決算期が異なります）", en: "Each company's latest period (fiscal year-ends vary)" }, coverage: { ja: count(withRevenue.length), en: countEn(withRevenue.length) } },
    topic: "売上規模",
    keyFigures: [
      { value: choOku(med), label: `売上高の中央値（対象${count(withRevenue.length)}）` },
      { value: count(bandRows[7]!.n), label: "売上高1兆円以上の会社" },
      { value: pct1(top10Share), label: "売上高合計に占める上位10社の割合（計算値）" },
    ],
    takeaways: [
      `売上高の中央値は${choOku(med)}で、半分の会社は${choOku(q1)}から${choOku(q3)}の間にあります。`,
      `会社数では100億円以上500億円未満がもっとも多く、金額では上位10社が合計の${pct1(top10Share)}を占めます。`,
      `対象は最新期の売上高を印字した${count(withRevenue.length)}で、対象期は会社ごとに異なります。`,
    ],
    title: "売上高の規模分布から見る日本の上場企業",
    subtitle: "上場企業の半分は売上高いくらくらいの会社なのか。最新期の売上高の分布と、会社数と金額で逆転する集中の姿を集計しました。",
    body,
    relatedCompanies: top.slice(0, 6).map((x) => x.company.id),
    relatedIndustries: [industryRows[0]!.id, industryRows.at(-1)!.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE232,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function employeeScaleArticle(companies: Company[]): Feature {
  const withEmployees = companies
    .map((c) => ({ company: c, latest: latestRecord(c) }))
    .filter((x): x is { company: Company; latest: NonNullable<ReturnType<typeof latestRecord>> } =>
      x.latest !== undefined && x.latest.employees !== null && x.latest.employees > 0,
    )
    .sort((a, b) => b.latest.employees! - a.latest.employees!);
  const counts = withEmployees.map((x) => x.latest.employees!).sort((a, b) => a - b);
  const med = median(counts)!;
  const q1 = quantile(counts, 0.25);
  const q3 = quantile(counts, 0.75);
  const bands: { label: string; min: number; max: number }[] = [
    { label: "100人未満", min: 0, max: 100 },
    { label: "100人以上300人未満", min: 100, max: 300 },
    { label: "300人以上1,000人未満", min: 300, max: 1000 },
    { label: "1,000人以上3,000人未満", min: 1000, max: 3000 },
    { label: "3,000人以上1万人未満", min: 3000, max: 10000 },
    { label: "1万人以上3万人未満", min: 10000, max: 30000 },
    { label: "3万人以上", min: 30000, max: Number.POSITIVE_INFINITY },
  ];
  const bandRows = bands.map((b) => {
    const n = counts.filter((v) => v >= b.min && v < b.max).length;
    return { ...b, n, share: n / counts.length };
  });
  const top = withEmployees.slice(0, 10);
  const under1000 = bandRows.slice(0, 3).reduce((a, b) => a + b.n, 0);

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `上場企業で働く人は、どれくらいの規模の会社にいるのでしょうか。掲載企業${count(companies.length)}のうち、最新期の従業員数を印字した${count(withEmployees.length)}を並べると、中央値は${people(med)}、下位4分の1の境目は${people(q1)}、上位4分の1の境目は${people(q3)}でした。従業員数は連結財務諸表を作る会社ではグループ全体の人数で、有価証券報告書「主要な経営指標等の推移」の印字どおりに集計しています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "分布で見る：1,000人未満が半分近く" },
    {
      type: "data-table",
      title: "最新期の従業員数の規模分布",
      columns: ["会社数（計算値）", "割合（計算値）"],
      rows: bandRows.map((b) => ({
        label: b.label,
        values: [count(b.n), pct1(b.share)],
        bar: b.share,
      })),
      note: "計算値：各社の最新期の従業員数（有価証券報告書の印字値）を規模の帯ごとに数えたもの。連結財務諸表を作る会社はグループ全体の人数です。対象期は会社ごとに異なります。",
    },
    {
      type: "paragraph",
      text: `従業員数1,000人未満の会社は${count(under1000)}で、全体の${pct1(under1000 / counts.length)}を占めます。3万人以上の会社は${count(bandRows[6]!.n)}です。「上場企業＝大企業」という印象とは違い、会社数で見れば上場企業の多くは、数百人から数千人規模の組織です。就職先として会社を見るときも、規模の分布の中にその会社を置くと、組織の大きさの感覚がつかみやすくなります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：従業員数の多い会社" },
    {
      type: "data-table",
      title: "最新期の従業員数が多い会社",
      columns: ["従業員数", "対象期"],
      rows: top.map(({ company, latest }) => ({
        label: company.name,
        href: `/companies/${company.id}`,
        values: [people(latest.employees!), latest.fiscalYear],
        bar: latest.employees! / top[0]!.latest.employees!,
      })),
      note: "各社の最新期の従業員数（有価証券報告書の印字どおり）。計算値は並びだけです。連結の会社はグループ全体の人数で、対象期は会社ごとに異なります。",
    },
    {
      type: "paragraph",
      text: "従業員数は、売上高の規模とは必ずしも比例しません。店舗や工場、配送の現場を多く抱える事業では人数が大きくなり、少人数で大きな売上高を扱う事業もあります。各社の企業ページでは、従業員数と並んで平均年間給与と平均勤続年数（提出会社）も印字どおりに載せています。規模だけでなく、どんな人が働く会社なのかと合わせて読むための数字です。",
    },
  ];

  return {
    id: "employee-scale-distribution",
    scope: { period: { ja: "各社の最新期（会社により決算期が異なります）", en: "Each company's latest period (fiscal year-ends vary)" }, coverage: { ja: count(withEmployees.length), en: countEn(withEmployees.length) } },
    topic: "従業員規模",
    keyFigures: [
      { value: people(med), label: `従業員数の中央値（対象${count(withEmployees.length)}）` },
      { value: count(under1000), label: "従業員数1,000人未満の会社" },
      { value: count(bandRows[6]!.n), label: "従業員数3万人以上の会社" },
    ],
    takeaways: [
      `従業員数の中央値は${people(med)}で、半分の会社は${people(q1)}から${people(q3)}の間にあります。`,
      `1,000人未満の会社が全体の${pct1(under1000 / counts.length)}を占めます。`,
      "連結の会社はグループ全体の人数で、提出会社だけの人数とは数え方が違います。",
    ],
    title: "従業員規模の分布から見る日本の上場企業",
    subtitle: "上場企業の多くは数百人から数千人規模の組織です。最新期の従業員数の分布を集計し、規模の感覚を置けるようにしました。",
    body,
    relatedCompanies: top.slice(0, 6).map((x) => x.company.id),
    relatedIndustries: ["retail", "automotive", "it"],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE232,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function salaryTenureArticle(companies: Company[]): Feature {
  const byIndustry = new Map<string, { salaries: number[]; tenures: number[]; ages: number[] }>();
  for (const c of companies) {
    const industryId = primaryIndustryId(c);
    const workforce = c.workforce;
    if (!industryId || !workforce) continue;
    const entry = byIndustry.get(industryId) ?? { salaries: [], tenures: [], ages: [] };
    if (workforce.averageAnnualSalary !== null) entry.salaries.push(workforce.averageAnnualSalary);
    if (workforce.averageTenureYears !== null) entry.tenures.push(workforce.averageTenureYears + (workforce.averageTenureMonths ?? 0) / 12);
    const age = ageOf(c);
    if (age !== null) entry.ages.push(age);
    byIndustry.set(industryId, entry);
  }
  const rows = [...byIndustry.entries()]
    .filter(([, v]) => v.salaries.length >= 10 && v.tenures.length >= 10)
    .map(([id, v]) => ({
      id: id as IndustryId,
      salary: median(v.salaries)!,
      tenure: median(v.tenures)!,
      n: Math.min(v.salaries.length, v.tenures.length),
    }))
    .sort((a, b) => b.salary - a.salary);
  const allSalaries = companies.map((c) => c.workforce?.averageAnnualSalary ?? null).filter((v): v is number => v !== null);
  const allTenures = companies
    .map((c) => (c.workforce?.averageTenureYears != null ? c.workforce.averageTenureYears + (c.workforce.averageTenureMonths ?? 0) / 12 : null))
    .filter((v): v is number => v !== null);
  const overallSalary = median(allSalaries)!;
  const overallTenure = median(allTenures)!;
  const longest = [...rows].sort((a, b) => b.tenure - a.tenure)[0]!;
  const shortest = [...rows].sort((a, b) => a.tenure - b.tenure)[0]!;
  // JCE-299 update: average age joins the map, so tenure can be read beside the age structure behind it.
  const ageRows = [...byIndustry.entries()]
    .filter(([, v]) => v.ages.length >= 10)
    .map(([id, v]) => ({ id: id as IndustryId, age: median(v.ages)!, n: v.ages.length }))
    .sort((a, b) => b.age - a.age);
  const allAges = companies.map(ageOf).filter((v): v is number => v !== null);
  const overallAge = median(allAges)!;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「従業員の状況」には、提出会社（単体）の平均年間給与と平均勤続年数が並んで印字されています。掲載企業のうち給与を印字した${count(allSalaries.length)}の中央値は${manYen(overallSalary)}、勤続年数を印字した${count(allTenures.length)}の中央値は${overallTenure.toFixed(1)}年でした。この特集では、対象が10社以上ある業界について、給与と勤続年数の中央値を並べて読みます。金額と年数はすべて報告書の印字どおりで、計算値は中央値だけです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：給与と勤続年数の中央値" },
    {
      type: "data-table",
      title: "業界別の平均年間給与と平均勤続年数（中央値）",
      columns: ["平均年間給与の中央値", "平均勤続年数の中央値（計算値）", "対象"],
      rows: rows.map((r) => ({
        label: INDUSTRY_LABELS[r.id].name,
        values: [manYen(r.salary), `${r.tenure.toFixed(1)}年`, count(r.n)],
        bar: r.salary / rows[0]!.salary,
      })),
      note: "各社の金額と年数は有価証券報告書「従業員の状況」（提出会社）の印字どおり。中央値とその算出は計算値です。対象が10社未満の業界は載せていません。給与と勤続年数で対象会社がわずかに異なる場合があります。",
    },
    {
      type: "paragraph",
      text: `給与の中央値がもっとも高いのは[[industry:${rows[0]!.id}|${INDUSTRY_LABELS[rows[0]!.id].name}]]の${manYen(rows[0]!.salary)}、もっとも低いのは[[industry:${rows.at(-1)!.id}|${INDUSTRY_LABELS[rows.at(-1)!.id].name}]]の${manYen(rows.at(-1)!.salary)}でした。勤続年数の中央値では、[[industry:${longest.id}|${INDUSTRY_LABELS[longest.id].name}]]が${longest.tenure.toFixed(1)}年でもっとも長く、[[industry:${shortest.id}|${INDUSTRY_LABELS[shortest.id].name}]]が${shortest.tenure.toFixed(1)}年でもっとも短くなっています。給与の並びと勤続の並びは一致せず、業界ごとに「長く働く人が多い業界」と「給与水準が高い業界」は別の姿をしています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "平均年齢を重ねる：勤続の長さの裏側" },
    {
      type: "paragraph",
      text: `同じ「従業員の状況」には、提出会社の平均年齢も印字されています。平均年齢を印字した${count(allAges.length)}の中央値は${overallAge.toFixed(1)}歳でした。勤続年数が長い業界は、年齢構成も高い業界と重なることがあります。逆に、平均年齢が若いのに勤続が長い業界では、若い時期に入社して長く働く人が多い姿がうかがえます。ただし、平均年齢と勤続年数は別の集計で、入社年齢をそのまま引き算で求めることはできません。並べて読むための2つの印字値として扱ってください。`,
      sourceIds: ["edinet"],
    },
    {
      type: "data-table",
      title: "業界別の平均年齢（中央値）",
      columns: ["平均年齢の中央値（計算値）", "対象"],
      rows: ageRows.map((r) => ({
        label: INDUSTRY_LABELS[r.id].name,
        values: [`${r.age.toFixed(1)}歳`, count(r.n)],
        bar: r.age / ageRows[0]!.age,
      })),
      note: "各社の平均年齢は有価証券報告書「従業員の状況」（提出会社）の印字どおりで、「○歳○か月」と印字された会社は月を年の小数に換算しています。中央値は計算値です。対象が10社未満の業界は載せていません。",
    },
    {
      type: "paragraph",
      text: `平均年齢の中央値がもっとも高いのは[[industry:${ageRows[0]!.id}|${INDUSTRY_LABELS[ageRows[0]!.id].name}]]の${ageRows[0]!.age.toFixed(1)}歳、もっとも低いのは[[industry:${ageRows.at(-1)!.id}|${INDUSTRY_LABELS[ageRows.at(-1)!.id].name}]]の${ageRows.at(-1)!.age.toFixed(1)}歳でした。給与・勤続年数・平均年齢の3つは、どれか1つで業界や会社を順位付けする数字ではありません。雇用の形（単体で現場の従業員を抱えるか、持株会社か）とあわせて、働く人の構成を読むための組み合わせです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "読むときの注意：これは「提出会社」の平均です" },
    {
      type: "paragraph",
      text: "給与も勤続年数も、連結グループ全体ではなく報告書を提出した会社単体の平均です。持株会社では単体の従業員が経営層や専門職に限られ、給与が高く勤続も長く出ることがあります。店舗や現場の従業員を単体で雇用する会社では、その構成がそのまま平均に表れます。業界の中央値どうしの比較でも、雇用の形の違いが混ざっている点には注意が必要です。",
    },
    {
      type: "paragraph",
      text: "この2つの数字は、どちらか一方だけで会社の良し悪しを決めるものではありません。長く働く人が多いことは、定着の姿を示す一方で、年齢構成の高さも映します。各社の企業ページでは、給与・勤続年数と並んで従業員数も載せています。業界の地図の中にその会社を置いて読むための数字です。",
    },
  ];

  return {
    id: "salary-and-tenure-by-industry",
    scope: { period: { ja: "「従業員の状況」の対象期（会社により異なります）", en: "Period in each report's employee-status section (varies by company)" }, coverage: { ja: `給与${count(allSalaries.length)}・勤続年数${count(allTenures.length)}・平均年齢${count(allAges.length)}`, en: `Salary: ${countEn(allSalaries.length)}; tenure: ${countEn(allTenures.length)}; average age: ${countEn(allAges.length)}` } },
    topic: "給与と勤続",
    keyFigures: [
      { value: manYen(overallSalary), label: `平均年間給与の中央値（対象${count(allSalaries.length)}）` },
      { value: `${overallTenure.toFixed(1)}年`, label: `平均勤続年数の中央値（対象${count(allTenures.length)}）` },
      { value: `${longest.tenure.toFixed(1)}年`, label: `勤続がもっとも長い業界：${INDUSTRY_LABELS[longest.id].name}（中央値）` },
    ],
    takeaways: [
      `給与の中央値は${manYen(overallSalary)}、勤続年数の中央値は${overallTenure.toFixed(1)}年です。`,
      `勤続がもっとも長い業界は${INDUSTRY_LABELS[longest.id].name}、もっとも短い業界は${INDUSTRY_LABELS[shortest.id].name}で、給与の並びとは一致しません。`,
      `平均年齢の中央値は${overallAge.toFixed(1)}歳（対象${count(allAges.length)}）。いずれも提出会社単体の平均で、雇用の形の違いが混ざります。`,
    ],
    title: "給与と勤続年数の業界地図",
    subtitle: "平均年間給与と平均勤続年数を業界ごとに並べ、平均年齢を重ねると、給与水準の高い業界と長く働く人が多い業界は別の姿をしています。",
    body,
    relatedCompanies: [],
    relatedIndustries: [rows[0]!.id, longest.id, shortest.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE232,
    updatedAt: UPDATED_AT_JCE299,
  };
}

function headquartersArticle(companies: Company[]): Feature {
  const placed = companies.filter((c) => HEADQUARTERS.companies[c.id]);
  const byPrefecture = new Map<string, number>();
  for (const c of placed) {
    const prefecture = HEADQUARTERS.companies[c.id]!.prefecture;
    byPrefecture.set(prefecture, (byPrefecture.get(prefecture) ?? 0) + 1);
  }
  const rows = PREFECTURES.map((p) => ({ ...p, n: byPrefecture.get(p.name) ?? 0 })).sort((a, b) => b.n - a.n);
  const tokyo = rows.find((r) => r.id === "tokyo")!;
  const top3 = rows.slice(0, 3).reduce((a, r) => a + r.n, 0);
  const withCompanies = rows.filter((r) => r.n > 0).length;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `上場企業の本社は、どこに集まっているのでしょうか。本社所在地が分かる掲載企業${count(placed.length)}を都道府県ごとに数えると、東京都が${count(tokyo.n)}で全体の${pct1(tokyo.n / placed.length)}を占めます。上位3都府県の合計は${count(top3)}で、全体の${pct1(top3 / placed.length)}です。本社所在地は金融庁のEDINETコードリストに登録された住所に基づき、所在地が分からない会社は対象から除いています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "都道府県で見る：本社のある会社数" },
    {
      type: "data-table",
      title: "本社所在地の都道府県別会社数",
      columns: ["会社数（計算値）", "割合（計算値）"],
      rows: rows.map((r) => ({
        label: r.name,
        href: `/prefectures/${r.id}`,
        values: [count(r.n), pct1(r.n / placed.length)],
        bar: r.n / tokyo.n,
      })),
      note: "計算値：本社所在地（EDINETコードリスト登録住所）の都道府県ごとに掲載企業を数えたもの。本社所在地が分からない会社は除いています。支社や工場の所在地ではありません。",
    },
    {
      type: "paragraph",
      text: `本社がある都道府県は47のうち${withCompanies}で、残りの県には掲載企業の本社がありません。2位は${rows[1]!.name}の${count(rows[1]!.n)}、3位は${rows[2]!.name}の${count(rows[2]!.n)}です。東京への集中は、本社機能が集まることの表れですが、工場や店舗、支社まで含めた事業の広がりとは別の姿です。各社の企業ページと都道府県ページでは、本社のある市区町村ごとに会社を調べられます。`,
      sourceIds: ["edinet"],
    },
    {
      type: "paragraph",
      text: "地方に本社を置く上場企業も、各県に数社から数十社あります。地元で働く選択肢として会社を探すときは、都道府県ページから市区町村ごとにたどるのが近道です。本社の場所は会社の出自や事業の基盤を読む手がかりにもなります。",
    },
  ];

  return {
    id: "headquarters-concentration",
    scope: { coverage: { ja: `本社所在地が分かる${count(placed.length)}`, en: `Companies with a known head-office location: ${countEn(placed.length)}` }, source: { ja: "EDINETコードリスト登録住所（金融庁）", en: "Registered addresses in the EDINET code list (Financial Services Agency)" } },
    topic: "本社所在地",
    keyFigures: [
      { value: count(tokyo.n), label: `東京都に本社がある会社（対象${count(placed.length)}）` },
      { value: pct1(top3 / placed.length), label: "上位3都府県の合計割合（計算値）" },
      { value: `${withCompanies}都道府県`, label: "掲載企業の本社がある都道府県" },
    ],
    takeaways: [
      `東京都に本社がある会社が全体の${pct1(tokyo.n / placed.length)}を占めます。`,
      `本社があるのは47都道府県のうち${withCompanies}です。`,
      "本社の集中は事業の広がりとは別の姿で、工場や店舗の所在地は含みません。",
    ],
    title: "本社所在地の集中から見る日本の上場企業",
    subtitle: "上場企業の本社は東京都にどれだけ集まっているのか。都道府県ごとの会社数を数え、地方に本社を置く会社の姿も見ます。",
    body,
    relatedCompanies: [],
    relatedIndustries: [],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE232,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function foundingDecadesArticle(companies: Company[]): Feature {
  const founded = companies
    .map((c) => {
      const event = c.history.find((h) => h.title.includes("設立"));
      return event ? { company: c, year: event.year } : null;
    })
    .filter((x): x is { company: Company; year: number } => x !== null)
    .sort((a, b) => a.year - b.year);
  const decades = new Map<number, number>();
  for (const f of founded) {
    const decade = Math.floor(f.year / 10) * 10;
    decades.set(decade, (decades.get(decade) ?? 0) + 1);
  }
  const decadeRows = [...decades.entries()].sort((a, b) => a[0] - b[0]);
  const oldest = founded.slice(0, 10);
  const preWar = founded.filter((f) => f.year < 1945).length;
  const after2000 = founded.filter((f) => f.year >= 2000).length;
  const peak = [...decadeRows].sort((a, b) => b[1] - a[1])[0]!;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `上場企業は、いつ生まれた会社が多いのでしょうか。掲載企業${count(companies.length)}のうち、沿革に設立の年が分かる${count(founded.length)}を設立年代ごとに数えました。もっとも多いのは${peak[0]}年代の${count(peak[1])}です。1945年より前に設立された会社が${count(preWar)}、2000年以降に設立された会社が${count(after2000)}あります。設立年は各社の沿革の記載に基づき、沿革に設立の記載が無い会社は対象から除いています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "年代で見る：設立の分布" },
    {
      type: "data-table",
      title: "設立年代ごとの会社数",
      columns: ["会社数（計算値）", "割合（計算値）"],
      rows: decadeRows.map(([decade, n]) => ({
        label: `${decade}年代`,
        values: [count(n), pct1(n / founded.length)],
        bar: n / peak[1],
      })),
      note: "計算値：各社の沿革に記載された設立の年を年代ごとに数えたもの。沿革に設立の記載が無い会社は除いています。創業年と設立年が異なる会社では、沿革の設立の記載を使っています。",
    },
    {
      type: "paragraph",
      text: `分布には山が2つあります。1940年代から1960年代にかけての山と、1990年代から2000年代にかけての山です。前者は戦後の産業の立ち上がりの時期に生まれた会社、後者は情報通信やサービスの会社が多く上場した時期に生まれた会社です。もっとも古い設立は${oldest[0]!.year}年の[[company:${oldest[0]!.company.id}|${oldest[0]!.company.name}]]でした。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "会社で見る：設立の古い会社" },
    {
      type: "data-table",
      title: "設立年が古い会社",
      columns: ["設立年"],
      rows: oldest.map(({ company, year }) => ({
        label: company.name,
        href: `/companies/${company.id}`,
        values: [`${year}年`],
      })),
      note: "各社の沿革に記載された設立の年。計算値は並びだけです。創業年が設立年より古い会社もあります。",
    },
    {
      type: "paragraph",
      text: "設立年代は、その会社がどんな時代の産業の中で生まれたかを読む手がかりです。各社の企業ページの歴史の節では、設立から現在の事業につながる転換点だけを選んで載せています。年代の分布の中にその会社を置くと、会社の年齢の感覚がつかみやすくなります。",
    },
  ];

  return {
    id: "founding-decades",
    scope: { coverage: { ja: `設立年が分かる${count(founded.length)}`, en: `Companies with a known founding year: ${countEn(founded.length)}` }, source: { ja: "各社の沿革の記載", en: "Founding year as recorded in each company's history" } },
    topic: "設立年代",
    keyFigures: [
      { value: `${peak[0]}年代`, label: `設立がもっとも多い年代（${count(peak[1])}）` },
      { value: count(preWar), label: "1945年より前に設立された会社" },
      { value: count(after2000), label: "2000年以降に設立された会社" },
    ],
    takeaways: [
      `設立がもっとも多いのは${peak[0]}年代で、分布には戦後と1990〜2000年代の2つの山があります。`,
      `1945年より前の設立が${count(preWar)}、2000年以降の設立が${count(after2000)}あります。`,
      "設立年は沿革の記載に基づき、記載が無い会社は除いています。",
    ],
    title: "設立年代の分布から見る日本の上場企業",
    subtitle: "上場企業はいつ生まれた会社が多いのか。沿革の設立年を年代ごとに数えると、戦後と1990〜2000年代の2つの山が見えます。",
    body,
    relatedCompanies: oldest.slice(0, 6).map((x) => x.company.id),
    relatedIndustries: [],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE232,
    updatedAt: UPDATED_AT_JCE237,
  };
}

function industryCountsArticle(companies: Company[]): Feature {
  const data = buildIndustryFigures(companies);
  const rows = [...data.industries].sort((a, b) => b.companies - a.companies);
  const totalCompanies = rows.reduce((a, i) => a + i.companies, 0);
  const totalRevenue = rows.reduce((a, i) => a + i.revenue.total, 0);
  const byRevenue = [...data.industries].sort((a, b) => b.revenue.total - a.revenue.total);

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `日本の上場企業は、どの業界に何社あるのでしょうか。業界が分かる掲載企業${count(totalCompanies)}を主な業界ごとに数えると、もっとも多いのは[[industry:${rows[0]!.id}|${INDUSTRY_LABELS[rows[0]!.id].name}]]の${count(rows[0]!.companies)}でした。この特集は、業界ごとの会社数と、各社の最新期の売上高の合計を並べたものです。会社数の多さと売上高の大きさは、業界によって別の姿をしています。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "業界で見る：会社数と売上高の合計" },
    {
      type: "data-table",
      title: "業界別の会社数と売上高合計",
      columns: ["会社数（計算値）", "売上高の合計（計算値）", "割合（計算値）"],
      rows: rows.map((i) => ({
        label: INDUSTRY_LABELS[i.id].name,
        values: [count(i.companies), choOku(i.revenue.total), pct1(i.revenue.total / totalRevenue)],
        bar: i.companies / rows[0]!.companies,
      })),
      note: "計算値：主な業界ごとに会社を数え、各社の最新期の売上高（有価証券報告書の印字値）を合計したもの。対象期は会社ごとに異なります。金融など売上高の印字の形が異なる業界では、合計の読み方に注意が必要です。",
    },
    {
      type: "paragraph",
      text: `売上高の合計がもっとも大きいのは[[industry:${byRevenue[0]!.id}|${INDUSTRY_LABELS[byRevenue[0]!.id].name}]]の${choOku(byRevenue[0]!.revenue.total)}で、全体の${pct1(byRevenue[0]!.revenue.total / totalRevenue)}を占めます。会社数が多い業界と、売上高の合計が大きい業界は一致しません。1社あたりの規模が大きい業界と、中堅規模の会社が多く集まる業界の違いが、この表に表れています。`,
      sourceIds: ["edinet"],
    },
    {
      type: "paragraph",
      text: "業界の分け方は、会社が主に営む事業に基づく百科事典の分類です。複数の事業を持つ会社は、主な業界に数えています。各業界ページでは、その業界の会社の給与・勤続・成長の中央値と、会社の一覧を調べられます。業界地図の入口として、この表を使ってください。",
    },
  ];

  return {
    id: "industry-company-counts",
    scope: { period: { ja: "売上高は各社の最新期", en: "Revenue is each company's latest period" }, coverage: { ja: count(totalCompanies), en: countEn(totalCompanies) } },
    topic: "業界地図",
    keyFigures: [
      { value: count(rows[0]!.companies), label: `会社数がもっとも多い業界：${INDUSTRY_LABELS[rows[0]!.id].name}` },
      { value: choOku(byRevenue[0]!.revenue.total), label: `売上高合計がもっとも大きい業界：${INDUSTRY_LABELS[byRevenue[0]!.id].name}（計算値）` },
      { value: `${rows.length}業界`, label: "掲載企業が属する業界" },
    ],
    takeaways: [
      `会社数がもっとも多い業界は${INDUSTRY_LABELS[rows[0]!.id].name}、売上高合計がもっとも大きい業界は${INDUSTRY_LABELS[byRevenue[0]!.id].name}です。`,
      "会社数の多さと売上高の大きさは一致せず、1社あたりの規模の違いが表れています。",
      "複数の事業を持つ会社は主な業界に数えています。",
    ],
    title: "業界別の会社数と売上高から見る日本の上場企業",
    subtitle: "どの業界に何社あり、売上高の合計はどれだけか。会社数と金額の2つの地図を並べた業界の入口です。",
    body,
    relatedCompanies: [],
    relatedIndustries: [rows[0]!.id, byRevenue[0]!.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE232,
    updatedAt: UPDATED_AT_JCE237,
  };
}

/**
 * The human-capital feature (JCE-299): 平均年齢 and the three 人的資本開示 ratios JCE-261 registered,
 * read across the released companies for the first time as an editorial piece. Every ratio is the
 * filing's printed fraction for the 提出会社; medians, counts and shares computed here are labelled
 * 計算値 with their coverage. A company that does not print an item is left out of that item's
 * coverage, never counted as zero. 男性育児休業取得率 is aggregated per statutory basis only — the
 * bases differ by company, so no median mixes them. No ranking of companies and no judgement word:
 * the tables are industry medians and distributions, the same form as the salary features.
 */
function humanCapitalArticle(companies: Company[]): Feature {
  const ages = companies.map(ageOf).filter((v): v is number => v !== null);
  const female = companies
    .map((c) => c.workforce?.femaleManagerRatio ?? null)
    .filter((v): v is number => v !== null);
  const wageGap = companies
    .map((c) => c.workforce?.genderWageGapRatio ?? null)
    .filter((v): v is number => v !== null);
  const ageMedian = median(ages)!;
  const femaleMedian = median(female)!;
  const wageGapMedian = median(wageGap)!;

  const ageBands: [(v: number) => boolean, string][] = [
    [(v) => v < 35, "35歳未満"],
    [(v) => v >= 35 && v < 40, "35歳以上40歳未満"],
    [(v) => v >= 40 && v < 45, "40歳以上45歳未満"],
    [(v) => v >= 45, "45歳以上"],
  ];

  // Industry medians of the two ratios, each from its own coverage; an industry needs ten
  // companies printing the item before its median is shown, as in the salary features.
  const byIndustry = new Map<string, { female: number[]; wageGap: number[] }>();
  for (const c of companies) {
    const industryId = primaryIndustryId(c);
    const w = c.workforce;
    if (!industryId || !w) continue;
    const entry = byIndustry.get(industryId) ?? { female: [], wageGap: [] };
    if (w.femaleManagerRatio != null) entry.female.push(w.femaleManagerRatio);
    if (w.genderWageGapRatio != null) entry.wageGap.push(w.genderWageGapRatio);
    byIndustry.set(industryId, entry);
  }
  const industryRows = [...byIndustry.entries()]
    .filter(([, v]) => v.female.length >= 10 && v.wageGap.length >= 10)
    .map(([id, v]) => ({
      id: id as IndustryId,
      female: median(v.female)!,
      wageGap: median(v.wageGap)!,
      femaleN: v.female.length,
      wageGapN: v.wageGap.length,
    }))
    .sort((a, b) => b.female - a.female);

  const METHOD_LABELS = {
    "childcare-leave": "育児・介護休業法施行規則第71条の6第1号",
    "childcare-leave-etc": "育児・介護休業法施行規則第71条の6第2号",
    "womens-act": "女性活躍推進法に基づく算出",
  } as const;
  const childcare = companies
    .map((c) => ({ ratio: c.workforce?.maleChildcareLeaveRatio ?? null, method: c.workforce?.maleChildcareLeaveMethod ?? null }))
    .filter((x): x is { ratio: number; method: keyof typeof METHOD_LABELS } => x.ratio !== null && x.method !== null);
  const methodRows = (Object.keys(METHOD_LABELS) as (keyof typeof METHOD_LABELS)[])
    .map((method) => {
      const values = childcare.filter((x) => x.method === method).map((x) => x.ratio);
      return { method, values, med: values.length > 0 ? median(values)! : null, over100: values.filter((v) => v > 1).length };
    })
    .filter((r) => r.values.length > 0);
  const over100Total = childcare.filter((x) => x.ratio > 1).length;

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `有価証券報告書の「従業員の状況」には、提出会社（単体）の平均年齢と並んで、管理職に占める女性労働者の割合、男性労働者の育児休業取得率、労働者の男女の賃金の差異（全労働者）が印字されています。2023年3月期から義務化された人的資本開示の項目です。掲載企業${count(companies.length)}のうち、平均年齢を印字した会社は${count(ages.length)}、管理職に占める女性労働者の割合は${count(female.length)}、男女の賃金の差異は${count(wageGap.length)}、男性労働者の育児休業取得率は${count(childcare.length)}でした。この特集は、印字した会社だけを対象に集計したものです。印字のない会社は「0」ではなく「分からない」ため、対象から除いています。対象期は会社により異なります。`,
      sourceIds: ["edinet"],
    },
    {
      type: "paragraph",
      text: `平均年齢の中央値は${ageMedian.toFixed(1)}歳、管理職に占める女性労働者の割合の中央値は${pct1(femaleMedian)}、男女の賃金の差異の中央値は${pct1(wageGapMedian)}でした。男女の賃金の差異は、男性労働者の平均賃金を100とした女性労働者の平均賃金の割合です。いずれも中央値は計算値で、各社の印字値を並べた真ん中の値です。平均ではなく中央値を使うのは、提出会社の従業員がごく少ない持株会社など、極端な印字値に全体が引っ張られないためです。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "平均年齢の分布：40歳前後が中心" },
    {
      type: "data-table",
      title: "提出会社の平均年齢の分布",
      columns: ["割合（計算値）", "会社数（計算値）"],
      rows: ageBands.map(([inBand, label]) => {
        const n = ages.filter(inBand).length;
        return { label, values: [pct1(n / ages.length), count(n)], bar: n / ages.length };
      }),
      note: "各社の平均年齢は有価証券報告書「従業員の状況」（提出会社）の印字どおりで、「○歳○か月」と印字された会社は月を年の小数に換算しています。割合と会社数は計算値です。対象は平均年齢を印字した会社のみです。",
    },
    {
      type: "paragraph",
      text: "平均年齢は、連結グループ全体ではなく提出会社単体の平均です。店舗や現場の従業員を単体で雇用する会社と、本社の専門職だけが単体に残る持株会社では、同じ業界でも平均年齢の出方が変わります。分布の形は「上場企業で働く人の年齢」そのものではなく、提出会社という単位で見た姿として読んでください。業界ごとの平均年齢の中央値は、特集「給与と勤続年数の業界地図」に給与・勤続年数と並べて載せています。",
    },
    { type: "heading", text: "女性管理職の割合と男女の賃金の差異：業界の中央値" },
    {
      type: "data-table",
      title: "業界別の管理職に占める女性労働者の割合と男女の賃金の差異（中央値）",
      columns: ["女性管理職の割合の中央値（計算値）", "男女の賃金の差異の中央値（計算値）", "対象（女性管理職／賃金の差異）"],
      rows: industryRows.map((r) => ({
        label: INDUSTRY_LABELS[r.id].name,
        values: [pct1(r.female), pct1(r.wageGap), `${count(r.femaleN)}／${count(r.wageGapN)}`],
        bar: r.female,
      })),
      note: "各社の割合は有価証券報告書「従業員の状況」（提出会社）の印字どおり。中央値は計算値で、2つの項目はそれぞれ印字した会社だけを対象に集計しています（対象会社が項目ごとに異なるため、対象数を分けて示しています）。対象が10社未満の業界は載せていません。男女の賃金の差異は男性の平均賃金を100とした女性の平均賃金の割合（全労働者）です。",
    },
    {
      type: "paragraph",
      text: `女性管理職の割合の中央値がもっとも高いのは[[industry:${industryRows[0]!.id}|${INDUSTRY_LABELS[industryRows[0]!.id].name}]]の${pct1(industryRows[0]!.female)}、もっとも低いのは[[industry:${industryRows.at(-1)!.id}|${INDUSTRY_LABELS[industryRows.at(-1)!.id].name}]]の${pct1(industryRows.at(-1)!.female)}でした。この割合は、管理職の人数が少ない提出会社では1人の異動で大きく動きます。業界の中央値で見るのは、その揺れをならして業界の姿として読むためです。男女の賃金の差異も、正規・非正規の構成、職種の構成、勤続年数の構成の違いがそのまま反映される数字で、同じ仕事の賃金の差だけを測ったものではありません。2つの数字は、どちらも「構成の違いを含む印字値」として、従業員の構成とあわせて読む必要があります。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "男性の育児休業取得率：算出方法ごとに分けて読む" },
    {
      type: "data-table",
      title: "算出方法別の男性労働者の育児休業取得率（中央値）",
      columns: ["取得率の中央値（計算値）", "100%を超える会社（計算値）", "対象"],
      rows: methodRows.map((r) => ({
        label: METHOD_LABELS[r.method],
        values: [pct1(r.med!), count(r.over100), count(r.values.length)],
        bar: Math.min(r.med!, 1),
      })),
      note: "各社の取得率は有価証券報告書「従業員の状況」（提出会社）の印字どおりで、算出方法も印字された区分で分けています。中央値と100%を超える会社数は計算値です。算出方法が会社により異なるため、方法をまたいだ中央値は出していません。",
    },
    {
      type: "paragraph",
      text: `男性労働者の育児休業取得率は、算出方法が会社により異なります。対象${count(childcare.length)}の内訳は、${methodRows.map((r) => `${METHOD_LABELS[r.method]}が${count(r.values.length)}`).join("、")}でした。方法が違えば、対象者の数え方も取得者の数え方も同じではありません。この特集では方法ごとに分けて集計し、全体の中央値は出していません。また、取得率が100%を超える印字が${count(over100Total)}ありました。取得した人の数え方と対象者の数え方の時期がずれると100%を超えることがあり、「全員が取得した」という意味ではありません。100%を超える印字を見たら、まず算出方法を確認するのが読み方です。`,
      sourceIds: ["edinet"],
    },
    { type: "heading", text: "読むときの注意：開示した会社だけの姿です" },
    {
      type: "paragraph",
      text: "人的資本開示の各比率は、平均年齢より対象会社が少なくなっています。義務化の対象期や、提出会社として開示の対象になるかどうかで、印字の有無が分かれるためです。印字のない会社について、この特集は何も言っていません。有給休暇取得率のように有報に決まった要素のない項目は、定義が会社ごとに異なるため、この百科事典では登録していません。確認できない数字は、推測で補わずに空欄のままにしています。",
    },
    {
      type: "paragraph",
      text: "各社の企業ページでは、平均年間給与・平均年齢・平均勤続年数と並んで、印字のある人的資本開示の項目を表示しています。就職先や取引先として会社を読むときは、1つの割合だけで判断せず、事業の中身、従業員数、給与と勤続年数とあわせて、その会社の働く人の構成として読んでください。この特集の数字は、その読み方のための地図です。",
    },
  ];

  return {
    id: "human-capital-disclosure",
    scope: {
      period: { ja: "「従業員の状況」の対象期（会社により異なります）", en: "Period in each report's employee-status section (varies by company)" },
      coverage: {
        ja: `平均年齢${count(ages.length)}・女性管理職${count(female.length)}・育児休業${count(childcare.length)}・賃金の差異${count(wageGap.length)}`,
        en: `Average age: ${countEn(ages.length)}; female managers: ${countEn(female.length)}; childcare leave: ${countEn(childcare.length)}; wage gap: ${countEn(wageGap.length)}`,
      },
    },
    topic: "人的資本",
    keyFigures: [
      { value: `${ageMedian.toFixed(1)}歳`, label: `平均年齢の中央値（対象${count(ages.length)}）` },
      { value: pct1(femaleMedian), label: `管理職に占める女性労働者の割合の中央値（対象${count(female.length)}）` },
      { value: pct1(wageGapMedian), label: `男女の賃金の差異の中央値（対象${count(wageGap.length)}）` },
    ],
    takeaways: [
      `平均年齢の中央値は${ageMedian.toFixed(1)}歳、管理職に占める女性労働者の割合の中央値は${pct1(femaleMedian)}、男女の賃金の差異の中央値は${pct1(wageGapMedian)}です（いずれも計算値）。`,
      `男性労働者の育児休業取得率は算出方法が会社により異なるため、方法ごとに分けて集計しています。100%を超える印字が${count(over100Total)}あります。`,
      "いずれも提出会社単体の印字値で、印字のない会社は0として数えていません。",
    ],
    title: "人的資本開示から見る、働く人の姿",
    subtitle: "平均年齢、女性管理職の割合、男性の育児休業取得率、男女の賃金の差異。有価証券報告書に印字された提出会社の数字を、対象会社数と算出方法を明記して集計しました。",
    body,
    relatedCompanies: [],
    relatedIndustries: [industryRows[0]!.id, industryRows.at(-1)!.id],
    relatedTerms: ["annual-securities-report"],
    sources: [EDINET],
    status: { state: "published" },
    publishedAt: PUBLISHED_AT_JCE299,
    updatedAt: UPDATED_AT_JCE299,
  };
}

const SHOKUBA: Source = {
  id: "shokuba",
  title: "職場情報総合サイト（しょくばらぼ）",
  publisher: "厚生労働省",
  url: "https://shokuba.mhlw.go.jp",
  accessedAt: "2026-12-26",
};

/**
 * Working conditions as companies register them (JCE-425, 記事テーマ09). Medians only, within an industry or a size
 * band, of the companies whose registration is under a year old; rows stand in the site's own industry order, not by
 * the figure, because a short or a long one is no verdict. Leavers are not in it: 16 companies register them.
 */
function workingConditionsArticle(companies: Company[]): Feature {
  const { asOf, companies: facts } = workplaceFacts;
  const since = `${Number(asOf.slice(0, 4)) - 1}${asOf.slice(4)}`;
  const all = companies.flatMap((c) => (facts[c.id] ? [{ industry: primaryIndustryId(c), f: facts[c.id] }] : []));
  const recent = all.filter((x) => x.f.updated >= since);
  type Item = "overtime" | "paidLeave" | "childcareMale" | "childcareFemale" | "femaleManagers" | "tenureMale";
  const valuesOf = (rows: typeof recent, item: Item) => rows.flatMap((x) => (x.f[item] !== undefined ? [Number(x.f[item])] : []));
  const hours = (rows: typeof recent) => `${median(valuesOf(rows, "overtime"))!.toFixed(1)}時間`;
  const leave = (rows: typeof recent) => `${median(valuesOf(rows, "paidLeave"))!.toFixed(1)}%`;
  const both = (rows: typeof recent) => `${count(valuesOf(rows, "overtime").length)}／${count(valuesOf(rows, "paidLeave").length)}`;
  const enough = (rows: typeof recent) => valuesOf(rows, "overtime").length >= 10 && valuesOf(rows, "paidLeave").length >= 10;
  const items: [Item, string][] = [["femaleManagers", "管理職に占める女性の割合"], ["childcareMale", "育児休業の取得率（男性）"], ["childcareFemale", "育児休業の取得率（女性）"], ["tenureMale", "平均継続勤務年数（男女別）"], ["overtime", "月平均の残業時間"], ["paidLeave", "有給休暇の取得率"]];
  const sizes: [string, number, number][] = [["100人以下", 1, 100], ["101〜300人", 101, 300], ["301〜1,000人", 301, 1000], ["1,001人以上", 1001, Infinity]];
  const bySize = sizes.map(([label, from, to]) => ({ label, rows: recent.filter((x) => x.f.staff !== undefined && x.f.staff >= from && x.f.staff <= to) })).filter((r) => enough(r.rows));
  const byIndustry = (Object.keys(INDUSTRY_LABELS) as IndustryId[]).map((id) => ({ id, rows: recent.filter((x) => x.industry === id) })).filter((r) => enough(r.rows));
  const overtime = valuesOf(recent, "overtime");
  const paidLeave = valuesOf(recent, "paidLeave");
  const over100 = [...valuesOf(recent, "childcareMale"), ...valuesOf(recent, "childcareFemale")].filter((v) => v > 100).length;
  const note = "各社の値は、しょくばらぼに会社が登録したものです。中央値と会社数は計算値です。残業と有給休暇は、それぞれ登録した会社だけを対象にしています。どちらかが10社未満の区分は載せていません。";

  const body: FeatureBlock[] = [
    {
      type: "paragraph",
      text: `残業時間や有給休暇の取得率は、有価証券報告書に決まった欄がありません。会社が自分で登録する国のサイト「職場情報総合サイト（しょくばらぼ）」には、その数字があります。掲載企業${count(companies.length)}のうち、職場についての項目を1つでも登録している会社は${count(all.length)}でした。この特集は、そのうち登録の更新から1年以内の${count(recent.length)}を対象に集計したものです。登録のない会社は「残業がない」のではなく「分からない」ため、対象から除いています。掲載企業には、いまは上場していない会社も含みます。`,
      sourceIds: ["shokuba"],
    },
    {
      type: "paragraph",
      text: `月平均の残業時間の中央値は${hours(recent)}（${count(overtime.length)}）、有給休暇の取得率の中央値は${leave(recent)}（${count(paidLeave.length)}）でした。中央値は計算値で、各社の値を小さい順に並べた真ん中の値です。1社の極端な値に全体が引っ張られないよう、平均は使っていません。`,
      sourceIds: ["shokuba"],
    },
    { type: "heading", text: "項目によって、登録する会社の数が違う" },
    {
      type: "data-table",
      title: "項目ごとの登録した会社の数",
      columns: ["会社数（計算値）", `対象${count(recent.length)}に占める割合（計算値）`],
      rows: items.map(([item, label]) => {
        const n = valuesOf(recent, item).length;
        return { label, values: [count(n), pct1(n / recent.length)], bar: n / recent.length };
      }),
      note: "会社数と割合は計算値です。登録の更新から1年以内の会社のうち、その項目に数字がある会社を数えています。残業時間が0時間またはマイナスで登録されている会社は、一部の人だけの値や入力の誤りと見分けられないため、残業時間の対象から除いています。",
    },
    {
      type: "paragraph",
      text: "どの項目を登録するかは会社によって違います。数字のある会社だけを並べた集計なので、登録していない会社も含めた掲載企業全体の姿とは限りません。どの会社がどんな理由で登録しなかったのかは、このデータからは分かりません。",
    },
    { type: "heading", text: "会社の規模で分けて見る" },
    {
      type: "data-table",
      title: "企業規模別の残業時間と有給休暇の取得率（中央値）",
      columns: ["月平均の残業時間の中央値（計算値）", "有給休暇の取得率の中央値（計算値）", "対象（残業／有給休暇）"],
      rows: bySize.map((r) => ({ label: r.label, values: [hours(r.rows), leave(r.rows), both(r.rows)] })),
      note: `${note}規模は、しょくばらぼに登録された企業規模の人数です。`,
    },
    {
      type: "paragraph",
      text: "規模が違うと、職種の構成も、残業を記録する対象者も変わります。大きい会社どうし、小さい会社どうしで見比べるほうが、条件の近い比べ方になります。登録された人数には、1社だけの人数の会社と、グループ全体の人数の会社があります。",
    },
    { type: "heading", text: "業界で分けて見る" },
    {
      type: "data-table",
      title: "業界別の残業時間と有給休暇の取得率（中央値）",
      columns: ["月平均の残業時間の中央値（計算値）", "有給休暇の取得率の中央値（計算値）", "対象（残業／有給休暇）"],
      rows: byIndustry.map((r) => ({ label: INDUSTRY_LABELS[r.id].name, values: [hours(r.rows), leave(r.rows), both(r.rows)] })),
      note: `${note}並びはこのサイトの業界の順で、数字の順ではありません。`,
    },
    {
      type: "paragraph",
      text: "業界の中央値は、その業界の会社がみな同じ働き方をしているという意味ではありません。同じ業界でも、店舗や工場で働く人が多い会社と、本社で働く人が多い会社では、残業の出方が違います。業界の違いと、規模や職種の違いは重なっているため、業界が残業の長さを決めているとは言えません。",
    },
    { type: "heading", text: "離職率は、ここでは扱っていません" },
    {
      type: "paragraph",
      text: "しょくばらぼには新卒で入った人のうち辞めた人の数を登録する欄がありますが、掲載企業で登録しているのは16社だけで、離職率の欄もありませんでした。16社の人数から日本の会社の離職の多さを語ることはできないため、この特集では集計していません。",
      sourceIds: ["shokuba"],
    },
    { type: "heading", text: "数字を読むときの注意" },
    {
      type: "paragraph",
      text: `登録された数字は会社の自己申告です。集計の期間や、正社員だけを数えたのか全員を数えたのかは会社によって違い、このデータからは見分けられません。育児休業の取得率には100%を超える値が${over100.toLocaleString("ja-JP")}件ありました。対象になった人と取った人を数える時期がずれると起こることで、全員が取ったという意味ではありません。`,
      sourceIds: ["shokuba"],
    },
    {
      type: "paragraph",
      text: "各社の企業ページの「職場の実態」では、会社が登録した項目を、登録の更新日と一緒に載せています。気になる会社の数字は、しょくばらぼで集計の対象を確かめ、説明会や面接で配属先の実際を聞いてから判断してください。",
    },
  ];

  return {
    id: "working-conditions",
    scope: {
      period: { ja: "登録の更新が1年以内のもの（集計の期間は会社により異なります）", en: "Registrations updated within a year (the period covered varies by company)" },
      coverage: { ja: `残業${count(overtime.length)}・有給休暇${count(paidLeave.length)}`, en: `Overtime: ${countEn(overtime.length)}; paid leave: ${countEn(paidLeave.length)}` },
      source: { ja: "職場情報総合サイト（しょくばらぼ）", en: "Shokuba Lab (Ministry of Health, Labour and Welfare)" },
    },
    topic: "働く条件",
    keyFigures: [
      { value: hours(recent), label: `月平均の残業時間の中央値（対象${count(overtime.length)}）` },
      { value: leave(recent), label: `有給休暇の取得率の中央値（対象${count(paidLeave.length)}）` },
      { value: count(recent.length), label: "1年以内に登録を更新した会社" },
    ],
    takeaways: [
      `月平均の残業時間の中央値は${hours(recent)}、有給休暇の取得率の中央値は${leave(recent)}です（いずれも計算値）。`,
      "数字は会社の自己申告で、登録した会社だけの姿です。登録のない会社は0として数えていません。",
      "離職率は登録の欄がなく、扱っていません。",
    ],
    title: "残業と休みを、登録された数字で見る",
    subtitle: "月平均の残業時間と有給休暇の取得率。会社が国のサイト「しょくばらぼ」に登録した数字を、業界と会社の規模に分けて集計しました。",
    body,
    relatedCompanies: [],
    relatedIndustries: [],
    relatedTerms: [],
    sources: [SHOKUBA],
    status: { state: "published" },
    publishedAt: "2026-12-27",
    updatedAt: "2026-12-27",
  };
}

export function buildFeatures(companies: Company[]): Feature[] {
  return [
    workingConditionsArticle(companies),
    humanCapitalArticle(companies),
    overseasArticle(companies),
    salaryArticle(companies),
    growthArticle(companies),
    employeesArticle(companies),
    dividendsArticle(companies),
    revenuePerEmployeeArticle(companies),
    equityRatioArticle(companies),
    netMarginArticle(companies),
    tenureArticle(companies),
    segmentConcentrationArticle(companies),
    capexDepreciationArticle(companies),
    researchAndDevelopmentArticle(companies),
    employeeGrowthArticle(companies),
    revenueScaleArticle(companies),
    employeeScaleArticle(companies),
    salaryTenureArticle(companies),
    headquartersArticle(companies),
    foundingDecadesArticle(companies),
    industryCountsArticle(companies),
  ];
}
