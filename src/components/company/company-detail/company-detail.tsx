"use client";

import Image from "next/image";
import Link from "next/link";
import { INDUSTRY_IMAGES} from "@/assets/industries";
import { pickIndustryImage} from "@/assets/industries/variants";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode} from "react";
import { FavoriteButton} from "@/components/company/favorite-button";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { companyInitial} from "@/components/company/company-mark";
import { CompanyLogoNote} from "@/components/company/company-logo-note";
import { PageAnnotations, type AnnotationGroup} from "@/components/annotations/page-annotations";
import { StackedRows, shortFiscalYear} from "@/components/company/stacked-rows";
import { DisclosureTimeline} from "@/components/company/disclosure-timeline";
import { FilingChanges} from "@/components/company/filing-changes";
import { FilingNotes } from "@/components/company/filing-notes";
import { RegistrationGate} from "@/components/company/registration-gate";
import { useRegistration} from "@/lib/plan";
import { tabForPanel, visibleCompanyTabs, type CompanyTabId} from "@/lib/company-tabs";
import { SegmentBridge} from "@/components/company/segment-bridge";
import { MarginDistribution, SegmentTreemap} from "@/components/charts/chart-types";
import { formatDateEn, formatDateJa, formatYen} from "@/lib/utils/format";
import { T} from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { figureEn } from "@/lib/figure-en";
import { displayCompanyName } from "@/lib/company-name";
import type { CompanyDetailData} from "./detail-data";
import styles from "./company-detail.module.css";

/** Bilingual interface text (JCE-123): both languages render, CSS shows the reader's. */
// A fiscal year inside an English sentence is printed in Japanese in the data; it is put in English here, in one place (JCE-479).
const B = (ja: string, en: string) => <T m={{ ja, en: en.replace(/\d{4}年\d{1,2}月期/g, figureEn)}} />;

/**
* Company detail page (operator spec 2026-12-07, applied to production 2026-12-08, JCE-231). Eight sections,
* printed filing figures only, every chart paired with its table. Annotations
* (source lines, target periods, formulas, image captions) are consolidated
* at the very bottom of the page (operator instruction 2026-12-08), grouped by
* section in PageAnnotations; the body carries no notes. Deliberate departures from the mock, per the operator's
* corrections: no culture quadrant / review axis, no 平均残業時間 (not printed in
* the filing), no 業界内順位 — the industry comparison is a median bar whose
* legend swatch is the same token as the bar. The mode tabs reorder the lead
* group and swap the summary strip; all sections stay on the page in both modes.
* Photographs (operator request 2026-12-07) are the existing industry images
* only — the kind of work, never this company's site or product — and never in
* the chart/table sections where they would compete with the figures. The mock
* fidelity pass (same day) makes 事業領域 a text-card grid like the mock and
* keeps photographs in the full-width header and network thumbnails.
*
* Header photograph (operator instruction 2026-12-08): the industry photograph
* now sits behind the company name block so the industry reads at a glance,
* with the structure-category mini-map marking where this company sits. This
* overrides the standing design principle against photo headers with overlaid
* type, by the operator's explicit instruction; readability is kept by a dark
* navy overlay whose weakest point still holds white type above WCAG AA
* against a pure-white photograph, in both colour modes. The header image is
* picked deterministically by company id from the primary industry's pool
* (src/assets/industries/variants.ts).
*/

type Mode = "job" | "investor";

const grouped = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0});

/** 億円, ▲ for minus — the disclosure sign convention used across the site. */
function oku(value: number | null): string {
if (value === null) return "—";
const sign = value < 0? "▲": "";
return `${sign}${grouped.format(Math.round(Math.abs(value) / 100_000_000))}`;
}

function percent(value: number | null, digits = 1): string {
if (value === null) return "—";
const sign = value < 0? "▲": "";
return `${sign}${Math.abs(value).toFixed(digits)}%`;
}

function signedPercent(value: number | null): string {
if (value === null) return "—";
return value < 0? `▲${Math.abs(value).toFixed(1)}%`: `+${value.toFixed(1)}%`;
}

function manYen(value: number | null): ReactNode {
if (value === null) return "—";
const n = value.toLocaleString("ja-JP", { maximumFractionDigits: 1});
const k = Math.round(value * 10).toLocaleString("ja-JP");
return B(`${n}万円`, `¥${k}k`);
}

type JaEn = { ja: string; en: string };

/** 億円 in Japanese, ¥bn to one decimal in English — the same 0.1bn precision. */
function okuText(value: number): JaEn {
const sign = value < 0? "▲": "";
const bn = (Math.round(Math.abs(value) / 100_000_000) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1});
return { ja: `${oku(value)}億円`, en: `${sign}¥${bn}bn`};
}

/** A difference rounded to one decimal, + / ▲ by the sign of the rounded value. */
function signedDiff(value: number): { text: string; sign: number } {
const rounded = Math.round(value * 10) / 10;
const body = Math.abs(rounded).toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1});
return { text: rounded > 0? `+${body}`: rounded < 0? `▲${body}`: body, sign: Math.sign(rounded)};
}

const NETWORK_GROUPS = ["取引先", "関連企業", "同業他社", "その他のつながり"] as const;
const NETWORK_GROUP_EN: Record<(typeof NETWORK_GROUPS)[number], string> = {
取引先: "Trading partners",
関連企業: "Related companies",
同業他社: "Same industry",
その他のつながり: "Other connections",
};

/*
* JCE-309 + JCE-315: company-specific
* observations, one per section, in the same form as the segment observation
* (JCE-303). Each sentence is derived mechanically from figures already
* printed on the page; a part whose figures are missing is left out whole.
* Computed values carry their formula; signs follow the disclosure convention
* (▲). Counts, ranges and signs only — no ranking among companies, no
* judgement word, no intent attribution. English carries the same content.
*/
export function humanObservation(hc: NonNullable<CompanyDetailData["humanCapital"]>): JaEn {
const ja: string[] = [];
const en: string[] = [];
const salary = hc.salaryManYen!== null && hc.salaryMedianManYen!== null? signedDiff(hc.salaryManYen - hc.salaryMedianManYen): null;
const tenure = hc.tenureYears!== null && hc.tenureMedianYears!== null? signedDiff(hc.tenureYears - hc.tenureMedianYears): null;
// The same difference in ¥k (the manYen convention): 0.1万円 = ¥1k, so the precision matches.
const salaryK = hc.salaryManYen!== null && hc.salaryMedianManYen!== null? Math.round((hc.salaryManYen - hc.salaryMedianManYen) * 10): 0;
const salaryEn = `${salaryK > 0? "+": salaryK < 0? "▲": ""}¥${Math.abs(salaryK).toLocaleString("en-US")}k`;
if (salary && tenure) {
const both = salary.sign === tenure.sign
? salary.sign > 0? ["どちらも中央値より大きい値です", "both above the median"]
: salary.sign < 0? ["どちらも中央値より小さい値です", "both below the median"]
: ["どちらも中央値と同じ値です", "both equal to the median"]
: ["2項目で差の向きが異なります", "the two differ in direction"];
ja.push(`業界中央値との差（計算値：当社 − 中央値）は、平均年間給与が${salary.text}万円、平均勤続年数が${tenure.text}年で、${both[0]}。`);
en.push(`Difference from the industry median (computed: this company − median): average annual salary ${salaryEn}, average years of service ${tenure.text} yrs — ${both[1]}.`);
} else if (salary) {
ja.push(`平均年間給与の業界中央値との差は${salary.text}万円（計算値：当社 − 中央値）です。`);
en.push(`Average annual salary differs from the industry median by ${salaryEn} (computed: this company − median).`);
} else if (tenure) {
ja.push(`平均勤続年数の業界中央値との差は${tenure.text}年（計算値：当社 − 中央値）です。`);
en.push(`Average years of service differs from the industry median by ${tenure.text} yrs (computed: this company − median).`);
}
// Same period only: the consolidated count comes from the latest financial record, which can be another year.
if (hc.employeesFilingCompany!== null && hc.employeesConsolidated!== null && hc.employeesConsolidated > 0 && hc.consolidatedFiscalYear === hc.fiscalYear) {
const share = percent((hc.employeesFilingCompany / hc.employeesConsolidated) * 100);
ja.push(`提出会社の従業員数は連結の${share}（計算値：提出会社 ÷ 連結）です。`);
en.push(`Filing-company employees are ${share} of consolidated employees (computed: filing company ÷ consolidated).`);
}
const items = [
[hc.ageLabel!== null, "平均年齢", "average age"],
[hc.femaleManagerPercent!== null, "管理職に占める女性労働者の割合", "women in managerial positions"],
[hc.maleChildcareLeavePercent!== null, "男性労働者の育児休業取得率", "male employees taking childcare leave"],
[hc.genderWageGapPercent!== null, "労働者の男女の賃金の差異", "gender wage gap"],
] as const;
const printed = items.filter(([shown]) => shown);
if (printed.length === items.length) {
ja.push("人的資本の4項目（平均年齢・管理職に占める女性労働者の割合・男性労働者の育児休業取得率・労働者の男女の賃金の差異）はすべて印字されています。");
en.push("All four human-capital items (average age, women in managerial positions, male employees taking childcare leave, gender wage gap) are printed.");
} else if (printed.length > 0) {
ja.push(`人的資本の4項目のうち印字されているのは${printed.length}項目（${printed.map(([, j]) => j).join("・")}）です。`);
en.push(`${printed.length} of the four human-capital items are printed (${printed.map(([, , e]) => e).join(", ")}).`);
} else {
ja.push("人的資本の4項目（平均年齢・管理職に占める女性労働者の割合・男性労働者の育児休業取得率・労働者の男女の賃金の差異）はいずれも印字がありません。");
en.push("None of the four human-capital items (average age, women in managerial positions, male employees taking childcare leave, gender wage gap) is printed.");
}
if (salary || tenure) {
const counts = [
salary && [`給与の中央値は${hc.salaryMedianMembers}社`, `salary median over ${hc.salaryMedianMembers} companies`],
tenure && [`勤続の中央値は${hc.tenureMedianMembers}社`, `years-of-service median over ${hc.tenureMedianMembers} companies`],
].filter((c): c is string[] => Boolean(c));
ja.push(`${counts.map((c) => c[0]).join("、")}（各社最新期）から出しています。`);
en.push(`Medians are over ${counts.map((c) => c[1]).join(" and ")} (each company's latest period).`);
}
const percents = [
hc.femaleManagerPercent !== null && [`管理職に占める女性労働者の割合は${hc.femaleManagerPercent}%`, `women in managerial positions ${hc.femaleManagerPercent}%`],
hc.maleChildcareLeavePercent !== null && [`男性労働者の育児休業取得率は${hc.maleChildcareLeavePercent}%`, `male employees taking childcare leave ${hc.maleChildcareLeavePercent}%`],
hc.genderWageGapPercent !== null && [`労働者の男女の賃金の差異は${hc.genderWageGapPercent}%`, `gender wage gap ${hc.genderWageGapPercent}%`],
].filter((c): c is string[] => Boolean(c));
if (percents.length > 0) {
ja.push(`印字値では、${percents.map((c) => c[0]).join("、")}です（${hc.fiscalYear}、提出会社）。`);
en.push(`Printed figures (${hc.fiscalYear}, filing company): ${percents.map((c) => c[1]).join(", ")}.`);
}
return { ja: ja.join(""), en: en.join(" ")};
}

