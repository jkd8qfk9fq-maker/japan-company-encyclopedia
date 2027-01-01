import { tseDelistingOf } from "@/lib/tse-delistings";
import { companyIdentifierRepository, companyRepository, disclosureRepository, headquartersRepository, industryRepository, translationRepository} from "@/lib/repositories";
import { UI_DICTIONARY_EN} from "@/lib/ui-dictionary-en";
import { hasCompanyLogo} from "@/lib/company-logos";
import { comparableYears} from "@/lib/financial-history";
import { changeBetween} from "@/lib/financial-summary";
import { isFilingCompanyOnly, scopeLabel} from "@/lib/company-metrics";
import { toPlainText} from "@/lib/rich-text";
import type { Message} from "@/lib/i18n";
import { displayCompanyName, formerName} from "@/lib/company-name";
import { profitBridge, salesBridge, segmentChange, type BridgeBar} from "@/lib/segment-change";
import { INDUSTRY_LABELS} from "@/lib/industry-labels";
import { median} from "@/lib/industry-figures";
import { RELATIONSHIP_LABEL} from "@/components/company/related-companies";
import type { Company, FinancialRecord, IndustryId, RelationshipKind} from "@/types/company";
import type { Disclosure} from "@/types/disclosure";

/**
* Data assembly for the company detail page (operator spec 2026-12-07, Editorial
* Financial Intelligence; applied to the public company page 2026-12-08, JCE-231). Every figure is a printed filing figure from the registered entry,
* or arithmetic on printed figures of one year labelled 計算値 with its formula —
* the same rules as the public page (CLAUDE.md invariant 4). A block whose data
* the entry does not carry is null, and the page draws no section for it.
*/

export type NetworkGroup = "取引先" | "関連企業" | "同業他社" | "その他のつながり";

