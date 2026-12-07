import { companyRepository, disclosureRepository, industryRepository} from "@/lib/repositories";
import { INDUSTRY_LABELS} from "@/lib/industry-labels";
import { median} from "@/lib/industry-figures";
import { RELATIONSHIP_LABEL} from "@/components/company/related-companies";
import type { Company, FinancialRecord, IndustryId, RelationshipKind} from "@/types/company";
import type { Disclosure} from "@/types/disclosure";

/**
* Data assembly for the company-detail redesign preview (operator spec 2026-12-07,
* Editorial Financial Intelligence). Preview only: nothing here changes the public
* company page. Every figure is a printed filing figure from the registered entry,
* or arithmetic on printed figures of one year labelled 計算値 with its formula —
* the same rules as the public page (CLAUDE.md invariant 4). A block whose data
* the entry does not carry is null, and the preview draws no section for it.
*/

export type NetworkGroup = "取引先" | "関連企業" | "同業他社" | "その他のつながり";

export type PreviewData = {
id: string;
name: string;
officialName: string;
code: string;
listingsLabel: string;
industryName: string | null;
description: string | null;
updatedAt: string;
/**
* 基本情報 strip (mock elements, operator approval 2026-12-07): 設立・本社所在地・
* 資本金, each cell present only where the registered entry carries the fact —
* no 「（非公開）」 placeholder. 設立 is the earliest 沿革 event whose own title
* states a founding (the title is shown beside the year so the basis is visible);
* 資本金 is the printed 貸借対照表 line of the latest full statements, with its
* fiscal year. 本社所在地 has no structured field in the entry yet, so it is
* never drawn rather than guessed.
*/
profile: { label: string; value: string; sub: string | null}[];
/** Source line for the profile strip, null when the strip is empty. */
profileSourceNote: string | null;
humanCapital: {
fiscalYear: string;
salaryManYen: number | null;
tenureLabel: string | null;
tenureYears: number | null;
employeesFilingCompany: number | null;
employeesConsolidated: number | null;
consolidatedFiscalYear: string | null;
industryName: string;
industryMembers: number;
salaryMedianManYen: number | null;
salaryMedianMembers: number;
tenureMedianYears: number | null;
tenureMedianMembers: number;
sourceNote: string;
} | null;
segments: {
fiscalYear: string;
previousFiscalYear: string | null;
label: string;
profitLabel: string | null;
items: {
name: string;
amount: number;
sharePercent: number;
previousAmount: number | null;
profit: number | null;
profitMarginPercent: number | null;
}[];
total: number;
sourceNote: string;
} | null;
financials: {
revenueLabel: string;
profitLabel: string | null;
netIncomeLabel: string;
rows: {
fiscalYear: string;
revenue: number | null;
revenueYoYPercent: number | null;
profit: number | null;
profitYoYPercent: number | null;
netIncome: number | null;
netMarginPercent: number | null;
}[];
sourceNote: string;
} | null;
peers: {
industryName: string;
industryMembers: number;
rows: {
id: string;
name: string;
isSelf: boolean;
fiscalYear: string;
revenue: number | null;
netMarginPercent: number | null;
salaryManYen: number | null;
equityRatioPercent: number | null;
}[];
sourceNote: string;
} | null;
network: {
items: {
id: string;
name: string;
kind: RelationshipKind;
kindLabel: string;
/**
* Mock diagram grouping (operator approval 2026-12-07), mechanical from the
* registered relationship kind only: 取引先 (supplier/customer/business-partner),
* 関連企業 (parent/subsidiary/affiliate/other-affiliated-company/major-shareholder),
* 同業他社 (same-industry/competitor). Kinds that fit none of the three
* (technology/same-business-model) stay その他のつながり — never forced in.
*/
group: NetworkGroup;
description: string;
inbound: boolean;
industryId: IndustryId | null;
industryName: string | null;
}[];
sourceNote: string;
} | null;
/**
* Photographs (operator request 2026-12-07: 画像を積極的に挿入). Every image is an
* existing industry photograph (src/assets/industries, Unsplash/Pexels, sources in
* SOURCES.md beside them): the kind of work an industry does, never this company's
* own site or product, and captioned as an image wherever it appears. `industries`
* is the company's registered industries (header), `stages` the primary industry's
* structure categories with the ones this company is placed in marked.
*/
images: {
industries: { id: IndustryId; name: string; primary: boolean}[];
stages: { key: string; label: string; description: string; placed: boolean}[];
};
filings: {
disclosures: Disclosure[];
generatedAt: string;
sources: { title: string; publisher: string; url: string}[];
} | null;
};