export function financialObservation(fin: NonNullable<CompanyDetailData["financials"]>): JaEn | null {
const ja: string[] = [];
const en: string[] = [];
const latest = fin.rows[fin.rows.length - 1];
if (!latest) return null;
if (latest.revenueYoYPercent!== null || latest.netMarginPercent!== null) {
const parts = [
latest.revenueYoYPercent!== null && [`${fin.revenueLabel}は前期比${signedPercent(latest.revenueYoYPercent)}`, `${fin.revenueLabelEn} changed ${signedPercent(latest.revenueYoYPercent)} year on year`],
latest.netMarginPercent!== null && [`純利益率は${percent(latest.netMarginPercent)}（計算値：${fin.netIncomeLabel} ÷ ${fin.revenueLabel}）`, `net margin was ${percent(latest.netMarginPercent)} (computed: ${fin.netIncomeLabelEn} ÷ ${fin.revenueLabelEn})`],
].filter((p): p is string[] => Boolean(p));
ja.push(`最新期（${latest.fiscalYear}）の${parts.map((p) => p[0]).join("、")}です。`);
en.push(`In the latest period (${latest.fiscalYear}), ${parts.map((p) => p[1]).join(" and ")}.`);
}
const withRevenue = fin.rows.filter((r) => r.revenue!== null);
if (withRevenue.length >= 2) {
// >= so the later period wins a tie, keeping "the latest is the largest" exact.
const top = withRevenue.reduce((a, b) => (b.revenue! >= a.revenue!? b: a));
const topText = okuText(top.revenue!);
if (top === latest) {
ja.push(`表示している${withRevenue.length}期のうち${fin.revenueLabel}が最も大きいのは最新期（${topText.ja}）です。`);
en.push(`Of the ${withRevenue.length} periods shown, ${fin.revenueLabelEn} is largest in the latest period (${topText.en}).`);
} else if (latest.revenue!== null) {
const gap = okuText(top.revenue! - latest.revenue);
ja.push(`表示している${withRevenue.length}期のうち${fin.revenueLabel}が最も大きいのは${top.fiscalYear}（${topText.ja}）で、最新期（${okuText(latest.revenue).ja}）との差は${gap.ja}（計算値）です。`);
en.push(`Of the ${withRevenue.length} periods shown, ${fin.revenueLabelEn} is largest in ${top.fiscalYear} (${topText.en}), ${gap.en} (computed) more than the latest period (${okuText(latest.revenue).en}).`);
} else {
ja.push(`表示している${withRevenue.length}期のうち${fin.revenueLabel}が最も大きいのは${top.fiscalYear}（${topText.ja}）です。`);
en.push(`Of the ${withRevenue.length} periods shown, ${fin.revenueLabelEn} is largest in ${top.fiscalYear} (${topText.en}).`);
}
}
const withNet = fin.rows.filter((r) => r.netIncome!== null);
if (withNet.length > 0) {
const negative = withNet.filter((r) => r.netIncome! < 0).length;
if (negative === 0) {
ja.push(`${withNet.length}期の${fin.netIncomeLabel}にマイナスの期はありません。`);
en.push(`${fin.netIncomeLabelEn} is negative in none of the ${withNet.length} periods.`);
} else if (negative === withNet.length) {
ja.push(`${withNet.length}期すべてで${fin.netIncomeLabel}がマイナス（▲）です。`);
en.push(`${fin.netIncomeLabelEn} is negative (▲) in all ${withNet.length} periods.`);
} else {
ja.push(`${withNet.length}期のうち${fin.netIncomeLabel}がマイナス（▲）の期は${negative}期です。`);
en.push(`${fin.netIncomeLabelEn} is negative (▲) in ${negative} of the ${withNet.length} periods.`);
}
}
if (fin.profitLabel && latest.profit !== null) {
const yoy = latest.profitYoYPercent !== null ? [`（前期比${signedPercent(latest.profitYoYPercent)}）`, ` (${signedPercent(latest.profitYoYPercent)} year on year)`] : ["", ""];
ja.push(`最新期の${fin.profitLabel}は${okuText(latest.profit).ja}${yoy[0]}です。`);
en.push(`Latest ${fin.profitLabelEn ?? fin.profitLabel} is ${okuText(latest.profit).en}${yoy[1]}.`);
}
const yoyRows = fin.rows.filter((r) => r.revenueYoYPercent !== null);
if (yoyRows.length >= 2) {
const up = yoyRows.filter((r) => r.revenueYoYPercent! > 0).length;
const down = yoyRows.filter((r) => r.revenueYoYPercent! < 0).length;
ja.push(`前期比が出る${yoyRows.length}期のうち、${fin.revenueLabel}が前期より大きい期は${up}期、小さい期は${down}期です。`);
en.push(`Of the ${yoyRows.length} periods with a year-on-year change, ${fin.revenueLabelEn} is larger than the prior period in ${up} and smaller in ${down}.`);
}
return ja.length > 0? { ja: ja.join(""), en: en.join(" ")}: null;
}

export function networkObservation(items: NonNullable<CompanyDetailData["network"]>["items"]): JaEn | null {
const total = items.length;
const groups = NETWORK_GROUPS.map((group) => ({ group, count: items.filter((i) => i.group === group).length})).filter((g) => g.count > 0);
if (total === 0 || groups.length === 0) return null;
const max = Math.max(...groups.map((g) => g.count));
const tops = groups.filter((g) => g.count === max);
let ja: string;
let en: string;
if (groups.length === 1) {
ja = `関係${total}件はすべて「${groups[0].group}」です。`;
en = `All ${total} relationships are "${NETWORK_GROUP_EN[groups[0].group]}".`;
} else if (tops.length === 1) {
ja = `関係${total}件のうち最も多い区分は「${tops[0].group}」の${max}件です。`;
en = `Of ${total} relationships, the largest group is "${NETWORK_GROUP_EN[tops[0].group]}" with ${max}.`;
} else {
ja = `関係${total}件のうち最も多い区分は${tops.map((g) => `「${g.group}」`).join("")}（各${max}件）です。`;
en = `Of ${total} relationships, the largest groups are ${tops.map((g) => `"${NETWORK_GROUP_EN[g.group]}"`).join(" and ")} (${max} each).`;
}
const inbound = items.filter((i) => i.inbound).length;
if (inbound === 0) {
ja += "ほかの会社の項目に記載された関係はありません。";
en += " None is listed in another company's entry.";
} else if (inbound === total) {
ja += "すべてほかの会社の項目に記載された関係です。";
en += " All are listed in another company's entry.";
} else {
ja += `うち${inbound}件はほかの会社の項目に記載された関係です。`;
en += ` ${inbound} of them are listed in another company's entry.`;
}
const kinds = new Set(items.map((i) => i.kindLabel)).size;
const industries = new Set(items.map((i) => i.industryName).filter(Boolean)).size;
ja += `関係の種類は${kinds}種類${industries > 0 ? `、相手の会社の業界は${industries}業界` : ""}にわたります。`;
en += ` They span ${kinds} relationship kinds${industries > 0 ? ` and ${industries} industries of the other companies` : ""}.`;
return { ja, en};
}

export function peersObservation(peers: NonNullable<CompanyDetailData["peers"]>): JaEn | null {
const revenues = peers.rows.map((r) => r.revenue).filter((v): v is number => v!== null);
if (revenues.length < 2) return null;
const min = okuText(Math.min(...revenues));
const max = okuText(Math.max(...revenues));
const ja = [`並べた${peers.rows.length}社（当社を含む）の売上高は${min.ja}〜${max.ja}です。`];
const en = [`Revenue of the ${peers.rows.length} companies listed (including this company) ranges from ${min.en} to ${max.en}.`];
const self = peers.rows.find((r) => r.isSelf);
const distribution = peers.marginPoints.length >= 10;
if (self && self.netMarginPercent!== null) {
ja.push(`当社の純利益率は${percent(self.netMarginPercent)}（計算値：純利益 ÷ 売上高）${distribution? `で、下の分布図は${peers.industryName}の${peers.marginPoints.length}社が対象です`: "です"}。`);
en.push(`This company's net margin is ${percent(self.netMarginPercent)} (computed: net income ÷ revenue)${distribution? `; the distribution below covers ${peers.marginPoints.length} companies in ${peers.industryNameEn}`: ""}.`);
} else if (distribution) {
ja.push(`下の分布図は${peers.industryName}の${peers.marginPoints.length}社が対象です。`);
en.push(`The distribution below covers ${peers.marginPoints.length} companies in ${peers.industryNameEn}.`);
}
const margins = peers.rows.map((r) => r.netMarginPercent).filter((v): v is number => v !== null);
if (margins.length >= 2) {
ja.push(`並べた会社の純利益率（計算値：純利益 ÷ 売上高）は${percent(Math.min(...margins))}〜${percent(Math.max(...margins))}の範囲です。`);
en.push(`Net margins of the listed companies (computed: net income ÷ revenue) range from ${percent(Math.min(...margins))} to ${percent(Math.max(...margins))}.`);
}
const salaries = peers.rows.map((r) => r.salaryManYen).filter((v): v is number => v !== null);
if (salaries.length >= 2) {
const lo = Math.min(...salaries); const hi = Math.max(...salaries);
ja.push(`平均年間給与の印字があるのは${salaries.length}社で、${lo.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万円〜${hi.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万円です。`);
en.push(`Average annual salary is printed for ${salaries.length} of them, from ¥${Math.round(lo * 10).toLocaleString("en-US")}k to ¥${Math.round(hi * 10).toLocaleString("en-US")}k.`);
}
const periods = new Set(peers.rows.map((r) => r.fiscalYear)).size;
ja.push(`対象期は${periods === 1 ? "全社同じ期" : `${periods}つの期に分かれて`}います。`);
en.push(periods === 1 ? "All rows are the same period." : `Periods span ${periods} different fiscal years.`);
return { ja: ja.join(""), en: en.join(" ")};
}

/** Segment observation: top share (JCE-303) plus prior-period total, segment-profit counts and non-positive amounts, all from printed segment figures. */
export function segmentObservation(segments: Pick<NonNullable<CompanyDetailData["segments"]>, "fiscalYear" | "previousFiscalYear" | "label" | "labelEn" | "profitLabel" | "profitLabelEn" | "total" | "sourceNote"> & { items: Omit<NonNullable<CompanyDetailData["segments"]>["items"][number], "capex">[] }): JaEn | null {
const positive = segments.items.filter((i) => i.amount > 0);
if (positive.length < 2) return null;
const top = [...positive].sort((a, b) => b.amount - a.amount)[0]!;
const compositionJa = top.sharePercent >= 50 ? "1事業が半分を超える構成です" : top.sharePercent >= 30 ? "最大の事業が全体の3割を超える構成です" : "最大の事業でも全体の3割に届かない構成です";
const compositionEn = top.sharePercent >= 50 ? "One business is more than half of the total" : top.sharePercent >= 30 ? "The largest business is more than 30% of the total" : "Even the largest business is under 30% of the total";
const ja = [`${segments.fiscalYear}は${positive.length}事業のうち「${top.name}」が${percent(top.sharePercent)}（計算値：各セグメント ÷ 合計）を占めます。${compositionJa}。面積は金額に比例します。`];
const en = [`In ${segments.fiscalYear}, ${top.name} accounts for ${percent(top.sharePercent)} (computed: each segment ÷ total) of ${positive.length} businesses. ${compositionEn}. Area is proportional to the amount.`];
const nonPositive = segments.items.length - positive.length;
if (nonPositive > 0) {
ja.push(`金額が0以下のセグメントが${nonPositive}件あり、図には出さず表にのみ載せています。`);
en.push(`${nonPositive} segment(s) have a non-positive amount and appear only in the table, not the chart.`);
}
if (segments.previousFiscalYear && segments.items.every((i) => i.previousAmount !== null)) {
const previousTotal = segments.items.reduce((acc, i) => acc + (i.previousAmount ?? 0), 0);
if (previousTotal !== 0) {
const change = ((segments.total - previousTotal) / Math.abs(previousTotal)) * 100;
ja.push(`合計は${segments.previousFiscalYear}の${okuText(previousTotal).ja}から${okuText(segments.total).ja}へ、前期比${signedPercent(change)}（計算値：合計 ÷ 前期合計 − 1）です。`);
en.push(`The total moved from ${okuText(previousTotal).en} in ${segments.previousFiscalYear} to ${okuText(segments.total).en}, ${signedPercent(change)} year on year (computed: total ÷ prior total − 1).`);
}
}
if (segments.profitLabel) {
const printed = segments.items.filter((i) => i.profit !== null);
if (printed.length > 0) {
const negative = printed.filter((i) => i.profit! < 0).length;
ja.push(`${segments.profitLabel}の印字がある${printed.length}事業のうち、マイナス（▲）は${negative}事業です。`);
en.push(`Of the ${printed.length} businesses printing ${segments.profitLabelEn ?? segments.profitLabel}, ${negative} are negative (▲).`);
}
}
return { ja: ja.join(""), en: en.join(" ") };
}