export type CompanyDetailData = {
id: string;
name: string;
nameEn: string | null;
shortNameEn: string | null;
/**
* Whether the company has a logo at /companies/<id>/logo.webp (JCE-320改). Decided here on the
* server so the registry stays out of the client bundle; the hero shows the initial otherwise.
*/
hasLogo: boolean;
officialName: string;
/** The former name the cover prints after the name (JCE-350); null when it prints none, or something else. */
formerName: { ja: string; en: string } | null;
/** JCE-359: the name EDINET lists now, where the company took another after the filing this entry is made from. */
currentName: { ja: string; en: string; asOf: string } | null;
/** The numbers public registers know the company by, as they print them. */
identifiers: { label: string; labelEn: string; value: string }[];
code: string;
listingsLabel: string;
listingsLabelEn: string;
/** The Tokyo exchange's delisting date, when JPX's list names the company (JCE-381). */
delisting: ReturnType<typeof tseDelistingOf>;
industryName: string | null;
industryNameEn: string | null;
description: string | null;
descriptionEn: string | null;
figuresOnly: boolean;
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
profile: { label: string; labelEn: string; value: string; valueEn: string; sub: string | null; subEn: string | null}[];
/** Source line for the profile strip, null when the strip is empty. */
profileSourceNote: Message | null;
humanCapital: {
fiscalYear: string;
salaryManYen: number | null;
tenureLabel: string | null;
tenureLabelEn: string | null;
tenureYears: number | null;
/** JCE-261: 平均年齢・人的資本開示の各比率（提出会社、印字どおり）。無い項目は null で欄ごと出さない。 */
ageLabel: string | null;
ageLabelEn: string | null;
femaleManagerPercent: number | null;
maleChildcareLeavePercent: number | null;
maleChildcareLeaveMethod: "childcare-leave" | "childcare-leave-etc" | "womens-act" | null;
genderWageGapPercent: number | null;
employeesFilingCompany: number | null;
employeesConsolidated: number | null;
consolidatedFiscalYear: string | null;
industryName: string;
industryNameEn: string;
industryMembers: number;
salaryMedianManYen: number | null;
salaryMedianMembers: number;
tenureMedianYears: number | null;
tenureMedianMembers: number;
sourceNote: Message;
} | null;
segments: {
fiscalYear: string;
previousFiscalYear: string | null;
label: string;
labelEn: string;
profitLabel: string | null;
profitLabelEn: string | null;
items: {
name: string;
nameEn?: string | null;
amount: number;
sharePercent: number;
previousAmount: number | null;
profit: number | null;
profitMarginPercent: number | null;
capex: number | null;
}[];
/** The segment note's own name for the investment figure; null when the note prints none. */
capexLabel: string | null;
/** JCE-360: how the segment total moved, and how the businesses' profit meets the group's. */
salesBridge: BridgeBar[] | null;
profitBridge: BridgeBar[] | null;
total: number;
sourceNote: Message;
} | null;
financials: {
revenueLabel: string;
revenueLabelEn: string;
profitLabel: string | null;
profitLabelEn: string | null;
netIncomeLabel: string;
netIncomeLabelEn: string;
rows: {
fiscalYear: string;
revenue: number | null;
revenueYoYPercent: number | null;
profit: number | null;
profitYoYPercent: number | null;
netIncome: number | null;
netMarginPercent: number | null;
}[];
sourceNote: Message;
/** 連結 or 単体, from the years shown (JCE-460). */
scope: { ja: string; en: string};
} | null;
peers: {
industryName: string;
industryNameEn: string;
industryMembers: number;
rows: {
id: string;
name: string;
isSelf: boolean;
fiscalYear: string;
revenue: number | null;
netMarginPercent: number | null;
salaryManYen: number | null;
}[];
/** JCE-278: net margin of every primary-industry member that prints both
* figures, for the box plot with dot distribution (self marked). */
marginPoints: { id: string; name: string; marginPercent: number; isSelf: boolean}[];
sourceNote: Message;
} | null;
network: {
items: {
id: string;
name: string;
kind: RelationshipKind;
kindLabel: string;
kindLabelEn: string;
/**
* Mock diagram grouping (operator approval 2026-12-07), mechanical from the
* registered relationship kind only: 取引先 (supplier/customer/business-partner),
* 関連企業 (parent/subsidiary/affiliate/other-affiliated-company/major-shareholder),
* 同業他社 (same-industry/competitor). Kinds that fit none of the three
* (technology/same-business-model) stay その他のつながり — never forced in.
*/
group: NetworkGroup;
description: string;
descriptionEn: string | null;
inbound: boolean;
industryId: IndustryId | null;
industryName: string | null;
industryNameEn: string | null;
}[];
sourceNote: Message;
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
industries: { id: IndustryId; name: string; nameEn: string; primary: boolean}[];
stages: { key: string; label: string; labelEn: string | null; description: string; descriptionEn: string | null; placed: boolean}[];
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

function sourceNote(company: Company, sourceIds: readonly string[]): Message {
const titles = [...new Set(sourceIds)]
.map((id) => company.sources.find((s) => s.id === id)?.title)
.filter((t): t is string => Boolean(t));
return titles.length > 0
? { ja: `出典：${titles.join("／")}（EDINET）`, en: `Source: ${titles.join(" / ")} (EDINET)`}
: { ja: "出典：有価証券報告書（EDINET）", en: "Source: Annual securities report (EDINET)"};
}

const labelEn = (ja: string): string => UI_DICTIONARY_EN[ja]?? ja;

const RELATIONSHIP_LABEL_EN: Record<RelationshipKind, string> = {
"same-industry": "Same industry",
competitor: "Competitor",
supplier: "Supplier",
customer: "Customer",
technology: "Technology link",
"same-business-model": "Similar business model",
"business-partner": "Business partner",
parent: "Parent company",
subsidiary: "Subsidiary",
affiliate: "Affiliate",
"other-affiliated-company": "Other affiliated company",
"major-shareholder": "Major shareholder",
};

const EXCHANGE_NAME_EN: Record<Company["listings"][number]["exchange"], string> = {
tse: "TSE",
nse: "NSE",
fse: "FSE",
sse: "SSE",
};

function marketEn(market: string | undefined | null): string {
if (!market) return "";
const m = market.normalize("NFKC").replace(/市場$/, "");
const names: Record<string, string> = { プライム: "Prime", スタンダード: "Standard", グロース: "Growth", プレミア: "Premier", メイン: "Main", ネクスト: "Next", "Q-Board": "Q-Board", アンビシャス: "Ambitious", 本則: "Main Board", "TOKYO PRO Market": "TOKYO PRO Market"};
return names[m]?? market;
}

/**
* 前期比 under the one rule every other block follows (JCE-047, JCE-456): only between comparable years, and never on a
* base of zero or below — a loss turning into a profit is not a percentage.
*/
function yoY(record: FinancialRecord, before: FinancialRecord | undefined, key: "revenue" | "profit"): number | null {
if (!before || !comparableYears(before, record, key === "revenue")) return null;
const change = changeBetween(record[key], before[key]);
return change === null? null: change * 100;
}

const ratioPercent = (numerator: number | null, denominator: number | null): number | null =>
numerator!== null && denominator!== null && denominator!== 0? (numerator / denominator) * 100: null;

export async function buildCompanyDetailData(company: Company): Promise<CompanyDetailData> {
const released = await companyRepository.list();
const industryId = primaryIndustryId(company);
const industryName = industryId? INDUSTRY_LABELS[industryId].name: null;
const industryNameEn = industryId? INDUSTRY_LABELS[industryId].nameEn: null;
const members = industryId? released.filter((c) => primaryIndustryId(c) === industryId): [];
const latest = latestOf(company);

// --- 人的資本 (spec §3): workforce as printed for the filing company, beside the
// industry median of the same printed figure. No rank, no percentile.
let humanCapital: CompanyDetailData["humanCapital"] = null;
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
ageLabel:
wf.averageAgeYears!= null
? wf.averageAgeMonths
? `${wf.averageAgeYears}歳${wf.averageAgeMonths}ヶ月`
: `${wf.averageAgeYears}歳`
: null,
ageLabelEn:
wf.averageAgeYears!= null
? wf.averageAgeMonths
? `${wf.averageAgeYears} yrs ${wf.averageAgeMonths} mos`
: `${wf.averageAgeYears} yrs`
: null,
femaleManagerPercent: wf.femaleManagerRatio!= null? Math.round(wf.femaleManagerRatio * 1000) / 10: null,
maleChildcareLeavePercent: wf.maleChildcareLeaveRatio!= null? Math.round(wf.maleChildcareLeaveRatio * 1000) / 10: null,
maleChildcareLeaveMethod: wf.maleChildcareLeaveMethod?? null,
genderWageGapPercent: wf.genderWageGapRatio!= null? Math.round(wf.genderWageGapRatio * 1000) / 10: null,
tenureLabelEn:
wf.averageTenureYears!== null
? wf.averageTenureMonths
? `${wf.averageTenureYears} yrs ${wf.averageTenureMonths} mos`
: `${wf.averageTenureYears} yrs`
: null,
employeesFilingCompany: wf.employees,
// A company without consolidated statements has one count, its own; it is already shown as 提出会社 (JCE-460).
employeesConsolidated: latest && !isFilingCompanyOnly(latest) ? latest.employees : null,
consolidatedFiscalYear: latest?.fiscalYear?? null,
industryName,
industryNameEn: industryNameEn!,
industryMembers: members.length,
salaryMedianManYen: median(salaries)!== null? median(salaries)! / 10_000: null,
salaryMedianMembers: salaries.length,
tenureMedianYears: median(tenures),
tenureMedianMembers: tenures.length,
sourceNote: (() => { const n = sourceNote(company, wf.sourceIds); return { ja: `${n.ja}（提出会社の状況）`, en: `${n.en} (filing company)`}; })(),
};
}

// --- セグメント (spec §4)
let segments: CompanyDetailData["segments"] = null;
if (company.segmentRevenue) {
const seg = company.segmentRevenue;
const total = seg.items.reduce((acc, i) => acc + i.amount, 0);
const nameOf = (businessId: string) =>
company.businesses.find((b) => b.id === businessId)?.name?? businessId;
const change = segmentChange(company);
segments = {
capexLabel: seg.capex?.label?? null,
salesBridge: change? salesBridge(change): null,
profitBridge: profitBridge(company),
fiscalYear: seg.fiscalYear,
previousFiscalYear: seg.previous?.fiscalYear?? null,
label: seg.label,
labelEn: labelEn(seg.label),
profitLabel: seg.profit?.label?? null,
profitLabelEn: seg.profit?.label? labelEn(seg.profit.label): null,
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
capex: seg.capex?.items.find((p) => p.businessId === item.businessId)?.amount?? null,
};
}),
sourceNote: sourceNote(company, seg.sourceIds),
};
}

