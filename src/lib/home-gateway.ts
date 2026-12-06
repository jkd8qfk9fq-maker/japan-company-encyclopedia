import { buildIndustryFigures, median } from "@/lib/industry-figures";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import type { Company, IndustryId } from "@/types/company";

/**
 * The new home gateway (operator spec 2026-12-06): eight parent tiles over the encyclopedia's twenty
 * industries, and the figures the comparison cards draw. Every number is arithmetic on figures as printed
 * in the filings — medians of 平均年間給与 and 平均勤続年数, ratios of sums — computed here at build time,
 * never written by hand. What the filings do not print is not drawn: there is no 基本給・残業代・賞与の内訳,
 * no overtime hours and no dividend yield anywhere in this data (CLAUDE.md invariants 1 and 4), so the
 * payslip-style card shows the printed annual figure itself, and the dividend line counts companies that
 * printed a dividend per share above zero.
 */

export type HomeParent = {
  id: string;
  /** Tile label, kept to a few characters so the tile needs no explanation. */
  label: string;
  labelEn: string;
  industries: IndustryId[];
};

export const HOME_PARENTS: HomeParent[] = [
  { id: "finance", label: "金融", labelEn: "Finance", industries: ["finance"] },
  { id: "it", label: "IT・通信", labelEn: "IT", industries: ["it", "telecommunications"] },
  {
    id: "manufacturing",
    label: "製造",
    labelEn: "Making",
    industries: ["automotive", "electronics", "machinery", "chemicals", "semiconductors"],
  },
  { id: "distribution", label: "流通", labelEn: "Retail", industries: ["trading", "retail"] },
  {
    id: "infrastructure",
    label: "インフラ",
    labelEn: "Infra",
    industries: ["construction", "real-estate", "transportation", "energy"],
  },
  { id: "life", label: "生活", labelEn: "Life", industries: ["food", "human-resources", "funeral-memorial"] },
  { id: "medical", label: "医療", labelEn: "Health", industries: ["pharmaceuticals"] },
  { id: "entertainment", label: "エンタメ", labelEn: "Media", industries: ["media", "entertainment"] },
];

export type HomeIndustry = {
  id: IndustryId;
  name: string;
  nameEn: string;
  companies: number;
  /** Median of 平均年間給与 (提出会社) as printed, in yen. */
  salaryMedianYen: number | null;
  salaryCompanies: number;
  /** Median of 平均勤続年数 (提出会社) as printed, years including the printed months. */
  tenureMedianYears: number | null;
  tenureCompanies: number;
  /** Σ純利益 ÷ Σ売上高 over companies printing both (JCE-041). */
  netMargin: number | null;
  /** Σ純資産 ÷ Σ総資産 over companies printing both (JCE-047). */
  equityRatio: number | null;
  /** Median over companies of latest revenue ÷ revenue five years earlier. */
  revenueGrowth5y: number | null;
  /** Companies printing a 1株当たり配当額 above zero, of those printing one at all. Never a yield. */
  dividendPayers: { companies: number; of: number } | null;
  /**
   * The profit flow (operator dialogue 2026-12-06, ui.md Step 3 財務諸表ボード): revenue set to 100, then
   * operating income, net income and operating cash flow as shares of it, in that fixed reading order for
   * every industry — the gaps between the stages are the quality of the profit. Sums over the companies
   * whose detailed statements are registered (JCE-092 unified roles); banks and insurers, whose statements
   * have no 売上高・営業利益 lines, are simply not in the sums, and `companies` says how many are.
   * `series` is the same flow over the last five periods, oldest first, revenue indexed to the latest
   * period = 100 — computed only over the companies present in all five periods (`seriesCompanies`),
   * so the index never moves because the sample grew.
   */
  flow: {
    companies: number;
    operating: number;
    net: number;
    operatingCashFlow: number | null;
    seriesCompanies: number;
    series: { revenueIndex: number; operating: number; net: number; operatingCashFlow: number | null }[];
  } | null;
};

function primaryIndustry(company: Company): IndustryId | null {
  return (company.industries.find((ref) => ref.primary) ?? company.industries[0])?.industryId ?? null;
}