/** Filings observation: counts and the latest filing as listed; nothing where the list is empty. */
export function filingsObservation(filings: NonNullable<CompanyDetailData["filings"]>): JaEn | null {
if (filings.disclosures.length === 0 && filings.sources.length === 0) return null;
const ja: string[] = [];
const en: string[] = [];
if (filings.disclosures.length > 0) {
const latest = filings.disclosures[0]!;
ja.push(`直近の開示は${filings.disclosures.length}件で、最新は${formatDateJa(latest.submittedAt)}提出の「${latest.title}」です。`);
en.push(`${filings.disclosures.length} recent filings are listed; the latest is "${latest.title}", filed ${formatDateJa(latest.submittedAt)}.`);
const corrections = filings.disclosures.filter((d) => ["130", "150", "170", "190"].includes(d.docTypeCode)).length;
if (corrections > 0) {
ja.push(`うち訂正の書類は${corrections}件です。`);
en.push(`${corrections} of them are correction reports.`);
}
}
if (filings.sources.length > 0) {
ja.push(`このページの数値の出典資料は${filings.sources.length}件を並べています。`);
en.push(`${filings.sources.length} source documents behind this page's figures are listed.`);
}
return { ja: ja.join(""), en: en.join(" ") };
}

function CompareBars({
companyLabel,
companyValue,
companyText,
medianLabel,
medianValue,
medianText,
}: {
companyLabel: ReactNode;
companyValue: number;
companyText: ReactNode;
medianLabel: ReactNode;
medianValue: number;
medianText: ReactNode;
}) {
const max = Math.max(companyValue, medianValue);
return (
<div>
<div className={styles.compareBars}>
<div className={styles.compareRow}>
<span>{companyLabel}</span>
<div className={styles.compareTrack}>
<div className={styles.compareFillCompany} style={{ width: `${(companyValue / max) * 100}%`}} />
</div>
<span className={styles.compareValue}>{companyText}</span>
</div>
<div className={styles.compareRow}>
<span>{medianLabel}</span>
<div className={styles.compareTrack}>
<div className={styles.compareFillMedian} style={{ width: `${(medianValue / max) * 100}%`}} />
</div>
<span className={styles.compareValue}>{medianText}</span>
</div>
</div>
</div>
);
}

function FinancialChart({ data}: { data: NonNullable<CompanyDetailData["financials"]>}) {
const rows = data.rows;
const width = 720;
const height = 260;
const padLeft = 64;
const padRight = 64;
const padTop = 16;
const padBottom = 34;
const plotW = width - padLeft - padRight;
const plotH = height - padTop - padBottom;
const revenues = rows.map((r) => r.revenue?? 0);
const profits = rows.map((r) => r.profit?? 0);
const revMax = Math.max(...revenues, 1);
const profitMax = Math.max(...profits, 1);
const profitMin = Math.min(...profits, 0);
const slot = plotW / rows.length;
const barW = Math.min(slot * 0.52, 64);
const yRev = (v: number) => padTop + plotH - (v / revMax) * plotH;
const yProfit = (v: number) =>
padTop + plotH - ((v - profitMin) / (profitMax - profitMin || 1)) * plotH;
const linePoints = rows
.map((r, i) => `${padLeft + slot * i + slot / 2},${yProfit(r.profit?? 0)}`)
.join(" ");
const axisOku = (v: number) => grouped.format(Math.round(v / 100_000_000));

return (
<div className={styles.chartCard}>
<p className={styles.chartTitle}>
{B(`${data.revenueLabel}と${data.profitLabel?? "利益"}の推移（直近${rows.length}期）`, `${data.revenueLabelEn} and ${data.profitLabelEn?? "profit"} (latest ${rows.length} years)`)}
</p>
<svg
className={styles.chartSvg}
viewBox={`0 0 ${width} ${height}`}
role="img"
aria-label={`${data.revenueLabel}と${data.profitLabel?? "利益"}の${rows.length}期推移グラフ。数値は直下の表にあります。`}
>
{[0, 0.5, 1].map((f) => (
<g key={f}>
<line
x1={padLeft}
x2={width - padRight}
y1={padTop + plotH * (1 - f)}
y2={padTop + plotH * (1 - f)}
stroke="var(--border)"
strokeWidth={f === 0? 1.5: 1}
/>
<text className={styles.axisText} x={padLeft - 8} y={padTop + plotH * (1 - f) + 3} textAnchor="end">
{axisOku(revMax * f)}
</text>
<text className={styles.axisText} x={width - padRight + 8} y={padTop + plotH * (1 - f) + 3}>
{axisOku(profitMin + (profitMax - profitMin) * f)}
</text>
</g>
))}
{rows.map((row, i) => (
<g key={row.fiscalYear}>
{row.revenue!== null && (
<rect
x={padLeft + slot * i + (slot - barW) / 2}
y={yRev(row.revenue)}
width={barW}
height={padTop + plotH - yRev(row.revenue)}
fill="var(--chart-revenue)"
/>
)}
<text
className={styles.yearText}
x={padLeft + slot * i + slot / 2}
y={height - 12}
textAnchor="middle"
>
{row.fiscalYear.replace("年", "/").replace("月期", "")}
</text>
</g>
))}
{data.profitLabel && (
<>
<polyline points={linePoints} fill="none" stroke="var(--chart-net-income)" strokeWidth={2} />
{rows.map((row, i) =>
row.profit!== null? (
<rect
key={row.fiscalYear}
x={padLeft + slot * i + slot / 2 - 3.5}
y={yProfit(row.profit) - 3.5}
width={7}
height={7}
fill="var(--chart-net-income)"
/>
): null,
)}
</>
)}
</svg>
<div className={styles.legend}>
<span className={styles.legendItem}>
<span className={styles.swatchRevenue} />
{B(`${data.revenueLabel}（左軸）`, `${data.revenueLabelEn} (left axis)`)}
</span>
{data.profitLabel && (
<span className={styles.legendItem}>
<span className={styles.swatchProfit} />
{B(`${data.profitLabel}（右軸）`, `${data.profitLabelEn} (right axis)`)}
</span>
)}
</div>
</div>
);
}

/**
* 企業間ネットワークの図 (mock elements, operator approval 2026-12-07): the
* company at the centre, branching to the relationship groups the registered
* kinds fall into. Only groups with at least one stated relationship are
* drawn, with the count from the list below; kinds that fit none of the
* mock's three groups stay その他のつながり rather than being forced in.
*/
function NetworkDiagram({
name,
items,
}: {
name: string;
items: NonNullable<CompanyDetailData["network"]>["items"];
}) {
const GROUP_EN = NETWORK_GROUP_EN;
const groups = NETWORK_GROUPS
.map((group) => ({ group, count: items.filter((i) => i.group === group).length}))
.filter((g) => g.count > 0);
if (groups.length === 0) return null;
const width = 720;
const boxW = Math.min(220, (width - 16) / groups.length - 14);
const centers = groups.map((_, i) => ((i + 0.5) * width) / groups.length);
return (
<div className={styles.networkDiagram}>
<svg
className={styles.networkSvg}
viewBox={`0 0 ${width} 216`}
role="img"
aria-label={`${name}を中心とした企業間ネットワークの図。${groups.map((g) => `${g.group}${g.count}件`).join("、")}。詳細は下の一覧にあります。`}
>
<rect x={width / 2 - 190} y={4} width={380} height={74} rx={4} className={styles.networkCenterBox} />
<text x={width / 2} y={52} textAnchor="middle" className={styles.networkCenterText}>
{name}
</text>
{groups.length === 1 ? (
<line x1={width / 2} x2={centers[0]} y1={78} y2={142} className={styles.networkLine} />
) : (
<>
<line x1={width / 2 - 150} x2={centers[0]} y1={78} y2={112} className={styles.networkLine} />
<line x1={width / 2 + 150} x2={centers[centers.length - 1]} y1={78} y2={112} className={styles.networkLine} />
<line x1={centers[0]} x2={centers[centers.length - 1]} y1={112} y2={112} className={styles.networkLine} />
</>
)}
{groups.map((g, i) => (
<g key={g.group}>
{groups.length > 1 && (
<line x1={centers[i]} x2={centers[i]} y1={112} y2={142} className={styles.networkLine} />
)}
<rect x={centers[i] - boxW / 2} y={142} width={boxW} height={70} rx={12} className={styles.networkGroupBox} />
<text x={centers[i]} y={186} textAnchor="middle" className={styles.networkGroupText}>
<tspan data-l="ja">{g.group}</tspan>
<tspan data-l="en">{GROUP_EN[g.group]}</tspan>
</text>
</g>
))}
</svg>
{/* JCE-273: on a phone the four group boxes in one SVG row crushed their
labels into each other (operator screenshot 2026-12-12). The phone form is
a 2x2 grid of the same groups with their counts; the SVG stays for wider
screens and print. */}
<div className={styles.networkMobile}>
<p className={styles.networkMobileCenter}>{name}</p>
<ul className={styles.networkMobileGrid}>
{groups.map((g) => (
<li key={g.group} className={styles.networkMobileBox}>
<span className={styles.networkMobileGroup}>{B(g.group, GROUP_EN[g.group])}</span>
<span className={styles.networkMobileCount}>{B(`${g.count}件`, `${g.count}`)}</span>
</li>
))}
</ul>
</div>
</div>
);
}

/**
* Detailed explanation, hidden until tapped (operator instruction 2026-12-08:
* 説明をより詳細にして隠してユーザーがタップすると見れる形に). Each section
* keeps its short lead visible and puts the fuller reading guidance — what the
* printed item means, how a 計算値 is derived, what the comparison does and
* does not show — behind a 「詳しく見る」 toggle, so the first screen stays
* data-first. The panel is a real button + region pair (aria-expanded /
* aria-controls), keyboard- and screen-reader-operable, and closed panels
* take no height. The text stays traceable to the registered data, the
* printed labels and the stated formulas: no judgement vocabulary, no intent
* attribution, no investment advice.
*/
function DetailDisclosure({
id,
label,
labelText,
children,
}: {
id: string;
label: ReactNode;
labelText: string;
children: ReactNode;
}) {
const [open, setOpen] = useState(false);
const panelId = `${id}-panel`;
return (
<div className={styles.detailDisclosure}>
<button
type="button"
className={styles.detailToggle}
aria-expanded={open}
aria-controls={panelId}
onClick={() => setOpen((v) => !v)}
>
<span>{label}</span>
<span className={open? `${styles.detailChevron} ${styles.detailChevronOpen}`: styles.detailChevron} aria-hidden>
›
</span>
</button>
<div id={panelId} role="region" aria-label={labelText} hidden={!open} className={styles.detailPanel}>
{children}
</div>
</div>
);
}

export type DetailSectionDef = { id: string; label: ReactNode};

