import { companyMetrics} from "@/lib/company-metrics";
import { oddPeriodMonths } from "@/lib/fiscal-period";
import { revenueGrowth5y} from "@/lib/industry-figures";
import { compareShardOf, type CompareIndex, type CompareLightIndex, type CompareRow, type CompareShard} from "@/lib/compare";
import type { Company, StatementLine, StatementRole} from "@/types/company";

const round1 = (value: number) => Math.round(value * 10) / 10;

function statementLine(lines: StatementLine[] | undefined, role: StatementRole): StatementLine | null {
return lines?.find((line) => line.role === role)?? null;
}

/** SERVER ONLY (build time): one row per released company, from the figures its page already shows. */
export function compareRow(company: Company, industryName: (id: string) => string | null): CompareRow {
const years = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
const latest = years.at(-1)?? null;
const metrics = companyMetrics(company);
const growth = revenueGrowth5y(company);
const months = oddPeriodMonths(company);
const primary = company.industries.find((r) => r.primary)?? company.industries[0];
const source = latest?.sourceIds.map((id) => company.sources.find((s) => s.id === id)).find((s) => s!== undefined)?? null;

// 就活生モード (JCE-260): of the 提出会社 as printed. Tenure keeps the filing's own
// years/months for the label; the bar reads the total in years.
const workforce = company.workforce?? null;
const tenure =
workforce?.averageTenureYears!= null
? workforce.averageTenureYears + (workforce.averageTenureMonths?? 0) / 12
: null;
const age =
workforce?.averageAgeYears!= null
? workforce.averageAgeYears + (workforce.averageAgeMonths?? 0) / 12
: null;
const percentOf = (ratio: number | null | undefined) => (ratio!= null? round1(ratio * 100): null);
const employees = latest?.employees?? null;
const parentEmployees = workforce?.employees?? null;
const perEmployee = (value: number | null | undefined) =>
value!= null && employees!== null && employees > 0? Math.round(value / employees): null;

// 投資家モード (JCE-260): 営業利益・営業CF・投資CF from the detailed statements of the latest year
// only. A statement block of an older year is left out whole rather than mixed into this row.
const statement =
latest === null
? null
: ([...(company.financialStatements?? [])].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1)?? null);
const sameYear = statement!== null && latest!== null && statement.periodEnd === latest.periodEnd? statement: null;
const operating = statementLine(sameYear?.incomeStatement, "operating-income");
const operatingCashFlow = statementLine(sameYear?.cashFlowStatement, "operating-cash-flow")?.amount?? null;
const investingCashFlow = statementLine(sameYear?.cashFlowStatement, "investing-cash-flow")?.amount?? null;

return {
id: company.id,
name: company.name,
industry: primary? industryName(primary.industryId): null,
fiscalYear: latest?.fiscalYear?? null,
...(months!== null? { months}: {}),
revenue: latest?.revenue?? null,
revenueLabel: latest?.revenueLabel?? null,
netIncome: latest?.netIncome?? null,
netIncomeLabel: latest?.netIncomeLabel?? null,
netMargin: metrics?.netProfitMargin?.percent?? null,
growth5y: growth === null? null: Math.round(growth * 100) / 100,
growthFrom: growth === null? null: (years.at(-5)?.fiscalYear?? null),
overseas: metrics?.overseasSalesRatio?.percent?? null,
...(company.regionalRevenueAbsence? { overseasAbsence: company.regionalRevenueAbsence.reason}: {}),
employees,
salary: workforce?.averageAnnualSalary?? null,
tenure,
tenureYears: workforce?.averageTenureYears?? null,
tenureMonths: workforce?.averageTenureMonths?? null,
age,
ageYears: workforce?.averageAgeYears?? null,
ageMonths: workforce?.averageAgeMonths?? null,
femaleManagerRatio: percentOf(workforce?.femaleManagerRatio),
maleChildcareLeaveRatio: percentOf(workforce?.maleChildcareLeaveRatio),
genderWageGapRatio: percentOf(workforce?.genderWageGapRatio),
parentEmployees,
parentRatio:
parentEmployees!== null && employees!== null && employees > 0? round1((parentEmployees / employees) * 100): null,
revenuePerEmployee: perEmployee(latest?.revenue),
netIncomePerEmployee: perEmployee(latest?.netIncome),
operatingIncome: operating?.amount?? null,
operatingIncomeLabel: operating?.label?? null,
operatingMargin:
operating!== null && latest?.revenue!= null && latest.revenue > 0
? round1((operating.amount / latest.revenue) * 100)
: null,
operatingCashFlow,
freeCashFlow: operatingCashFlow!== null && investingCashFlow!== null? operatingCashFlow + investingCashFlow: null,
equityRatio:
latest?.netAssets!= null && latest?.totalAssets!= null && latest.totalAssets > 0
? round1((latest.netAssets / latest.totalAssets) * 100)
: null,
netAssetsLabel: latest?.netAssetsLabel?? null,
dividendPerShare: company.shareFacts?.dividendPerShare?? null,
rdRatio: metrics?.rdRatio?.percent?? null,
source: source? { title: source.title, url: source.url}: null,
};
}

export function buildCompareIndex(companies: Company[], industryName: (id: string) => string | null, asOf: string): CompareIndex {
return { asOf, rows: companies.map((c) => compareRow(c, industryName))};
}

/** The light index (JCE-149): the same rows, cut down to what searching and peer suggestions read. */
export function buildCompareLightIndex(companies: Company[], industryName: (id: string) => string | null, asOf: string): CompareLightIndex {
return {
asOf,
rows: companies.map((c) => {
const r = compareRow(c, industryName);
return { id: r.id, name: r.name, industry: r.industry, revenue: r.revenue};
}),
};
}

/** One shard of the full rows (JCE-149): only the companies whose id hashes to `shard`. */
export function buildCompareShard(companies: Company[], industryName: (id: string) => string | null, asOf: string, shard: number): CompareShard {
return { asOf, rows: companies.filter((c) => compareShardOf(c.id) === shard).map((c) => compareRow(c, industryName))};
}