/** The gateway's industry figures, largest company count first. Pass released companies only. */
export function buildHomeIndustries(companies: Company[]): HomeIndustry[] {
  const figures = new Map(buildIndustryFigures(companies).industries.map((f) => [f.id, f]));
  const groups = new Map<IndustryId, Company[]>();
  for (const company of companies) {
    const id = primaryIndustry(company);
    if (!id) continue;
    groups.set(id, [...(groups.get(id) ?? []), company]);
  }
  return [...groups.entries()]
    .map(([id, members]) => {
      const f = figures.get(id);
      const tenures = members
        .map((c) => {
          const w = c.workforce;
          return w && w.averageTenureYears !== null ? w.averageTenureYears + (w.averageTenureMonths ?? 0) / 12 : null;
        })
        .filter((v): v is number => v !== null);
      const dividends = members
        .map((c) => c.shareFacts?.dividendPerShare ?? null)
        .filter((v): v is number => v !== null);
      return {
        flow: buildFlow(members),
        id,
        name: INDUSTRY_LABELS[id].name,
        nameEn: INDUSTRY_LABELS[id].nameEn,
        companies: members.length,
        salaryMedianYen: f?.salaryMedian?.value ?? null,
        salaryCompanies: f?.salaryMedian?.companies ?? 0,
        tenureMedianYears: median(tenures),
        tenureCompanies: tenures.length,
        netMargin: f?.netProfitMargin?.value ?? null,
        equityRatio: f?.equityRatio?.value ?? null,
        revenueGrowth5y: f?.revenueGrowth5y?.value ?? null,
        dividendPayers: dividends.length > 0 ? { companies: dividends.filter((v) => v > 0).length, of: dividends.length } : null,
      };
    })
    .sort((a, b) => b.companies - a.companies || a.id.localeCompare(b.id));
}

type FlowSums = { revenue: number; operating: number; net: number; ocf: number; ocfCompanies: number; companies: number };

function statementAmount(lines: { role: string; amount: number }[] | undefined, role: string): number | null {
  return lines?.find((line) => line.role === role)?.amount ?? null;
}

/** The profit flow of one industry from its members' detailed statements, latest period first. */
function buildFlow(members: Company[]): HomeIndustry["flow"] {
  const byOffset: FlowSums[] = Array.from({ length: 5 }, () => ({ revenue: 0, operating: 0, net: 0, ocf: 0, ocfCompanies: 0, companies: 0 }));
  for (const company of members) {
    const statements = [...(company.financialStatements ?? [])].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    statements.slice(-5).forEach((statement, index, taken) => {
      const offset = taken.length - 1 - index; // 0 = latest period
      const revenue = statementAmount(statement.incomeStatement, "revenue");
      const operating = statementAmount(statement.incomeStatement, "operating-income");
      const net = statementAmount(statement.incomeStatement, "net-income-attributable-to-parent");
      if (revenue === null || operating === null || net === null || revenue === 0) return;
      const sums = byOffset[offset];
      sums.revenue += revenue;
      sums.operating += operating;
      sums.net += net;
      sums.companies += 1;
      const ocf = statementAmount(statement.cashFlowStatement, "operating-cash-flow");
      if (ocf !== null) {
        sums.ocf += ocf;
        sums.ocfCompanies += 1;
      }
    });
  }
  const latest = byOffset[0];
  if (latest.companies === 0 || latest.revenue === 0) return null;
  const share = (sums: FlowSums, value: number) => (value / sums.revenue) * 100;
  // The trend panel: only companies with a complete five-period statement set, so every point of the
  // series sums the same companies and the revenue index cannot move because the sample grew.
  const panel: FlowSums[] = Array.from({ length: 5 }, () => ({ revenue: 0, operating: 0, net: 0, ocf: 0, ocfCompanies: 0, companies: 0 }));
  for (const company of members) {
    const statements = [...(company.financialStatements ?? [])].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-5);
    if (statements.length < 5) continue;
    const rows = statements.map((statement) => ({
      revenue: statementAmount(statement.incomeStatement, "revenue"),
      operating: statementAmount(statement.incomeStatement, "operating-income"),
      net: statementAmount(statement.incomeStatement, "net-income-attributable-to-parent"),
      ocf: statementAmount(statement.cashFlowStatement, "operating-cash-flow"),
    }));
    if (rows.some((row) => row.revenue === null || row.revenue === 0 || row.operating === null || row.net === null)) continue;
    rows.forEach((row, index) => {
      const sums = panel[4 - index];
      sums.revenue += row.revenue!;
      sums.operating += row.operating!;
      sums.net += row.net!;
      sums.companies += 1;
      if (row.ocf !== null) {
        sums.ocf += row.ocf;
        sums.ocfCompanies += 1;
      }
    });
  }
  const panelLatest = panel[0];
  return {
    companies: latest.companies,
    operating: share(latest, latest.operating),
    net: share(latest, latest.net),
    operatingCashFlow: latest.ocfCompanies > 0 ? share(latest, latest.ocf) : null,
    seriesCompanies: panelLatest.companies,
    series:
      panelLatest.companies === 0
        ? []
        : panel
            .slice()
            .reverse()
            .map((sums) => ({
              revenueIndex: (sums.revenue / panelLatest.revenue) * 100,
              operating: share(sums, sums.operating),
              net: share(sums, sums.net),
              operatingCashFlow: sums.ocfCompanies > 0 ? share(sums, sums.ocf) : null,
            })),
  };
}