export function CompanyDetail({
data,
actions,
reportCta,
snapshot,
extraSections,
financialsSection,
extraSectionDefs = [],
extraAnnotations = [],
}: {
data: CompanyDetailData;
/** Page actions under the header (official site, follow, compare, share, report) — server-rendered by the caller. */
actions?: ReactNode;
/** The premium report entrance (ReportCta), rendered directly under the hero image (JCE-259). */
reportCta?: ReactNode;
/** The meaning-layer snapshot (CompanySnapshot), kept from the previous page. */
snapshot?: ReactNode;
/** Existing production sections integrated below the redesigned core (JCE-231), in reading order. */
extraSections?: ReactNode;
/** 財務の詳細 (panel "financials"): rendered between 財務推移 and 競合比較 so the
    業績 tab reads in the JCE-338 panel order instead of after 競合比較. */
financialsSection?: ReactNode;
extraSectionDefs?: DetailSectionDef[];
extraAnnotations?: AnnotationGroup[];
}) {
const [mode, setMode] = useState<Mode>(data.humanCapital? "job": "investor");
// Free-registration gate, plan A (JCE-313): 人的資本・セグメント・財務推移・競合比較 and the
// detail layer's business/financial/official-site sections open after free registration.
// Overview, connections, history, industry and sources stay free. Same client judgement as
// PremiumGate — no crawler variant (no cloaking).
const registered = useRegistration();
const hc = data.humanCapital;
const fin = data.financials;
const latestRow = fin?.rows[fin.rows.length - 1];
const humanNote = hc? humanObservation(hc): null;
const financialNote = fin? financialObservation(fin): null;
const peersNote = data.peers? peersObservation(data.peers): null;
const networkNote = data.network? networkObservation(data.network.items): null;
const segmentNote = data.segments? segmentObservation(data.segments): null;
const filingsNote = data.filings? filingsObservation(data.filings): null;

// Seven integrated tabs (operator approval 2026-12-22): the eighteen section
// tabs and four bars collapse to 概要 / 事業 / 業績 / 給与・人的資本 /
// つながり / 出典・一次資料 / 分析・学ぶ. Sections keep their own anchors,
// source-class separation and section-level registration gate inside the
// tab; src/lib/company-tabs.ts holds the panel-to-tab map. Only tabs with a
// rendered panel get a chip, and the mode switch reorders the lead tabs.
const TAB_LABELS: Record<CompanyTabId, ReactElement> = {
overview: B("概要", "Overview"),
business: B("事業", "Business"),
financials: B("業績", "Results"),
"detail-human": B("給与・人的資本", "Pay & people"),
connections: B("つながり", "Connections"),
sources: B("出典・一次資料", "Sources & primary filings"),
report: B("分析・学ぶ", "Analysis & learn"),
};
const presentPanels = new Set<string>([
"overview",
"report",
...(hc ? ["detail-human"] : []),
...(data.segments ? ["detail-segments"] : []),
...(fin ? ["detail-financials"] : []),
...(data.peers ? ["detail-peers"] : []),
...(data.network ? ["detail-network"] : []),
...(data.filings ? ["detail-filings"] : []),
...extraSectionDefs.map((x) => x.id),
]);
const sectionDefs = visibleCompanyTabs(presentPanels, mode).map((id) => ({
id,
label: TAB_LABELS[id],
}));
const [activeTab, setActiveTab] = useState<string>("overview");
const activeTabRef = useRef<string>("overview");
const sectionKey = sectionDefs.map((x) => x.id).join(",");
const chipListRef = useRef<HTMLUListElement>(null);
// Nothing is hidden on the server or before hydration: every section stays in
// the document for crawlers and no-JS readers, and only once this script has
// run does CSS hide the panels that are not selected.
const tabbed = useSyncExternalStore(() => () => {}, () => true, () => false);
const pageRef = useRef<HTMLDivElement>(null);
const stickyBarRef = useRef<HTMLDivElement>(null);
const landing = useRef<HTMLElement | null>(null);
useEffect(() => {
if (!tabbed) return;
const root = pageRef.current;
if (!root) return;
for (const panel of root.querySelectorAll<HTMLElement>("[data-tab-panel]")) {
panel.hidden = tabForPanel(panel.dataset.tabPanel ?? "") !== activeTab;
}
// Only now are the other tabs out of the page and the target where it stays. Scrolling before this left an iPhone
// at the foot of the page: Safari keeps the old offset when what stood above is hidden (JCE-426).
landing.current?.scrollIntoView();
landing.current = null;
}, [tabbed, activeTab]);
// A hash pointing into a panel (#detail-human, #business, an element inside
// one) opens that tab first and lands on the target.
useEffect(() => {
if (!tabbed) return;
const open = () => {
const hash = window.location.hash.slice(1);
if (!hash) return;
const target = document.getElementById(decodeURIComponent(hash));
const panel = target?.closest<HTMLElement>("[data-tab-panel]");
const tabId = (panel ? tabForPanel(panel.dataset.tabPanel ?? "") : undefined) ?? (hash === "report" ? "report" : hash === "detail-top" ? "overview" : undefined);
if (tabId && sectionDefs.some((x) => x.id === tabId)) {
if (tabId === activeTabRef.current) target?.scrollIntoView();
else landing.current = target;
activeTabRef.current = tabId;
setActiveTab(tabId);
}
};
open();
window.addEventListener("hashchange", open);
return () => window.removeEventListener("hashchange", open);
// sectionDefs is rebuilt each render; its ids are what matters.
// eslint-disable-next-line react-hooks/exhaustive-deps
}, [tabbed, sectionKey]);
const selectTab = (id: string, scrollToBar = false) => {
activeTabRef.current = id;
setActiveTab(id);
window.history.replaceState(null, "", `#${id === "overview" ? "detail-top" : id}`);
if (scrollToBar) stickyBarRef.current?.scrollIntoView();
};
useEffect(() => {
const list = chipListRef.current;
const chip = list?.querySelector<HTMLElement>(`[data-section="${activeTab}"]`);
if (!list || !chip) return;
const chipBox = chip.getBoundingClientRect();
const listBox = list.getBoundingClientRect();
if (chipBox.left < listBox.left) list.scrollBy({ left: chipBox.left - listBox.left - 12});
else if (chipBox.right > listBox.right) list.scrollBy({ left: chipBox.right - listBox.right + 12});
}, [activeTab]);

// 注釈の集約 (operator instruction 2026-12-08: システム全体で注釈を一番下に
// まとめてユーザーは基本見えないところに配置). Every source line, target-
// period note, formula definition and image caption that used to sit inside
// the sections above is collected here, grouped under its section name, and
// rendered once at the very bottom by the shared PageAnnotations block.
// The tap-to-open detailed explanations stay in their sections — they are
// explanations, not annotations.
const annotationGroups: AnnotationGroup[] = [
{
id: "annotations-overview",
title: B("概要", "Overview"),
notes: [
...(data.images.industries.length > 0
? [B(
`背景画像は${data.images.industries.map((i) => i.name).join("・")}業界のイメージです。同社の設備ではありません。`,
`The background photograph is an image of the ${data.images.industries.map((i) => i.nameEn).join(" / ")} industry. It is not this company's facility.`,
)]
: []),
...(data.profileSourceNote? [B(data.profileSourceNote.ja, data.profileSourceNote.en)]: []),
// JCE-320: the removal route for a shown logo, in the annotations, never in the hero.
...(data.hasLogo? [<CompanyLogoNote key="company-logo" />]: []),
],
},
...(data.images.stages.length > 0
? [{
id: "annotations-work",
title: B("業界の中の位置", "Position in the industry"),
notes: [B(
`ヘッダーの分類チップで「当社」の印が付いたものは、${data.industryName}の構造の中で当社が置かれた分類です。分類は業界全体の分け方であり、会社の事業の大きさや順位を示すものではありません。`,
`The category marked "Here" in the header chips is where this company sits in the structure of the ${data.industryNameEn} industry. The categories divide the whole industry; they do not show the size or ranking of a company's business.`,
)],
}]
: []),
...(hc
? [{
id: "annotations-human",
title: B("給与・待遇・人的資本", "Pay, conditions and people"),
notes: [
B(
`対象期：${hc.fiscalYear}（提出会社）。有価証券報告書に印字された数値だけを載せています。業界との比較は順位ではなく、${hc.industryName}の掲載企業${hc.industryMembers}社の中央値との並置です。`,
`Period: ${hc.fiscalYear} (filing company). Only figures printed in the annual securities report are shown. The industry comparison is not a ranking; it places the company beside the median of the ${hc.industryMembers} listed companies in ${hc.industryNameEn}.`,
),
...((hc.salaryMedianManYen !== null || hc.tenureMedianYears !== null)
? [B(
`業界中央値は${hc.industryName}で各項目を印字する会社（給与${hc.salaryMedianMembers}社・勤続${hc.tenureMedianMembers}社、各社最新期）の中央値です。`,
`Industry medians are over the companies in ${hc.industryNameEn} that print each item (salary ${hc.salaryMedianMembers}, years of service ${hc.tenureMedianMembers}; each company's latest period).`,
)]
: []),
B(
"平均年齢・管理職に占める女性労働者の割合・男性労働者の育児休業取得率・労働者の男女の賃金の差異（全労働者）は提出会社の印字値です。男女の賃金の差異は男性の平均賃金を100とした女性の平均賃金の割合、男性育児休業取得率の算出方法は会社により異なります（育児・介護休業法施行規則第71条の6第1号・第2号、女性活躍推進法に基づく算出のいずれか）。印字の無い項目は表示しません。",
"Average age, women in managerial positions, male employees taking childcare leave and the gender wage gap (all employees) are printed figures for the filing company. The wage gap is women's average wage with men's set to 100; the basis for the male childcare-leave rate differs by company. Items the filing does not print are not shown.",
),
B(hc.sourceNote.ja, hc.sourceNote.en),
],
}]
: []),
...(data.segments
? [{
id: "annotations-segments",
title: B("事業内容・収益構造", "Business and revenue structure"),
notes: [
B(
`対象期：${data.segments.fiscalYear}。セグメント別の${data.segments.label}と構成比（計算値：各セグメント ÷ 合計）です。${data.segments.profitLabel? `セグメント利益は同注記が報告する${data.segments.profitLabel}で、利益率はセグメント利益 ÷ セグメント売上高（内部取引含む）の計算値です。`: ""}`,
`Period: ${data.segments.fiscalYear}. ${data.segments.labelEn} by segment and share of total (computed: each segment ÷ total).${data.segments.profitLabel? ` Segment profit is the ${data.segments.profitLabelEn} reported in the same note; margin is segment profit ÷ segment revenue (including intersegment), computed.`: ""}`,
),
B(
`表の単位は億円、▲はマイナス。${data.segments.previousFiscalYear? `前期は同じセグメント注記が併記する${data.segments.previousFiscalYear}の数値です。`: ""}`,
`Table unit: ¥100M; ▲ means negative.${data.segments.previousFiscalYear? ` The prior period is ${data.segments.previousFiscalYear}, as presented alongside in the same segment note.` : ""}`,
),
...(data.segments.items.filter((i) => i.amount > 0).length >= 2
? [B(
"図（ツリーマップ）の面積はセグメント金額に比例し、面積の大小は事業の良し悪しを示しません。",
"In the treemap, area is proportional to the segment amount and does not show whether a business is good or bad.",
)]
: []),
B(data.segments.sourceNote.ja, data.segments.sourceNote.en),
],
}]
: []),
...(fin
? [{
id: "annotations-financials",
title: B("財務推移", "Financial trend"),
notes: [
B(
`対象期：${fin.rows[0]?.fiscalYear}〜${latestRow?.fiscalYear}（${fin.scope.ja}）。有価証券報告書「主要な経営指標等の推移」の印字値をそのまま並べています。利益の行は報告書が印字する${fin.profitLabel?? "利益"}で、純利益率は${fin.netIncomeLabel} ÷ ${fin.revenueLabel}の計算値です。`,
`Periods: ${fin.rows[0]?.fiscalYear} to ${latestRow?.fiscalYear} (${fin.scope.en}). Printed figures from "Key financial indicators" in the annual securities report, shown as printed. The profit line is the ${fin.profitLabelEn?? "profit"} the report prints; net margin is ${fin.netIncomeLabelEn} ÷ ${fin.revenueLabelEn}, computed.`,
),
B(
`単位は億円、▲はマイナス。棒は${fin.revenueLabel}（左軸）、折れ線は${fin.profitLabel?? "利益"}（右軸）で、前期比と純利益率は印字値からの計算値です。`,
`Unit: ¥100M; ▲ means negative. Bars are ${fin.revenueLabelEn} (left axis), the line is ${fin.profitLabelEn?? "profit"} (right axis); year-on-year change and net margin are computed from printed figures.`,
),
B(fin.sourceNote.ja, fin.sourceNote.en),
],
}]
: []),
...(data.peers
? [{
id: "annotations-peers",
title: B("業界・競合比較", "Industry and peer comparison"),
notes: [
B(
"売上高は各社最新期の印字値（単位：億円）、純利益率＝純利益 ÷ 売上高（計算値）、平均年間給与は提出会社の印字値です。優劣の判定ではありません。",
"Revenue is each company's latest printed figure (unit: ¥100M); net margin = net income ÷ revenue (computed); average annual salary is the filing company's printed figure. This is not a judgement of superiority.",
),
...(data.peers.marginPoints.length >= 10
? [B(
`分布図は主たる業界が${data.peers.industryName}で最新期の売上高と純利益を印字する${data.peers.marginPoints.length}社が対象です。箱は第1〜第3四分位、赤線は中央値で、軸の外の会社は端の印と件数・最大・最小で示しています。位置は優劣を示しません。`,
`The distribution covers the ${data.peers.marginPoints.length} companies whose primary industry is ${data.peers.industryNameEn} and that print both revenue and net income for their latest period. The box is the first to third quartile, the red line the median; companies outside the axis are marked at the edge with counts and extremes. Position does not show superiority.`,
)]
: []),
B(data.peers.sourceNote.ja, data.peers.sourceNote.en),
],
}]
: []),
...(data.network
? [{
id: "annotations-network",
title: B("企業間ネットワーク", "Company network"),
notes: [
B(
"有価証券報告書に書かれた関係だけを並べています。取引の金額は報告書にないため、関係の大きさは示しません。図の区分は登録された関係の種類からの機械的な振り分けで、件数は一覧と一致します。",
"Only relationships stated in annual securities reports are listed. Transaction amounts are not in the reports, so the size of a relationship is not shown. Diagram groups are a mechanical mapping from the registered relationship kinds, and counts match the list.",
),
...(data.network.items.some((i) => i.industryId)
? [B(
"サムネイル写真は相手の会社の業界のイメージです。その会社の施設・製品ではありません。",
"Thumbnail photographs are images of the other company's industry, not its facilities or products.",
)]
: []),
B(data.network.sourceNote.ja, data.network.sourceNote.en),
],
}]
: []),
...(data.filings
? [{
id: "annotations-filings",
title: B("有価証券報告書・一次資料", "Annual securities report and primary sources"),
notes: [
B(
"直近の開示は提出日と書類名（提出時の表示のまま）で、選ぶとEDINETの原文PDFが開きます。このページの数値の出典資料も並べています。",
"Recent filings show the filing date and document title as filed; selecting one opens the original PDF on EDINET. The source documents behind this page's figures are listed as well.",
),
B(
data.filings.disclosures.length > 0
? `出典：EDINET（金融庁）提出書類一覧（${formatDateJa(data.filings.generatedAt)}取得）および各資料の原文。書類名・数値は提出時の表示のままで、リンク先は原文PDFです。`
: "出典：EDINET（金融庁）の各資料の原文。書類名・数値は提出時の表示のままです。",
data.filings.disclosures.length > 0
? `Source: EDINET (Financial Services Agency) filing list, retrieved ${formatDateJa(data.filings.generatedAt)}, and the original documents. Titles and figures are as filed; links open the original PDFs.`
: "Source: the original EDINET documents. Titles and figures are as filed.",
),
],
}]
: []),
...extraAnnotations,
];


// JCE-294: annotations split by tab — the selected tab's notes under its
// panel, and every group together under 出典. Before hydration all show.
const annotationTab: Record<string, string> = {
"annotations-overview": "overview",
"annotations-work": "overview",
"annotations-human": "detail-human",
"annotations-segments": "detail-segments",
"annotations-financials": "detail-financials",
"annotations-peers": "detail-peers",
"annotations-network": "detail-network",
"annotations-filings": "detail-filings",
"annotations-connections-detail": "connections",
"annotations-business-detail": "business",
"annotations-value-chain": "value-chain",
"annotations-perspectives": "perspectives",
"annotations-financials-detail": "financials",
"annotations-history": "history",
"annotations-business-detail-official": "official-site",
"annotations-brand-catalog": "official-site",
"annotations-announcements": "official-site",
};
const GATED_ANNOTATIONS = new Set([
"annotations-human", "annotations-segments", "annotations-financials", "annotations-peers",
"annotations-business-detail", "annotations-value-chain", "annotations-financials-detail",
"annotations-business-detail-official", "annotations-brand-catalog", "annotations-announcements",
]);
const readableAnnotations = registered ? annotationGroups : annotationGroups.filter((g) => !GATED_ANNOTATIONS.has(g.id));
const visibleAnnotations = !tabbed || activeTab === "sources"
? readableAnnotations
: readableAnnotations.filter((g) => tabForPanel(annotationTab[g.id] ?? "") === activeTab);

return (
<div className={styles.page} ref={pageRef}>

{/* §2-1 企業基本情報 */}
<header id="detail-top" className={`${styles.header} industry-hero`}>
<nav className={styles.breadcrumb} aria-label="パンくずリスト">
<Link href="/">{B("ホーム", "Home")}</Link>
<span aria-hidden>›</span>
<Link href="/companies">{B("企業一覧", "Companies")}</Link>
<span aria-hidden>›</span>
<span aria-current="page">{data.officialName}</span>
</nav>
<div className={styles.hero}>
{data.images.industries.length > 0 && (
<Image
src={pickIndustryImage(
(data.images.industries.find((i) => i.primary)?? data.images.industries[0]).id,
data.id,
data.images.stages.filter((st) => st.placed).map((st) => st.key),
)}
alt=""
fill
placeholder="blur"
sizes="(min-width: 768px) 100vw, 100vw"
className={styles.heroPhoto}
/>
)}
<div className={styles.heroOverlay} aria-hidden />
<div className={styles.heroContent}>
<div className={styles.industryRow}>
{data.industryName && <p className={styles.industryLabel}>{B(data.industryName, data.industryNameEn?? data.industryName)}</p>}
<div className={styles.headerAction}>
<FavoriteButton companyId={data.id} companyName={data.name} appearance="editorial" />
<SaveToNotebook companyId={data.id} label={["調査に追加", "Add to research"]} className="inline-flex items-center gap-2 rounded-full glass-button font-serif tracking-[0.04em]" />
</div>
</div>
{/* JCE-320改 (案A, approved 2026-12-23): the company's own logo beside its name, for identification
only — unmodified, contained on white in a 64×44 frame — with the initial in the same frame when there
is none. Decoration for a screen reader: the h1 beside it carries the name. A plain img: a small
pre-sized WebP in the static export, with no optimizer server to run on. */}
<div className={styles.nameRow}>
<span aria-hidden className={styles.logoFrame}>
{data.hasLogo
// eslint-disable-next-line @next/next/no-img-element
? <img src={`/companies/${data.id}/logo.webp`} alt="" width={64} height={44} className={styles.logoImage} />
: <span className={styles.logoInitial}>{companyInitial(data.name)}</span>}
</span>
<div className={styles.nameBlock}>
{data.shortNameEn && <p className={styles.shortNameEn} aria-hidden>{data.shortNameEn}</p>}
<h1 id="company-name" className={styles.companyName}>{B(displayCompanyName(data.officialName), data.nameEn ?? data.officialName)}</h1>
{data.formerName && <p className={styles.formerName}>{B(`旧会社名 ${data.formerName.ja}`, `Formerly ${data.formerName.en}`)}</p>}
{data.currentName && <p className={styles.formerName}>{B(`EDINETの登録名 ${data.currentName.ja}（${formatDateJa(data.currentName.asOf)}時点）`, `Registered on EDINET as ${data.currentName.en} (${formatDateEn(data.currentName.asOf)})`)}</p>}
</div>
</div>
<p className={styles.metaLine}>
<span className={styles.code}>{data.code}</span>
{data.listingsLabel && <><span aria-hidden>/</span>{B(data.listingsLabel, data.listingsLabelEn)}</>}
{data.industryName && <><span aria-hidden>/</span>{B(data.industryName, data.industryNameEn?? data.industryName)}</>}
</p>
{/* JCE-381: only what JPX's list prints — the Tokyo exchange and the date. A company also listed elsewhere may still be. */}
{data.delisting && (
<p className={styles.formerName}>{data.delisting.past
? B(`東京証券取引所では${formatDateJa(data.delisting.on)}に上場廃止（日本取引所グループの一覧による）`, `Delisted from the Tokyo Stock Exchange on ${formatDateEn(data.delisting.on)} (per Japan Exchange Group's list)`)
: B(`東京証券取引所では${formatDateJa(data.delisting.on)}に上場廃止の予定（日本取引所グループの一覧、${formatDateJa(data.delisting.asOf)}時点）`, `To be delisted from the Tokyo Stock Exchange on ${formatDateEn(data.delisting.on)} (per Japan Exchange Group's list as of ${formatDateEn(data.delisting.asOf)})`)}</p>
)}
{data.figuresOnly && (
<p className={styles.description}>{B("この会社の解説はまだ作成していません。下の財務データは有価証券報告書のXBRLから機械的に取り出し、有報の印字と突き合わせたものです。", "We haven't written a profile for this company yet. The financial data below was extracted mechanically from the XBRL of the annual securities report and checked against the printed report.")}</p>
)}
{/* 事業概要は折りたたみ「事業内容を詳しく見る」の冒頭にあるため、
ヒーローでは省いて圧縮する（2026-12-08指示）。工程・分類が未登録で
その折りたたみ自体が出ない会社だけ、概要が消えないようここに残す。 */}
{data.description && data.images.stages.length === 0 && (
<p className={styles.description}>{data.descriptionEn? B(data.description, data.descriptionEn): data.description}</p>
)}
{/* Only when one is marked: without a mark the row lists the industry's stages and says nothing about this company. */}
{data.images.stages.some((st) => st.placed) && (
<div
className={styles.positionMap}
role="img"
aria-label={`${data.industryName}の工程・分類の中で、当社が置かれた分類は${data.images.stages.filter((st) => st.placed).map((st) => st.label).join("、")}です。`}
>
<p className={styles.positionMapLabel}>
{B(`${data.industryName}の工程・分類の中で当社の位置`, `Where this company sits in the ${data.industryNameEn} structure`)}
</p>
<ul className={styles.positionChips}>
{data.images.stages.map((stage) => (
<li
key={stage.key}
className={stage.placed? `${styles.positionChip} ${styles.positionChipPlaced}`: styles.positionChip}
>
{stage.labelEn? B(stage.label, stage.labelEn): stage.label}
{stage.placed && <span className={styles.positionHere}>{B("当社", "Here")}</span>}
</li>
))}
</ul>
</div>
)}
</div>
</div>
{/* JCE-259: the premium report entrance sits directly under the hero image as
one thin line, so the company name leads the page (operator 2026-12-09). */}
{reportCta}
{data.profile.length > 0 && (
<>
<div className={styles.profileStrip}>
{data.profile.map((cell) => (
<div key={cell.label} className={styles.profileCell}>
<p className={styles.profileLabel}>{B(cell.label, cell.labelEn)}</p>
<p className={styles.profileValue}>{B(cell.value, cell.valueEn)}</p>
{cell.sub && <p className={styles.profileSub}>{cell.subEn? B(cell.sub, cell.subEn): cell.sub}</p>}
</div>
))}
</div>
</>
)}
</header>
{actions}
{/* JCE-250 (roadmap 62): the newest filing beside the meaning snapshot, so the
    earnings-night reader sees what just arrived and what it means on the same
    first screen. Title verbatim, one tap to the original PDF; the full list
    stays in 一次資料 below. Companies with no filing in the list show nothing. */}
{/* §2-2 モード切替＋セクション選択（上部固定） */}
<div className={`${styles.stickyBar} glass-bar`} data-top-bar ref={stickyBarRef}>
<nav aria-label="このページの項目" className={styles.chipNav}>
<ul ref={chipListRef} className={styles.chipList} role="tablist" aria-label="このページの項目">
{sectionDefs.map((section) => (
<li key={section.id} className={styles.chipItem} role="presentation">
<a href={`#${section.id === "overview" ? "detail-top" : section.id}`} data-section={section.id}
role="tab" aria-selected={activeTab === section.id}
onClick={(e) => { e.preventDefault(); selectTab(section.id); }}
className={activeTab === section.id? `${styles.chip} ${styles.chipActive}`: styles.chip}>
{section.label}
</a>
</li>
))}
</ul>
</nav>
<div className={`${styles.modeTabs} glass-seg`} role="tablist" aria-label="表示モード">
<button type="button" role="tab" aria-selected={mode === "job"} className={styles.modeTab} onClick={() => setMode("job")}><span className={styles.modeFull}>{B("就活生向け", "For job seekers")}</span><span className={styles.modeShort}>{B("就活", "Jobs")}</span></button>
<button type="button" role="tab" aria-selected={mode === "investor"} className={styles.modeTab} onClick={() => setMode("investor")}><span className={styles.modeFull}>{B("投資家向け", "For investors")}</span><span className={styles.modeShort}>{B("投資", "Invest")}</span></button>
</div>

</div>

<div id="detail-overview" data-tab-panel="overview">
{snapshot}
{data.filings && data.filings.disclosures.length > 0 && (
<p className={styles.latestFiling}>
<span className={styles.latestFilingLabel}>{B("最新の開示", "Latest filing")}</span>
<span className="figures">{formatDateJa(data.filings.disclosures[0].submittedAt)}</span>
<a href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${data.filings.disclosures[0].docId}.pdf`} target="_blank" rel="noreferrer">
{data.filings.disclosures[0].title}
</a>
<a href="#detail-filings">{B("開示の一覧へ", "All filings")}</a>
</p>
)}


{/* 着目指標サマリー（モードで切替）。データが無いセルは欄ごと出さない。 */}
{((mode === "job" && hc) || (mode === "investor" && fin && latestRow)) && (
<div className={styles.summaryStrip} aria-label="主要指標">
{mode === "job" && hc ? (
<>
{hc.salaryManYen !== null && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B("平均年間給与（提出会社）", "Average annual salary (filing co.)")}</p>
<p className={styles.summaryValue}>{manYen(hc.salaryManYen)}</p>
<p className={styles.summarySub}>{B(`${hc.fiscalYear} 有価証券報告書`, `${hc.fiscalYear} annual securities report`)}</p>
</div>
)}
{hc.ageLabel && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B("平均年齢（提出会社）", "Average age (filing co.)")}</p>
<p className={styles.summaryValue}>{B(hc.ageLabel, hc.ageLabelEn?? hc.ageLabel)}</p>
<p className={styles.summarySub}>{B(`${hc.fiscalYear} 有価証券報告書`, `${hc.fiscalYear} annual securities report`)}</p>
</div>
)}
{hc.tenureLabel && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B("平均勤続年数（提出会社）", "Average years of service (filing co.)")}</p>
<p className={styles.summaryValue}>{B(hc.tenureLabel, hc.tenureLabelEn?? hc.tenureLabel)}</p>
<p className={styles.summarySub}>{B(`${hc.fiscalYear} 有価証券報告書`, `${hc.fiscalYear} annual securities report`)}</p>
</div>
)}
{hc.employeesConsolidated != null ? (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B("従業員数（連結）", "Employees (consolidated)")}</p>
<p className={styles.summaryValue}>{B(`${grouped.format(hc.employeesConsolidated)}人`, grouped.format(hc.employeesConsolidated))}</p>
<p className={styles.summarySub}><F s={hc.consolidatedFiscalYear?? ""} /></p>
</div>
) : hc.salaryMedianManYen !== null ? (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B("業界中央値・平均年間給与", "Industry median salary")}</p>
<p className={styles.summaryValue}>{manYen(hc.salaryMedianManYen)}</p>
<p className={styles.summarySub}>{B(`${hc.industryName} ${hc.salaryMedianMembers}社（各社最新期）`, `${hc.industryNameEn}, ${hc.salaryMedianMembers} companies (latest each)`)}</p>
</div>
) : null}
{hc.employeesFilingCompany != null && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B("従業員数（提出会社）", "Employees (filing co.)")}</p>
<p className={styles.summaryValue}>{B(`${grouped.format(hc.employeesFilingCompany)}人`, grouped.format(hc.employeesFilingCompany))}</p>
<p className={styles.summarySub}>{B(`${hc.fiscalYear} 有価証券報告書`, `${hc.fiscalYear} annual securities report`)}</p>
</div>
)}
</>
) : fin && latestRow ? (
<>
{latestRow.revenue !== null && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B(`${fin.revenueLabel}（最新期）`, `${fin.revenueLabelEn} (latest)`)}</p>
<p className={styles.summaryValue}><F s={formatYen(latestRow.revenue)} /></p>
<p className={styles.summarySub}>{latestRow.revenueYoYPercent === null ? <F s={latestRow.fiscalYear} /> : B(`${latestRow.fiscalYear}／前期比 ${signedPercent(latestRow.revenueYoYPercent)}`, `${latestRow.fiscalYear} / YoY ${signedPercent(latestRow.revenueYoYPercent)}`)}</p>
</div>
)}
{latestRow.profit !== null && fin.profitLabel && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B(`${fin.profitLabel}（最新期）`, `${fin.profitLabelEn} (latest)`)}</p>
<p className={styles.summaryValue}><F s={formatYen(latestRow.profit)} /></p>
<p className={styles.summarySub}>{latestRow.profitYoYPercent === null ? <F s={latestRow.fiscalYear} /> : B(`${latestRow.fiscalYear}／前期比 ${signedPercent(latestRow.profitYoYPercent)}`, `${latestRow.fiscalYear} / YoY ${signedPercent(latestRow.profitYoYPercent)}`)}</p>
</div>
)}
{latestRow.netIncome !== null && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B(`${fin.netIncomeLabel}（最新期）`, `${fin.netIncomeLabelEn} (latest)`)}</p>
<p className={styles.summaryValue}><F s={formatYen(latestRow.netIncome)} /></p>
<p className={styles.summarySub}><F s={latestRow.fiscalYear} /></p>
</div>
)}
{latestRow.netMarginPercent !== null && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B("純利益率（計算値）", "Net margin (computed)")}</p>
<p className={styles.summaryValue}>{percent(latestRow.netMarginPercent)}</p>
<p className={styles.summarySub}>{B(`${fin.netIncomeLabel} ÷ ${fin.revenueLabel}（${latestRow.fiscalYear}）`, `${fin.netIncomeLabelEn} ÷ ${fin.revenueLabelEn} (${latestRow.fiscalYear})`)}</p>
</div>
)}
</>
) : null}
</div>
)}

{/* 事業内容の詳細は折りたたみで残す（2026-12-09指示で「事業領域」の
分類カード群は省いた。業界の中の位置はヒーローの分類チップで示す）。 */}
{data.description && data.images.stages.length > 0 && (
<DetailDisclosure id="detail-work-detail" label={B("事業内容を詳しく見る", "About the business in detail")} labelText="事業内容を詳しく見る">
<p>{data.descriptionEn? B(data.description, data.descriptionEn): data.description}</p>
{data.images.stages.filter((st) => st.placed).map((stage) => (
<p key={stage.key}>{B(`当社が置かれた分類「${stage.label}」：${stage.description}`, `This company's category, ${stage.labelEn?? stage.label}: ${stage.descriptionEn?? stage.description}`)}</p>
))}
{data.segments && (
<p>{B(
`金額の内訳は下の「事業内容・収益構造」（${data.segments.fiscalYear}のセグメント別${data.segments.label}）にあります。セグメントは会社が報告する区分で、業界構造の分類とは別の分け方です。`,
`For amounts, see "Business and revenue structure" below (${data.segments.labelEn} by segment, ${data.segments.fiscalYear}). Segments are the divisions the company reports, a different division from the industry structure.`,
)}</p>
)}
</DetailDisclosure>
)}