// --- 財務推移 (spec §5): the five printed years, oldest first. JCE-283: older
// years of the long history do not widen this block; they have their own.
let financials: CompanyDetailData["financials"] = null;
const sorted = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-5);
if (sorted.length > 0 && latest) {
financials = {
scope: scopeLabel(sorted),
revenueLabel: latest.revenueLabel,
revenueLabelEn: labelEn(latest.revenueLabel),
profitLabel: latest.profitLabel,
profitLabelEn: latest.profitLabel? labelEn(latest.profitLabel): null,
netIncomeLabel: latest.netIncomeLabel,
netIncomeLabelEn: labelEn(latest.netIncomeLabel),
rows: sorted.map((record, i) => {
const before = i > 0? sorted[i - 1]: undefined;
return {
fiscalYear: record.fiscalYear,
revenue: record.revenue,
revenueYoYPercent: yoY(record, before, "revenue"),
profit: record.profit,
profitYoYPercent: yoY(record, before, "profit"),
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
let peers: CompanyDetailData["peers"] = null;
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
industryNameEn: industryNameEn!,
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
})),
marginPoints: members.flatMap((c) => {
const r = latestOf(c);
return r && r.revenue!== null && r.revenue > 0 && r.netIncome!== null
? [{ id: c.id, name: c.name, marginPercent: (r.netIncome / r.revenue) * 100, isSelf: c.id === company.id}]
: [];
}),
sourceNote: { ja: "出典：各社の有価証券報告書（EDINET）最新期。純利益率は印字値からの計算値。", en: "Source: each company's latest annual securities report (EDINET). Net margin is computed from printed figures."},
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
kindLabelEn: RELATIONSHIP_LABEL_EN[kind],
group: NETWORK_GROUP[kind],
description: toPlainText(description),
descriptionEn: null,
inbound,
industryId: relatedIndustryId,
industryName: relatedIndustryId? INDUSTRY_LABELS[relatedIndustryId].name: null,
industryNameEn: relatedIndustryId? INDUSTRY_LABELS[relatedIndustryId].nameEn: null,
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
const network: CompanyDetailData["network"] =
networkItems.length > 0
? {
items: networkItems,
sourceNote: { ja: "出典：有価証券報告書（EDINET）に書かれた関係のみ。「ほかの会社の項目に記載」は相手側の報告書に基づく関係。", en: "Source: only relationships stated in annual securities reports (EDINET). \"Listed in another company's entry\" means the relationship comes from the other company's report."},
}
: null;

const registered = await companyIdentifierRepository.get(company.id);
const registerDates = await companyIdentifierRepository.asOf();

// --- 一次資料 (spec §8): recent EDINET filings (JCE-225) and the entry's sources.
const disclosures = await disclosureRepository.list(company.id);
const filings: CompanyDetailData["filings"] =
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
const images: CompanyDetailData["images"] = {
industries: company.industries.map((ref) => ({
id: ref.industryId,
name: INDUSTRY_LABELS[ref.industryId].name,
nameEn: INDUSTRY_LABELS[ref.industryId].nameEn,
primary: ref.primary === true || ref.industryId === industryId,
})),
stages: (industry?.categories?? []).map((category) => ({
key: `${industry!.id}/${category.id}`,
label: category.name,
labelEn: null,
// First sentence of the category's own description, for the business-detail disclosure.
description: category.description.split("。")[0] + "。",
descriptionEn: null,
placed: category.companyIds.includes(company.id),
})),
};

// --- 基本情報 strip: only facts the entry itself carries (see CompanyDetailData.profile).
const profile: CompanyDetailData["profile"] = [];
const founding = [...company.history]
.sort((a, b) => a.year - b.year)
.find((event) => event.title.includes("設立"));
if (founding) {
profile.push({ label: "設立", labelEn: "Founded", value: `${founding.year}年`, valueEn: `${founding.year}`, sub: founding.title, subEn: null});
}
const latestStatements = [...(company.financialStatements?? [])]
.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
.at(-1);
const shareCapital = latestStatements?.balanceSheet.find((line) => line.role === "share-capital");
// A balance sheet in 百万円 prints a capital below one million as 0: that is a rounding, not a capital of nothing (JCE-428).
if (latestStatements && shareCapital && shareCapital.amount > 0) {
profile.push({
label: "資本金",
labelEn: "Capital stock",
value: shareCapital.amount < 10_000_000
? `${(shareCapital.amount / 10_000).toLocaleString("ja-JP", { maximumFractionDigits: 1})}万円`
: `${(shareCapital.amount / 100_000_000).toLocaleString("ja-JP", { maximumFractionDigits: 1})}億円`,
valueEn: `¥${(shareCapital.amount / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1})}M`,
sub: `${latestStatements.fiscalYear} 貸借対照表`,
subEn: `${latestStatements.fiscalYear} balance sheet`,
});
}
// 本社所在地 (mock cell): prefecture + municipality from the EDINET code list
// derivation (headquartersRepository), shown only where placed without guessing.
const headquarters = await headquartersRepository.get(company.id);
if (headquarters) {
profile.splice(1, 0, {
label: "本社所在地",
labelEn: "Head office",
value: `${headquarters.prefecture}${headquarters.municipality}`,
valueEn: `${headquarters.municipality}, ${headquarters.prefecture}`,
sub: null,
subEn: null,
});
}
const profileSourceNote: Message | null =
profile.length > 0
? {
ja: "出典：設立は沿革の記載、本社所在地はEDINETコード一覧の所在地（都道府県・市区町村のみ）、資本金は有価証券報告書（EDINET）の貸借対照表。",
en: "Source: founding from the entry's history, head office from the EDINET code list location (prefecture and municipality only), capital stock from the balance sheet in the annual securities report (EDINET).",
}
: null;

// English reference translations (JCE-128) for entry prose shown here; absent
// translation leaves the Japanese in both languages, as elsewhere on the page.
for (const bar of [...(segments?.salesBridge?? []), ...(segments?.profitBridge?? [])]) {
if (bar.kind === "step") bar.nameEn??= (await translationRepository.find("en", bar.name))?? undefined;
}
for (const item of segments?.items?? []) item.nameEn = await translationRepository.find("en", item.name);
const descriptionEn = company.description
? await translationRepository.find("en", company.description)
: null;
for (const stage of images.stages) {
stage.labelEn = await translationRepository.find("en", stage.label);
stage.descriptionEn = await translationRepository.find("en", stage.description);
}
if (network) {
for (const item of network.items) {
item.descriptionEn = await translationRepository.find("en", item.description);
}
}

return {
id: company.id,
name: company.name,
nameEn: company.nameEn?? null,
shortNameEn: company.shortNameEn?? null,
hasLogo: hasCompanyLogo(company.id),
officialName: company.officialName,
formerName: formerName(company),
currentName: registered?.currentName
? { ja: displayCompanyName(registered.currentName), en: displayCompanyName(registered.currentNameEn ?? registered.currentName), asOf: registerDates.names }
: null,
identifiers: [
{ label: "証券コード", labelEn: "Securities code", value: company.code },
...(company.edinetCode ? [{ label: "EDINETコード", labelEn: "EDINET code", value: company.edinetCode }] : []),
...(company.corporateNumber ? [{ label: "法人番号", labelEn: "Corporate number", value: company.corporateNumber }] : []),
...(registered?.lei ? [{ label: "LEI", labelEn: "LEI", value: registered.lei }] : []),
],
code: company.code,
listingsLabel: company.listings
.map((l) => `${EXCHANGE_NAME[l.exchange]}${l.market?? ""}`)
.join("・"),
delisting: tseDelistingOf(company.id),
listingsLabelEn: company.listings
.map((l) => [EXCHANGE_NAME_EN[l.exchange], marketEn(l.market)].filter(Boolean).join(" "))
.join(", "),
industryName,
industryNameEn,
description: company.description? toPlainText(company.description): null,
descriptionEn,
figuresOnly: company.status.state === "figures-only",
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