const EXCHANGE_NAME: Record<Company["listings"][number]["exchange"], string> = {
tse: "東証",
nse: "名証",
fse: "福証",
sse: "札証",
};

const latestOf = (c: Company): FinancialRecord | undefined =>
[...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1);

const primaryIndustryId = (c: Company) =>
(c.industries.find((ref) => ref.primary)?? c.industries[0])?.industryId?? null;

function sourceNote(company: Company, sourceIds: readonly string[]): string {
const titles = [...new Set(sourceIds)]
.map((id) => company.sources.find((s) => s.id === id)?.title)
.filter((t): t is string => Boolean(t));
return titles.length > 0? `出典：${titles.join("／")}（EDINET）`: "出典：有価証券報告書（EDINET）";
}

const yoY = (now: number | null, before: number | null): number | null =>
now!== null && before!== null && before!== 0? ((now - before) / Math.abs(before)) * 100: null;

const ratioPercent = (numerator: number | null, denominator: number | null): number | null =>
numerator!== null && denominator!== null && denominator!== 0? (numerator / denominator) * 100: null;

export async function buildPreviewData(company: Company): Promise<PreviewData> {
const released = await companyRepository.list();
const industryId = primaryIndustryId(company);
const industryName = industryId? INDUSTRY_LABELS[industryId].name: null;
const members = industryId? released.filter((c) => primaryIndustryId(c) === industryId): [];
const latest = latestOf(company);

// --- 人的資本 (spec §3): workforce as printed for the filing company, beside the
// industry median of the same printed figure. No rank, no percentile.
let humanCapital: PreviewData["humanCapital"] = null;
if (company.workforce && industryName) {
const wf = company.workforce;
const salaries = members
.map((c) => c.workforce?.averageAnnualSalary?? null)
.filter((v): v is number => v!== null);
const tenures = members
.map((c) => {
const w = c.workforce;
if (!w || w.averageTenureYears === null) return null;
return w.averageTenureYears + (w.averageTenureMonths?? 0) / 12;
})
.filter((v): v is number => v!== null);
const tenureYears =
wf.averageTenureYears!== null? wf.averageTenureYears + (wf.averageTenureMonths?? 0) / 12: null;
humanCapital = {
fiscalYear: wf.fiscalYear,
salaryManYen: wf.averageAnnualSalary!== null? wf.averageAnnualSalary / 10_000: null,
tenureLabel:
wf.averageTenureYears!== null
? wf.averageTenureMonths
? `${wf.averageTenureYears}年${wf.averageTenureMonths}ヶ月`
: `${wf.averageTenureYears}年`
: null,
tenureYears,
employeesFilingCompany: wf.employees,
employeesConsolidated: latest?.employees?? null,
consolidatedFiscalYear: latest?.fiscalYear?? null,
industryName,
industryMembers: members.length,
salaryMedianManYen: median(salaries)!== null? median(salaries)! / 10_000: null,
salaryMedianMembers: salaries.length,
tenureMedianYears: median(tenures),
tenureMedianMembers: tenures.length,
sourceNote: `${sourceNote(company, wf.sourceIds)}（提出会社の状況）`,
};
}

// --- セグメント (spec §4)
let segments: PreviewData["segments"] = null;
if (company.segmentRevenue) {
const seg = company.segmentRevenue;
const total = seg.items.reduce((acc, i) => acc + i.amount, 0);
const nameOf = (businessId: string) =>
company.businesses.find((b) => b.id === businessId)?.name?? businessId;
segments = {
fiscalYear: seg.fiscalYear,
previousFiscalYear: seg.previous?.fiscalYear?? null,
label: seg.label,
profitLabel: seg.profit?.label?? null,
total,
items: seg.items.map((item) => {
const profitItem = seg.profit?.items.find((p) => p.businessId === item.businessId);
return {
name: nameOf(item.businessId),
amount: item.amount,
sharePercent: total > 0? (item.amount / total) * 100: 0,
previousAmount: seg.previous?.items.find((p) => p.businessId === item.businessId)?.amount?? null,
profit: profitItem?.profit?? null,
profitMarginPercent: profitItem? ratioPercent(profitItem.profit, profitItem.sales): null,
};
}),
sourceNote: `${sourceNote(company, seg.sourceIds)}`,
};
}

// --- 財務推移 (spec §5): the five printed years, oldest first.
let financials: PreviewData["financials"] = null;
const sorted = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
if (sorted.length > 0 && latest) {
financials = {
revenueLabel: latest.revenueLabel,
profitLabel: latest.profitLabel,
netIncomeLabel: latest.netIncomeLabel,
rows: sorted.map((record, i) => {
const before = i > 0? sorted[i - 1]: undefined;
return {
fiscalYear: record.fiscalYear,
revenue: record.revenue,
revenueYoYPercent: before? yoY(record.revenue, before.revenue): null,
profit: record.profit,
profitYoYPercent: before? yoY(record.profit, before.profit): null,
netIncome: record.netIncome,
netMarginPercent: ratioPercent(record.netIncome, record.revenue),
};
}),
sourceNote: sourceNote(company, [...new Set(sorted.flatMap((r) => r.sourceIds))]),
};
}

// --- 業界・競合比較 (spec §6): the companies nearest this one by latest revenue
// inside its primary industry — a stated, mechanical selection, not a judgement
// of who the rivals are. Each row is that company's own latest printed year.
let peers: PreviewData["peers"] = null;
if (industryName && members.length >= 3 && latest?.revenue!= null) {
const ranked = members
.map((c) => ({ c, r: latestOf(c)}))
.filter((x): x is { c: Company; r: FinancialRecord} => x.r!== undefined && x.r.revenue!== null)
.sort((a, b) => b.r.revenue! - a.r.revenue!);
const selfIndex = ranked.findIndex((x) => x.c.id === company.id);
if (selfIndex >= 0) {
const start = Math.min(Math.max(selfIndex - 2, 0), Math.max(ranked.length - 5, 0));
const windowRows = ranked.slice(start, start + 5);
peers = {
industryName,
industryMembers: members.length,
rows: windowRows.map(({ c, r}) => ({
id: c.id,
name: c.name,
isSelf: c.id === company.id,
fiscalYear: r.fiscalYear,
revenue: r.revenue,
netMarginPercent: ratioPercent(r.netIncome, r.revenue),
salaryManYen:
c.workforce?.averageAnnualSalary!= null? c.workforce.averageAnnualSalary / 10_000: null,
equityRatioPercent: ratioPercent(r.netAssets, r.totalAssets),
})),
sourceNote: "出典：各社の有価証券報告書（EDINET）最新期。純利益率・自己資本比率は印字値からの計算値。",
};
}
}

// --- 企業間ネットワーク (spec §7): only relationships a filing states.
const outgoing = new Map(
(await companyRepository.getMany(company.relatedCompanies.map((r) => r.companyId))).map((c) => [c.id, c]),
);
const inbound = (await companyRepository.listRelatingTo(company.id)).filter(
({ company: other}) => other.id!== company.id,
);
const NETWORK_GROUP: Record<RelationshipKind, NetworkGroup> = {
supplier: "取引先",
customer: "取引先",
"business-partner": "取引先",
parent: "関連企業",
subsidiary: "関連企業",
affiliate: "関連企業",
"other-affiliated-company": "関連企業",
"major-shareholder": "関連企業",
"same-industry": "同業他社",
competitor: "同業他社",
technology: "その他のつながり",
"same-business-model": "その他のつながり",
};
const networkItem = (related: Company, kind: RelationshipKind, description: string, inbound: boolean) => {
const relatedIndustryId = primaryIndustryId(related);
return {
id: related.id,
name: related.name,
kind,
kindLabel: RELATIONSHIP_LABEL[kind],
group: NETWORK_GROUP[kind],
description,
inbound,
industryId: relatedIndustryId,
industryName: relatedIndustryId? INDUSTRY_LABELS[relatedIndustryId].name: null,
};
};
const networkItems = [
...company.relatedCompanies.flatMap((relation) => {
const related = outgoing.get(relation.companyId);
return related
? [networkItem(related, relation.relationship, relation.description, false)]
: [];
}),
...inbound.map(({ company: other, relation}) =>
networkItem(other, relation.relationship, relation.description, true),
),
];
const network: PreviewData["network"] =
networkItems.length > 0
? {
items: networkItems,
sourceNote: "出典：有価証券報告書（EDINET）に書かれた関係のみ。「ほかの会社の項目に記載」は相手側の報告書に基づく関係。",
}
: null;

// --- 一次資料 (spec §8): recent EDINET filings (JCE-225) and the entry's sources.
const disclosures = await disclosureRepository.list(company.id);
const filings: PreviewData["filings"] =
disclosures.length > 0 || company.sources.length > 0
? {
disclosures,
generatedAt: await disclosureRepository.generatedAt(),
sources: company.sources.map((s) => ({ title: s.title, publisher: s.publisher, url: s.url})),
}
: null;

// --- 写真: registered industries for the header, and the primary industry's
// structure categories for the work band. A company placed in no category
// still shows the band unmarked; an industry without categories shows none.
const industry = industryId? await industryRepository.get(industryId): null;
const images: PreviewData["images"] = {
industries: company.industries.map((ref) => ({
id: ref.industryId,
name: INDUSTRY_LABELS[ref.industryId].name,
primary: ref.primary === true || ref.industryId === industryId,
})),
stages: (industry?.categories?? []).map((category) => ({
key: `${industry!.id}/${category.id}`,
label: category.name,
// First sentence of the category's own description, for the 事業領域 card.
description: category.description.split("。")[0] + "。",
placed: category.companyIds.includes(company.id),
})),
};

// --- 基本情報 strip: only facts the entry itself carries (see PreviewData.profile).
const profile: PreviewData["profile"] = [];
const founding = [...company.history]
.sort((a, b) => a.year - b.year)
.find((event) => event.title.includes("設立"));
if (founding) {
profile.push({ label: "設立", value: `${founding.year}年`, sub: founding.title});
}
const latestStatements = [...(company.financialStatements?? [])]
.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
.at(-1);
const shareCapital = latestStatements?.balanceSheet.find((line) => line.role === "share-capital");
if (latestStatements && shareCapital) {
profile.push({
label: "資本金",
value: `${(shareCapital.amount / 100_000_000).toLocaleString("ja-JP", { maximumFractionDigits: 1})}億円`,
sub: `${latestStatements.fiscalYear} 貸借対照表`,
});
}
const profileSourceNote =
profile.length > 0
? "出典：設立は沿革の記載、資本金は有価証券報告書（EDINET）の貸借対照表。本社所在地は登録データに項目がないため表示していません。"
: null;

return {
id: company.id,
name: company.name,
officialName: company.officialName,
code: company.code,
listingsLabel: company.listings
.map((l) => `${EXCHANGE_NAME[l.exchange]}${l.market?? ""}`)
.join("・"),
industryName,
description: company.description,
updatedAt: company.updatedAt,
profile,
profileSourceNote,
humanCapital,
segments,
financials,
peers,
network,
filings,
images,
};
}