</div>

<div className={styles.sections} data-mode={mode}>
{/* §2-3 人的資本・処遇ファクト */}
{hc && (
<section id="detail-human" data-tab-panel="detail-human" className={`${styles.section} ${styles.orderHuman}`} aria-label="給与・待遇・人的資本">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("給与・待遇・人的資本", "Pay, conditions and people")}</h2>
<span className={styles.sectionPeriod}>{B(`対象期：${hc.fiscalYear}（提出会社）`, `Period: ${hc.fiscalYear} (filing company)`)}</span>
</div>
{humanNote && <p className="mb-3 text-sm text-muted-foreground">{B(humanNote.ja, humanNote.en)}</p>}
<RegistrationGate title={B("給与・待遇・人的資本", "Pay, conditions and people")}>
<div className={styles.cardGrid}>
<div className={styles.card}>
<p className={styles.cardTitle}>{B("平均年間給与", "Average annual salary")}</p>
<p className={styles.bigFigure}>
{hc.salaryManYen!== null? hc.salaryManYen.toLocaleString("ja-JP", { maximumFractionDigits: 1}): "—"}
<span className={styles.unit}>{B("万円", "¥10k")}</span>
</p>
{hc.salaryManYen!== null && hc.salaryMedianManYen!== null && (
<CompareBars
companyLabel={B("当社", "This company")}
companyValue={hc.salaryManYen}
companyText={manYen(hc.salaryManYen)}
medianLabel={B("業界中央値", "Industry median")}
medianValue={hc.salaryMedianManYen}
medianText={manYen(hc.salaryMedianManYen)}
/>
)}
</div>
<div className={styles.card}>
<p className={styles.cardTitle}>{B("平均勤続年数・従業員数", "Years of service & employees")}</p>
<p className={styles.bigFigure}>
{hc.tenureLabel? B(hc.tenureLabel, hc.tenureLabelEn?? hc.tenureLabel): "—"}
<span className={styles.unit}>{B("平均勤続", "avg. service")}</span>
</p>
{hc.tenureYears!== null && hc.tenureMedianYears!== null && (
<CompareBars
companyLabel={B("当社", "This company")}
companyValue={hc.tenureYears}
companyText={B(`${hc.tenureYears.toFixed(1)}年`, `${hc.tenureYears.toFixed(1)} yrs`)}
medianLabel={B("業界中央値", "Industry median")}
medianValue={hc.tenureMedianYears}
medianText={B(`${hc.tenureMedianYears.toFixed(1)}年`, `${hc.tenureMedianYears.toFixed(1)} yrs`)}
/>
)}
<div className={styles.factList}>
{hc.ageLabel && (
<div className={styles.factRow}>
<span>{B("平均年齢（提出会社）", "Average age (filing company)")}</span>
<span className={styles.factValue}>{B(hc.ageLabel, hc.ageLabelEn?? hc.ageLabel)}</span>
</div>
)}
{hc.femaleManagerPercent !== null && (
<div className={styles.factRow}>
<span>{B("管理職に占める女性労働者の割合（提出会社）", "Women in managerial positions (filing company)")}</span>
<span className={styles.factValue}>{`${hc.femaleManagerPercent}%`}</span>
</div>
)}
{hc.maleChildcareLeavePercent !== null && (
<div className={styles.factRow}>
<span>{B("男性労働者の育児休業取得率（提出会社）", "Male employees taking childcare leave (filing company)")}</span>
<span className={styles.factValue}>{`${hc.maleChildcareLeavePercent}%`}</span>
</div>
)}
{hc.genderWageGapPercent !== null && (
<div className={styles.factRow}>
<span>{B("労働者の男女の賃金の差異（提出会社・全労働者）", "Gender wage gap, all employees (filing company)")}</span>
<span className={styles.factValue}>{`${hc.genderWageGapPercent}%`}</span>
</div>
)}
<div className={styles.factRow}>
<span>{B("従業員数（提出会社）", "Employees (filing company)")}</span>
<span className={styles.factValue}>
{hc.employeesFilingCompany!== null? B(`${grouped.format(hc.employeesFilingCompany)}人`, grouped.format(hc.employeesFilingCompany)): "—"}
</span>
</div>
{hc.employeesConsolidated !== null && (
<div className={styles.factRow}>
<span>{B(`従業員数（連結${hc.consolidatedFiscalYear? `・${hc.consolidatedFiscalYear}`: ""}）`, `Employees (consolidated${hc.consolidatedFiscalYear? `, ${hc.consolidatedFiscalYear}`: ""})`)}</span>
<span className={styles.factValue}>
{hc.employeesConsolidated!== null? B(`${grouped.format(hc.employeesConsolidated)}人`, grouped.format(hc.employeesConsolidated)): "—"}
</span>
</div>
)}
</div>
</div>
</div>
<DetailDisclosure id="detail-human-detail" label={B("給与・勤続の読み方を詳しく見る", "How to read pay and years of service")} labelText="給与・勤続の読み方を詳しく見る">
<p>{B(
`平均年間給与は基準外賃金（残業代など）と賞与を含むため、初任給や月給とは直接比べられません。業界中央値は各社の最新期を使うため、対象期がずれる場合があります。`,
`Average annual salary includes non-scheduled wages (such as overtime) and bonuses, so it cannot be compared directly with a starting or monthly salary. Industry medians use each company's latest period, so periods may differ.`,
)}</p>
</DetailDisclosure>
</RegistrationGate>
</section>
)}

