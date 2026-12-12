import { companyMetrics, type Ratio } from "@/lib/company-metrics";
import type { Company } from "@/types/company";

/**
 * The skill perspectives (JCE-278): a qualification or language the reader holds, translated
 * into the one filing figure that speaks to it — the same fixed translation the diagnosis
 * result offers as its skill chips (its CTS-056). 語学 reads 海外売上高比率, 会計・金融 reads
 * 営業利益率 and 自己資本比率, IT・工学 reads 研究開発費率. The translation is printed beside
 * the figure, and it is an exploration hint only: never a hiring requirement, never a
 * prediction of who passes screening, and never a verdict on the company (invariant 4 —
 * no ROE, no score; a larger value is a shape, not a rank).
 *
 * Every figure is a 計算値 from printed figures of one year, computed by companyMetrics under
 * the definitions the comparison (JCE-260) and the analysis layer (JCE-110) already use. A
 * figure the filing does not state is left out whole — no row, no 「データなし」 — because an
 * unstated figure is not evidence either way. 海外売上高比率 is the thin one: only the
 * companies that print revenue by region have it, and the section says how few those are
 * rather than implying a full-population reading.
 */

export type SkillPerspective = {
  key: "overseas-sales-ratio" | "operating-margin" | "equity-ratio" | "rd-ratio";
  /** The skill this figure speaks to, as the diagnosis chip names it. */
  skill: string;
  title: string;
  /** Why this figure, in one line: the business trait, not a claim about hiring. */
  reading: string;
  ratio: Ratio;
};

const DEFS: {
  key: SkillPerspective["key"];
  skill: string;
  title: string;
  reading: string;
  pick: (metrics: NonNullable<ReturnType<typeof companyMetrics>>) => Ratio | null;
}[] = [
  {
    key: "overseas-sales-ratio",
    skill: "語学（TOEIC・TOEFLなど）",
    title: "海外売上高比率",
    reading: "売上の多くを海外で立てる会社ほど、語学が日常の仕事に触れる場面が増えます。",
    pick: (m) => m.overseasSalesRatio,
  },
  {
    key: "operating-margin",
    skill: "会計・金融",
    title: "営業利益率",
    reading: "本業の利益の出方を数字で読む力が、そのまま事業の読み解きに使えます。",
    pick: (m) => m.operatingMargin,
  },
  {
    key: "equity-ratio",
    skill: "会計・金融",
    title: "自己資本比率",
    reading: "財務の厚みを数字で読む力が、そのまま事業の読み解きに使えます。",
    pick: (m) => m.equityRatio,
  },
  {
    key: "rd-ratio",
    skill: "IT・工学",
    title: "研究開発費率",
    reading: "売上に対して研究開発に投じる割合が大きい会社ほど、技術そのものが事業の中心にあります。",
    pick: (m) => m.rdRatio,
  },
];

/** The perspectives this company's filing can state, in chip order; unstated figures are absent. */
export function skillPerspectives(company: Company): SkillPerspective[] {
  const metrics = companyMetrics(company);
  if (!metrics) return [];
  const rows: SkillPerspective[] = [];
  for (const def of DEFS) {
    const ratio = def.pick(metrics);
    if (ratio) rows.push({ key: def.key, skill: def.skill, title: def.title, reading: def.reading, ratio });
  }
  return rows;
}

/**
 * How thin 海外売上高比率 is, counted over the released population the caller passes: the
 * companies whose filing prints revenue by region in a form the ratio can be computed from.
 * Counted, never written by hand, so the note cannot drift from the data beside it.
 */
export function overseasCoverage(companies: Company[]): { stated: number; total: number } {
  // The same condition companyMetrics applies, read directly: this runs over the whole
  // population on every report page, so it must not recompute each company's metrics.
  const stated = companies.filter((c) => {
    const regional = c.regionalRevenue;
    return (
      regional !== undefined &&
      regional.items.filter((i) => i.domestic).length === 1 &&
      regional.items.reduce((sum, i) => sum + i.amount, 0) > 0
    );
  }).length;
  return { stated, total: companies.length };
}

/** The disclaimer every surface showing these perspectives carries, verbatim. */
export const SKILL_PERSPECTIVE_NOTE =
  "資格・語学の観点は、持っている力を活かせる会社を探すための探索ヒントです。採用要件や合否の予測ではありません。";