{/* §2-4 事業内容・収益構造 */}
{data.segments && (
<section id="detail-segments" data-tab-panel="detail-segments" className={`${styles.section} ${styles.orderSegments}`} aria-label="事業内容・収益構造">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("事業内容・収益構造", "Business and revenue structure")}</h2>
<span className={styles.sectionPeriod}>{B(`対象期：${data.segments.fiscalYear}`, `Period: ${data.segments.fiscalYear}`)}</span>
</div>
<RegistrationGate title={B("事業内容・収益構造", "Business and revenue structure")}>
<div className={styles.card}>
{data.segments.items.filter((item) => item.amount > 0).length >= 2 && (
<div className="mb-6">
<h3 className="mb-1 font-serif text-lg font-semibold">{B(`事業ごとの${data.segments.label}の大きさ`, `Size of each business by ${data.segments.labelEn}`)}</h3>
{segmentNote && <p className="mb-3 text-sm text-muted-foreground">{B(segmentNote.ja, segmentNote.en)}</p>}
<SegmentTreemap items={data.segments.items} label={data.segments.label} />
</div>
)}
</div>
<StackedRows
className="mt-4"
rows={[
...data.segments.items.map((item) => ({
key: item.name,
title: B(item.name, item.nameEn?? item.name),
cells: [
{
label: B(`${data.segments!.fiscalYear}（億円）`, `${data.segments!.fiscalYear} (¥100M)`),
value: `${oku(item.amount)}（${percent(item.sharePercent)}）`,
strong: true,
},
...(data.segments!.previousFiscalYear
? [
{
label: B(`${data.segments!.previousFiscalYear}（億円）`, `${data.segments!.previousFiscalYear} (¥100M)`),
value: oku(item.previousAmount),
},
]
: []),
...(data.segments!.profitLabel
? [
{
label: B(`${data.segments!.profitLabel}（億円）`, `${data.segments!.profitLabelEn ?? data.segments!.profitLabel} (¥100M)`),
value: oku(item.profit),
},
{
label: B("利益率（計算値）", "Margin (computed)"),
value: percent(item.profitMarginPercent),
},
]
: []),
...(data.segments!.capexLabel
? [{ label: B("設備投資（億円）", "Capital expenditure (¥100M)"), value: oku(item.capex)}]
: []),
],
})),
{
key: "total",
title: B("合計", "Total"),
cells: [
{
label: B(`${data.segments.fiscalYear}（億円）`, `${data.segments.fiscalYear} (¥100M)`),
value: `${oku(data.segments.total)}（100.0%）`,
strong: true,
},
...(data.segments.previousFiscalYear
? [
{
label: B(`${data.segments.previousFiscalYear}（億円）`, `${data.segments.previousFiscalYear} (¥100M)`),
value: oku(data.segments.items.reduce((acc, i) => acc + (i.previousAmount ?? 0), 0)),
},
]
: []),
...(data.segments.profitLabel
? [
{
label: B(`${data.segments.profitLabel}（億円）`, `${data.segments.profitLabelEn ?? data.segments.profitLabel} (¥100M)`),
value: oku(data.segments.items.reduce((acc, i) => acc + (i.profit ?? 0), 0)),
},
{ label: B("利益率（計算値）", "Margin (computed)"), value: "—" },
]
: []),
],
},
]}
/>
<div className={`${styles.tableWrap} ${styles.desktopTableWrap}`}>
<table className={styles.table} aria-label="セグメント別の金額と構成比の表">
<thead>
<tr>
<th scope="col">{B("セグメント", "Segment")}</th>
<th scope="col">{data.segments.fiscalYear}</th>
<th scope="col">{B("構成比", "Share")}</th>
{data.segments.previousFiscalYear && <th scope="col">{data.segments.previousFiscalYear}</th>}
{data.segments.profitLabel && <th scope="col">{B(data.segments.profitLabel, data.segments.profitLabelEn?? data.segments.profitLabel)}</th>}
{data.segments.profitLabel && <th scope="col">{B("利益率（計算値）", "Margin (computed)")}</th>}
{data.segments.capexLabel && <th scope="col">{B("設備投資", "Capital expenditure")}</th>}
</tr>
</thead>
<tbody>
{data.segments.items.map((item) => (
<tr key={item.name}>
<td>{B(item.name, item.nameEn?? item.name)}</td>
<td>{oku(item.amount)}</td>
<td>{percent(item.sharePercent)}</td>
{data.segments!.previousFiscalYear && <td>{oku(item.previousAmount)}</td>}
{data.segments!.profitLabel && <td>{oku(item.profit)}</td>}
{data.segments!.profitLabel && <td>{percent(item.profitMarginPercent)}</td>}
{data.segments!.capexLabel && <td>{oku(item.capex)}</td>}
</tr>
))}
<tr>
<td>{B("合計", "Total")}</td>
<td>{oku(data.segments.total)}</td>
<td>100.0%</td>
{data.segments.previousFiscalYear && (
<td>
{oku(
data.segments.items.reduce(
(acc, i) => acc + (i.previousAmount?? 0),
0,
),
)}
</td>
)}
{data.segments.profitLabel && (
<td>{oku(data.segments.items.reduce((acc, i) => acc + (i.profit?? 0), 0))}</td>
)}
{data.segments.profitLabel && <td>—</td>}
{data.segments.capexLabel && <td>{oku(data.segments.items.reduce((acc, i) => acc + (i.capex?? 0), 0))}</td>}
</tr>
</tbody>
</table>
</div>
{data.segments.salesBridge && (
<SegmentBridge
bars={data.segments.salesBridge}
title={`${data.segments.label}の増減（事業ごと、計算値）`}
titleEn={`Change in ${data.segments.labelEn.toLowerCase()} by business (computed)`}
note="前期の合計から当期の合計まで、事業ごとの増減（当期 − 前期）を大きい順に並べています。"
noteEn="From last year's total to this year's: each business's change (this year − last year), largest first."
/>
)}
{data.segments.profitBridge && (
<SegmentBridge
bars={data.segments.profitBridge}
title="事業の利益と連結の営業利益（計算値）"
titleEn="Business profit and consolidated operating income (computed)"
note="事業ごとの利益を足し、連結損益計算書の営業利益までの差を1本で示しています。差の内訳は登録していません。"
noteEn="Each business's profit added up, then one step to the operating income of the consolidated income statement. The breakdown of that step is not registered."
/>
)}
<DetailDisclosure id="detail-segments-detail" label={B("セグメントの見方を詳しく見る", "How to read the segments")} labelText="セグメントの見方を詳しく見る">
<p>{B(
`区分は会社ごとに決めるため他社とそのまま比べられず、${data.segments.label}には内部取引が含まれる場合があるため合計が連結売上高と一致しないことがあります。`,
`Each company decides its own divisions, so they cannot be compared directly with another company's; ${data.segments.labelEn} may include intersegment transactions, so the total may not match consolidated revenue.`,
)}{(data.segments.profitLabel || data.segments.previousFiscalYear) && B(
`${data.segments.profitLabel? `${data.segments.profitLabel}は全社費用などの調整前の利益で、合計は連結の利益と一致しない場合があります。`: ""}${data.segments.previousFiscalYear? `区分が変わった場合、${data.segments.previousFiscalYear}の数値も新しい区分に組み替えて併記されることがあります。`: ""}`,
[
data.segments.profitLabel && `${data.segments.profitLabelEn?? data.segments.profitLabel} is before adjustments such as company-wide costs, so the total may not match consolidated profit.`,
data.segments.previousFiscalYear && `Where divisions changed, ${data.segments.previousFiscalYear} figures may be restated into the new divisions.`,
].filter(Boolean).join(" ").replace(/^/, " "),
)}</p>
</DetailDisclosure>
</RegistrationGate>
</section>
)}

{/* §2-5 財務推移 */}
{fin && (
<section id="detail-financials" data-tab-panel="detail-financials" className={`${styles.section} ${styles.orderFinancials}`} aria-label="財務推移">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("財務推移", "Financial trend")}</h2>
<span className={styles.sectionPeriod}>{B(`対象期：${fin.rows[0]?.fiscalYear}〜${latestRow?.fiscalYear}（${fin.scope.ja}）`, `Periods: ${fin.rows[0]?.fiscalYear}–${latestRow?.fiscalYear} (${fin.scope.en})`)}</span>
</div>
{financialNote && <p className="mb-3 text-sm text-muted-foreground">{B(financialNote.ja, financialNote.en)}</p>}
<RegistrationGate title={B("財務推移", "Financial trend")}>
<FinancialChart data={fin} />
<StackedRows
layout="periods"
className="mt-4"
rows={[
{
key: "revenue",
title: B(`${fin.revenueLabel}（億円）`, `${fin.revenueLabelEn} (¥100M)`),
cells: fin.rows.map((row, i) => ({
label: shortFiscalYear(row.fiscalYear),
value: (
<>
{oku(row.revenue)}
<span className="block text-[0.625rem] font-normal text-muted-foreground">{signedPercent(row.revenueYoYPercent)}</span>
</>
),
strong: i === fin.rows.length - 1,
})),
},
...(fin.profitLabel
? [
{
key: "profit",
title: B(`${fin.profitLabel}（億円）`, `${fin.profitLabelEn ?? fin.profitLabel} (¥100M)`),
cells: fin.rows.map((row, i) => ({
label: shortFiscalYear(row.fiscalYear),
value: (
<>
{oku(row.profit)}
<span className="block text-[0.625rem] font-normal text-muted-foreground">{signedPercent(row.profitYoYPercent)}</span>
</>
),
strong: i === fin.rows.length - 1,
})),
},
]
: []),
{
key: "net-income",
title: B(`${fin.netIncomeLabel}（億円）`, `${fin.netIncomeLabelEn} (¥100M)`),
cells: fin.rows.map((row, i) => ({
label: shortFiscalYear(row.fiscalYear),
value: oku(row.netIncome),
strong: i === fin.rows.length - 1,
})),
},
{
key: "net-margin",
title: B("純利益率（計算値）", "Net margin (computed)"),
cells: fin.rows.map((row, i) => ({
label: shortFiscalYear(row.fiscalYear),
value: percent(row.netMarginPercent),
strong: i === fin.rows.length - 1,
})),
},
]}
/>
<p className="mt-2 text-xs leading-5 text-muted-foreground md:hidden print:hidden">
{B(
"金額は億円表示、下段は前期比（計算値）です。出典は最下部「注釈・出典」にあります。",
"Amounts are in ¥100M; the lower line is year-on-year change (computed). Sources are in the annotations at the bottom.",
)}
</p>
<div className={`${styles.tableWrap} ${styles.desktopTableWrap}`}>
<table className={styles.table} aria-label="財務推移の数値表">
<thead>
<tr>
<th scope="col">{B("対象期", "Period")}</th>
<th scope="col">{B(fin.revenueLabel, fin.revenueLabelEn)}</th>
<th scope="col">{B("前期比", "YoY")}</th>
{fin.profitLabel && <th scope="col">{B(fin.profitLabel, fin.profitLabelEn?? fin.profitLabel)}</th>}
{fin.profitLabel && <th scope="col">{B("前期比", "YoY")}</th>}
<th scope="col">{B(fin.netIncomeLabel, fin.netIncomeLabelEn)}</th>
<th scope="col">{B("純利益率（計算値）", "Net margin (computed)")}</th>
</tr>
</thead>
<tbody>
{fin.rows.map((row) => (
<tr key={row.fiscalYear}>
<td>{row.fiscalYear}</td>
<td>{oku(row.revenue)}</td>
<td>{signedPercent(row.revenueYoYPercent)}</td>
{fin.profitLabel && <td>{oku(row.profit)}</td>}
{fin.profitLabel && <td>{signedPercent(row.profitYoYPercent)}</td>}
<td>{oku(row.netIncome)}</td>
<td>{percent(row.netMarginPercent)}</td>
</tr>
))}
</tbody>
</table>
</div>
<DetailDisclosure id="detail-financials-detail" label={B("財務推移の読み方を詳しく見る", "How to read the financial trend")} labelText="財務推移の読み方を詳しく見る">
<p>{B(
`${fin.revenueLabel}（左軸）と${fin.profitLabel?? "利益"}（右軸）は目盛りが異なるため高さ同士は比べられません。金額は億円に丸めているため、表から計算し直すと前期比や純利益率がわずかにずれる場合があります。会計基準や集計の範囲が前期と違う年と、前期が0以下の項目には、前期比を付けていません。`,
`${fin.revenueLabelEn} (left axis) and ${fin.profitLabelEn?? "profit"} (right axis) use different scales, so their heights cannot be compared. Amounts are rounded to ¥100M, so recomputing from the table may differ slightly. No year-on-year change is given where the accounting standard or scope differs from the prior year, or where the prior figure is zero or below.`,
)}</p>
</DetailDisclosure>
</RegistrationGate>
</section>
)}

{financialsSection && <div className={styles.orderFinancialsDetail}>{financialsSection}</div>}

{/* §2-6 業界・競合比較 */}
{data.peers && (
<section id="detail-peers" data-tab-panel="detail-peers" className={`${styles.section} ${styles.orderPeers}`} aria-label="業界・競合比較">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("業界・競合比較", "Industry and peer comparison")}</h2>
<span className={styles.sectionPeriod}>{B(`${data.peers.industryName}・掲載${data.peers.industryMembers}社`, `${data.peers.industryNameEn}, ${data.peers.industryMembers} listed companies`)}</span>
</div>
{peersNote && <p className="mb-3 text-sm text-muted-foreground">{B(peersNote.ja, peersNote.en)}</p>}
<RegistrationGate title={B("業界・競合比較", "Industry and peer comparison")}>
<StackedRows
className="mt-4"
rows={data.peers.rows.map((row) => ({
key: row.id,
title: row.isSelf ? row.name : <Link href={`/companies/${row.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{row.name}</Link>,
subtitle: row.isSelf ? B("当社", "This company") : undefined,
cells: [
{ label: B("対象期", "Period"), value: row.fiscalYear },
{ label: B("売上高（億円）", "Revenue (¥100M)"), value: oku(row.revenue), strong: true },
{ label: B("純利益率（計算値）", "Net margin (computed)"), value: percent(row.netMarginPercent) },
{ label: B("平均年間給与", "Avg. annual salary"), value: manYen(row.salaryManYen) },
],
}))}
/>
<div className={`${styles.tableWrap} ${styles.desktopTableWrap}`}>
<table className={styles.table} aria-label="業界・競合比較の表">
<thead>
<tr>
<th scope="col">{B("会社", "Company")}</th>
<th scope="col">{B("対象期", "Period")}</th>
<th scope="col">{B("売上高（億円）", "Revenue (¥100M)")}</th>
<th scope="col">{B("純利益率（計算値）", "Net margin (computed)")}</th>
<th scope="col">{B("平均年間給与", "Avg. annual salary")}</th>
</tr>
</thead>
<tbody>
{data.peers.rows.map((row) => (
<tr key={row.id} className={row.isSelf? styles.selfRow: undefined}>
<td>
{row.isSelf? (
row.name
): (
<Link href={`/companies/${row.id}`}>{row.name}</Link>
)}
</td>
<td>{row.fiscalYear}</td>
<td>{oku(row.revenue)}</td>
<td>{percent(row.netMarginPercent)}</td>
<td>{manYen(row.salaryManYen)}</td>
</tr>
))}
</tbody>
</table>
</div>
{data.peers.marginPoints.length >= 10 && (
<div className="mt-8">
<h3 className="mb-1 font-serif text-lg font-semibold">{B(`${data.peers.industryName} ${data.peers.marginPoints.length}社 — 純利益率の分布`, `${data.peers.industryNameEn}: net-margin distribution (${data.peers.marginPoints.length} companies)`)}</h3>
<MarginDistribution points={data.peers.marginPoints} industryName={data.peers.industryName} />
</div>
)}
<DetailDisclosure id="detail-peers-detail" label={B("比較の前提を詳しく見る", "Basis of this comparison")} labelText="比較の前提を詳しく見る">
<p>{B(
`並べた会社は${data.peers.industryName}${data.peers.industryMembers}社から売上高の近さだけで選んだもので、当社が挙げた競合ではありません。対象期と事業の内訳が異なる会社同士では、同じ指標でも意味合いが変わる場合があります。`,
`The companies are chosen from the ${data.peers.industryMembers} in ${data.peers.industryNameEn} by closeness of revenue alone, not competitors this company names. Where periods and business mixes differ, the same indicator can mean different things.`,
)}</p>
</DetailDisclosure>
</RegistrationGate>
</section>
)}

{/* §2-7 企業間ネットワーク */}
{data.network && (
<section id="detail-network" data-tab-panel="detail-network" className={`${styles.section} ${styles.orderNetwork}`} aria-label="企業間ネットワーク">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("企業間ネットワーク", "Company network")}</h2>
<span className={styles.sectionPeriod}>{B(`関係${data.network.items.length}件`, `${data.network.items.length} relationships`)}</span>
</div>
{networkNote && <p className="mb-3 text-sm text-muted-foreground">{B(networkNote.ja, networkNote.en)}</p>}
<NetworkDiagram name={data.name} items={data.network.items} />
<div className={styles.networkList}>
{data.network.items.slice(0, 24).map((item, i) => (
<div className={styles.networkItem} key={`${item.id}-${item.kindLabel}-${i}`}>
{item.industryId && (
<div className={styles.networkThumb} aria-hidden>
<Image
src={INDUSTRY_IMAGES[item.industryId]}
alt=""
fill
placeholder="blur"
sizes="4.5rem"
className={styles.photoFill}
/>
</div>
)}
<div className={styles.networkBody}>
<div className={styles.networkHead}>
<Link href={`/companies/${item.id}`} className={styles.networkName}>
{item.name}
</Link>
<span className={styles.kindTag}>{B(item.kindLabel, item.kindLabelEn)}</span>
{item.inbound && <span className={styles.kindTag}>{B("ほかの会社の項目に記載", "Listed in another company's entry")}</span>}
</div>
<p className={styles.networkDesc}>{item.descriptionEn? B(item.description, item.descriptionEn): item.description}</p>
</div>
</div>
))}
</div>
{data.network.items.length > 24 && (
<p className={styles.networkMore}>
{B(`ほか${data.network.items.length - 24}件は`, `${data.network.items.length - 24} more in `)}
<a href="#connections">{B("つながりの詳細", "the detailed connections list")}</a>
{B("にあります。", ".")}
</p>
)}
<DetailDisclosure id="detail-network-detail" label={B("関係の説明を詳しく見る", "About these relationships")} labelText="関係の説明を詳しく見る">
<p>{B(
"「取引先」は仕入先・顧客・取引関係、「関連企業」は親会社・子会社・関連会社・その他の関係会社・大株主、「同業他社」は同じ業界・競合、どれにも当たらない関係は「その他のつながり」です。一覧の順は関係の強さの順ではありません。",
"\"Trading partners\" are suppliers, customers and business partners; \"Related companies\" are parents, subsidiaries, affiliates, other affiliated companies and major shareholders; \"Same industry\" are same-industry and competitor relationships; anything else is \"Other connections\". The list order is not an order of strength.",
)}</p>
</DetailDisclosure>
</section>
)}

{/* §2-8 一次資料 */}
{data.filings && (
<section id="detail-filings" data-tab-panel="detail-filings" className={`${styles.section} ${styles.orderFilings}`} aria-label="有価証券報告書・一次資料">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("有価証券報告書・一次資料", "Annual securities report and primary sources")}</h2>
<span className={styles.sectionPeriod}>{B("EDINET提出書類", "EDINET filings")}</span>
</div>
{filingsNote && <p className="mb-3 text-sm text-muted-foreground">{B(filingsNote.ja, filingsNote.en)}</p>}
{data.filings.disclosures.length > 0 && (
<div className={styles.card}>
<DisclosureTimeline disclosures={data.filings.disclosures} generatedAt={data.filings.generatedAt} hideSourceNote />
</div>
)}
{data.filings.sources.length > 0 && (
<div className={styles.sourceList}>
{data.filings.sources.map((source) => (
<div className={styles.sourceItem} key={`${source.title}-${source.url}`}>
<a href={source.url} target="_blank" rel="noreferrer">
{source.title}
</a>
<span className={styles.sourcePublisher}>{source.publisher}</span>
</div>
))}
</div>
)}
<dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
{data.identifiers.map((item) => (
<div key={item.label} className="min-w-0">
<dt className="text-xs text-muted-foreground">{B(item.label, item.labelEn)}</dt>
<dd className="figures break-all">{item.value}</dd>
</div>
))}
</dl>
<FilingNotes companyId={data.id} />
<FilingChanges companyId={data.id} />
<DetailDisclosure id="detail-filings-detail" label={B("出典・対象期の詳細を見る", "Sources and periods in detail")} labelText="出典・対象期の詳細を見る">
{data.filings.sources.length > 0 && (
<p>{B(
`数値を確かめる場合は、上の${data.filings.sources.length}件のうち対象期の合う原文で「従業員の状況」「主要な経営指標等の推移」セグメント注記などを確認できます。`,
`To check a figure, see "Employees", "Key financial indicators", the segment note and so on in whichever of the ${data.filings.sources.length} documents above matches the period.`,
)}</p>
)}
</DetailDisclosure>
</section>
)}
</div>

{extraSections}
<section id="detail-report" data-tab-panel="report" aria-label="分析・レポート" className={styles.reportPanel}>
<Link href={`/companies/${data.id}/report`} className={styles.reportPanelLink}>
<span className={styles.reportPanelTitle}>{B("企業レポート", "Company report")}</span>
<span className={styles.reportPanelGloss}>{B("「この会社の今」と5期の数字を、印刷できる1枚に", "This company now, and five years of figures, on one printable page")}</span>
<span aria-hidden className="arrow-icon">→</span>
</Link>
</section>
<PageAnnotations groups={visibleAnnotations} title={B("注釈・出典", "Notes and sources")} />

</div>
);
}
