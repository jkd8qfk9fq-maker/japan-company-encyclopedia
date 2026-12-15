"use client";

import Image from "next/image";
import Link from "next/link";
import { INDUSTRY_IMAGES} from "@/assets/industries";
import { pickIndustryImage} from "@/assets/industries/variants";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode} from "react";
import { FavoriteButton} from "@/components/company/favorite-button";
import { PageAnnotations, type AnnotationGroup} from "@/components/annotations/page-annotations";
import { StackedRows, shortFiscalYear} from "@/components/company/stacked-rows";
import { DisclosureTimeline} from "@/components/company/disclosure-timeline";
import { MarginDistribution, SegmentTreemap} from "@/components/charts/chart-types";
import { formatDateJa, formatYen} from "@/lib/utils/format";
import { T} from "@/components/i18n/t";
import type { CompanyDetailData} from "./detail-data";
import styles from "./company-detail.module.css";

/** Bilingual interface text (JCE-123): both languages render, CSS shows the reader's. */
const B = (ja: string, en: string) => <T m={{ ja, en}} />;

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
return B(`${n}万円`, `¥${n}0k`);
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
<div className={styles.legend} aria-hidden>
<span className={styles.legendItem}>
<span className={styles.swatchCompany} />
{companyLabel}
</span>
<span className={styles.legendItem}>
<span className={styles.swatchMedian} />
{medianLabel}
</span>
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
const order = ["取引先", "関連企業", "同業他社", "その他のつながり"] as const;
const GROUP_EN: Record<(typeof order)[number], string> = {
取引先: "Trading partners",
関連企業: "Related companies",
同業他社: "Same industry",
その他のつながり: "Other connections",
};
const groups = order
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
extraSectionDefs?: DetailSectionDef[];
extraAnnotations?: AnnotationGroup[];
}) {
const [mode, setMode] = useState<Mode>(data.humanCapital? "job": "investor");
const hc = data.humanCapital;
const fin = data.financials;
const latestRow = fin?.rows[fin.rows.length - 1];

// §2-2 + section jump nav, pinned under the site header (operator request
// 2026-12-07: 選択肢は上の方で). Only sections that render get a chip.
const coreSectionDefs = [
hc && { id: "detail-human", label: B("給与・人的資本", "Pay & people"), lead: mode === "job"? 1: 3},
data.segments && { id: "detail-segments", label: B("事業・収益構造", "Business & revenue"), lead: 2},
fin && { id: "detail-financials", label: B("財務推移", "Financial trend"), lead: mode === "job"? 3: 1},
data.peers && { id: "detail-peers", label: B("競合比較", "Peer comparison"), lead: 4},
data.network && { id: "detail-network", label: B("つながり", "Connections"), lead: 5},
data.filings && { id: "detail-filings", label: B("一次資料", "Primary sources"), lead: 6},
].filter((x): x is { id: string; label: ReactElement; lead: number} => Boolean(x))
.sort((a, b) => a.lead - b.lead);
// JCE-294: the chips are tabs at every width. 概要 leads; the mode switch
// only reorders the core chips, and the selected tab is kept across modes.
const sectionDefs = [
{ id: "overview", label: B("概要", "Overview")},
...coreSectionDefs,
...extraSectionDefs,
];
const [activeTab, setActiveTab] = useState<string>("overview");
const sectionKey = sectionDefs.map((x) => x.id).join(",");
const chipListRef = useRef<HTMLUListElement>(null);
// Nothing is hidden on the server or before hydration: every section stays in
// the document for crawlers and no-JS readers, and only once this script has
// run does CSS hide the panels that are not selected.
const tabbed = useSyncExternalStore(() => () => {}, () => true, () => false);
const pageRef = useRef<HTMLDivElement>(null);
const stickyBarRef = useRef<HTMLDivElement>(null);
useEffect(() => {
if (!tabbed) return;
const root = pageRef.current;
if (!root) return;
for (const panel of root.querySelectorAll<HTMLElement>("[data-tab-panel]")) {
panel.hidden = panel.dataset.tabPanel !== activeTab;
}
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
const tabId = panel?.dataset.tabPanel ?? (hash === "report" ? "report" : hash === "detail-top" ? "overview" : undefined);
if (tabId && sectionDefs.some((x) => x.id === tabId)) {
setActiveTab(tabId);
if (target && panel && target !== panel) requestAnimationFrame(() => target.scrollIntoView());
}
};
open();
window.addEventListener("hashchange", open);
return () => window.removeEventListener("hashchange", open);
// sectionDefs is rebuilt each render; its ids are what matters.
// eslint-disable-next-line react-hooks/exhaustive-deps
}, [tabbed, sectionKey]);
const selectTab = (id: string, scrollToBar = false) => {
setActiveTab(id);
window.history.replaceState(null, "", `#${id === "overview" ? "detail-top" : id}`);
if (scrollToBar) stickyBarRef.current?.scrollIntoView();
};
// Bottom tab bar (mock elements, operator approval 2026-12-07): phone-only jump
// nav to the four major divisions. The top sticky bar keeps mode + fine section
// choice; this bar is the coarse division jump, so the two do not duplicate.
const bottomTabs = [
{ id: "overview", label: B("概要", "Overview"), sections: ["overview"]},
data.segments && {
id: "detail-segments",
label: B("事業", "Business"),
sections: ["detail-segments", "business", "value-chain", "official-site"],
},
fin && { id: "detail-financials", label: B("業績", "Results"), sections: ["detail-financials", "detail-peers", "financials"]},
data.network && { id: "detail-network", label: B("ネットワーク", "Network"), sections: ["detail-network", "detail-filings", "connections"]},
].filter((x): x is { id: string; label: ReactElement; sections: string[]} => Boolean(x));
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
B(
`業界中央値（平均年間給与）：${hc.industryName}で平均年間給与を印字する${hc.salaryMedianMembers}社の中央値（各社最新期）。`,
`Industry median (average annual salary): median of the ${hc.salaryMedianMembers} companies in ${hc.industryNameEn} that print an average annual salary (each company's latest period).`,
),
B(
`業界中央値（平均勤続年数）：${hc.industryName}で平均勤続年数を印字する${hc.tenureMedianMembers}社の中央値（各社最新期）。`,
`Industry median (average years of service): median of the ${hc.tenureMedianMembers} companies in ${hc.industryNameEn} that print average years of service (each company's latest period).`,
),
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
`表の単位は億円、▲はマイナス。構成比は計算値です。${data.segments.previousFiscalYear? `前期は同じ有価証券報告書のセグメント注記が併記する${data.segments.previousFiscalYear}の数値です。`: ""}`,
`Table unit: ¥100M; ▲ means negative. Shares are computed values.${data.segments.previousFiscalYear? ` The prior period is ${data.segments.previousFiscalYear}, as presented alongside in the same segment note.` : ""}`,
),
B(
"事業ごとの大きさの図（ツリーマップ）は、面積がセグメント金額に比例します。構成比は計算値（各事業 ÷ 合計）で、面積の大小は事業の良し悪しを示しません。金額が0以下のセグメントは面積を持てないため図には出さず、表にのみ載せています。",
"In the size-by-business chart (treemap), area is proportional to the segment amount. Shares are computed (each segment ÷ total), and area does not show whether a business is good or bad. Segments with a non-positive amount have no area and appear only in the table.",
),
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
`対象期：${fin.rows[0]?.fiscalYear}〜${latestRow?.fiscalYear}（連結）。有価証券報告書「主要な経営指標等の推移」の印字値をそのまま並べています。利益の行は報告書が印字する${fin.profitLabel?? "利益"}で、純利益率は${fin.netIncomeLabel} ÷ ${fin.revenueLabel}の計算値です。`,
`Periods: ${fin.rows[0]?.fiscalYear} to ${latestRow?.fiscalYear} (consolidated). Printed figures from "Key financial indicators" in the annual securities report, shown as printed. The profit line is the ${fin.profitLabelEn?? "profit"} the report prints; net margin is ${fin.netIncomeLabelEn} ÷ ${fin.revenueLabelEn}, computed.`,
),
B(
`グラフの単位は億円。棒は${fin.revenueLabel}（左軸）、折れ線は${fin.profitLabel?? "利益"}（右軸）で、数値は表と連動しています。`,
`Chart unit: ¥100M. Bars are ${fin.revenueLabelEn} (left axis), the line is ${fin.profitLabelEn?? "profit"} (right axis); values match the table.`,
),
B(
"表の単位は億円、▲はマイナス。前期比と純利益率は印字値からの計算値です。",
"Table unit: ¥100M; ▲ means negative. Year-on-year change and net margin are computed from printed figures.",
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
`同じ業界で最新期の売上規模が近い会社を機械的に並べています（当社と、その前後）。単位と計算式をそろえ、各社の対象期を明記しています。優劣の判定ではありません。`,
`Companies in the same industry with similar latest revenue are listed mechanically (this company and its neighbours). Units and formulas are aligned and each company's period is stated. This is not a judgement of superiority.`,
),
B(
"売上高は各社最新期の印字値（単位：億円）。純利益率＝純利益 ÷ 売上高（計算値）。平均年間給与は提出会社の印字値です。",
"Revenue is each company's latest printed figure (unit: ¥100M). Net margin = net income ÷ revenue (computed). Average annual salary is the filing company's printed figure.",
),
B(
`純利益率の分布図は、主たる業界が${data.peers.industryName}で最新期の売上高と純利益を印字する${data.peers.marginPoints.length}社が対象です。純利益率＝純利益 ÷ 売上高（計算値）、各社の最新期。箱は第1〜第3四分位（真ん中半分の会社が入る範囲）、赤線は中央値。軸の外の会社は端の印で示し、件数と最大・最小を図の下に明記しています。分布の中の位置は優劣を示しません。`,
`The net-margin distribution covers the ${data.peers.marginPoints.length} companies whose primary industry is ${data.peers.industryNameEn} and that print both revenue and net income for their latest period. Net margin = net income ÷ revenue (computed), each company's latest period. The box is the first to third quartile (where the middle half of companies sit); the red line is the median. Companies outside the axis are marked at the edge, with counts and extremes stated under the chart. Position in the distribution does not show superiority.`,
),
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
B(
"サムネイル写真は相手の会社の業界のイメージです。その会社の施設・製品ではありません。",
"Thumbnail photographs are images of the other company's industry, not its facilities or products.",
),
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
...(data.filings.disclosures.length > 0
? [B(
`出典：EDINET（金融庁）提出書類一覧（${formatDateJa(data.filings.generatedAt)}取得）。書類名はEDINETの表示のままで、リンク先は原文PDFです。`,
`Source: EDINET (Financial Services Agency) filing list, retrieved ${formatDateJa(data.filings.generatedAt)}. Titles are as shown on EDINET and links open the original PDFs.`,
)]
: []),
B(
"出典：EDINET（金融庁）提出書類一覧および各資料の原文。書類名・数値は提出時の表示のままです。",
"Source: EDINET filing list and the original documents. Titles and figures are as filed.",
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
const visibleAnnotations = !tabbed || activeTab === "sources"
? annotationGroups
: annotationGroups.filter((g) => annotationTab[g.id] === activeTab);

return (
<div className={styles.page} ref={pageRef}>

{/* §2-1 企業基本情報 */}
<header id="detail-top" className={styles.header}>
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
</div>
</div>
<h1 id="company-name" className={styles.companyName}>{data.nameEn? B(data.officialName, data.nameEn): data.officialName}</h1>
{data.shortNameEn && <p className={styles.shortNameEn} aria-hidden>{data.shortNameEn}</p>}
<p className={styles.metaLine}>
<span className={styles.code}>{data.code}</span>
{data.listingsLabel && <><span aria-hidden>/</span>{B(data.listingsLabel, data.listingsLabelEn)}</>}
{data.industryName && <><span aria-hidden>/</span>{B(data.industryName, data.industryNameEn?? data.industryName)}</>}
</p>
{data.figuresOnly && (
<p className={styles.description}>{B("この会社の解説はまだ作成していません。下の財務データは有価証券報告書のXBRLから機械的に取り出し、有報の印字と突き合わせたものです。", "We haven't written a profile for this company yet. The financial data below was extracted mechanically from the XBRL of the annual securities report and checked against the printed report.")}</p>
)}
{/* 事業概要は折りたたみ「事業内容を詳しく見る」の冒頭にあるため、
ヒーローでは省いて圧縮する（2026-12-08指示）。工程・分類が未登録で
その折りたたみ自体が出ない会社だけ、概要が消えないようここに残す。 */}
{data.description && data.images.stages.length === 0 && (
<p className={styles.description}>{data.descriptionEn? B(data.description, data.descriptionEn): data.description}</p>
)}
{data.images.stages.length > 0 && (
<div
className={styles.positionMap}
role="img"
aria-label={`${data.industryName}の工程・分類の中で、当社が置かれた分類は${data.images.stages.filter((st) => st.placed).map((st) => st.label).join("、") || "未登録"}です。`}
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
<div className={styles.stickyBar} data-top-bar ref={stickyBarRef}>
<div className={styles.modeTabs} role="tablist" aria-label="表示モード">
<button type="button" role="tab" aria-selected={mode === "job"} className={styles.modeTab} onClick={() => setMode("job")}>{B("就活生向け", "For job seekers")}</button>
<button type="button" role="tab" aria-selected={mode === "investor"} className={styles.modeTab} onClick={() => setMode("investor")}>{B("投資家向け", "For investors")}</button>
</div>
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
<p className={styles.summarySub}>{hc.consolidatedFiscalYear?? ""}</p>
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
<p className={styles.summaryValue}>{formatYen(latestRow.revenue)}</p>
<p className={styles.summarySub}>{B(`${latestRow.fiscalYear}／前期比 ${signedPercent(latestRow.revenueYoYPercent)}`, `${latestRow.fiscalYear} / YoY ${signedPercent(latestRow.revenueYoYPercent)}`)}</p>
</div>
)}
{latestRow.profit !== null && fin.profitLabel && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B(`${fin.profitLabel}（最新期）`, `${fin.profitLabelEn} (latest)`)}</p>
<p className={styles.summaryValue}>{formatYen(latestRow.profit)}</p>
<p className={styles.summarySub}>{B(`${latestRow.fiscalYear}／前期比 ${signedPercent(latestRow.profitYoYPercent)}`, `${latestRow.fiscalYear} / YoY ${signedPercent(latestRow.profitYoYPercent)}`)}</p>
</div>
)}
{latestRow.netIncome !== null && (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{B(`${fin.netIncomeLabel}（最新期）`, `${fin.netIncomeLabelEn} (latest)`)}</p>
<p className={styles.summaryValue}>{formatYen(latestRow.netIncome)}</p>
<p className={styles.summarySub}>{latestRow.fiscalYear}</p>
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
`事業の内訳を金額で見る場合は、下の「事業内容・収益構造」で${data.segments.fiscalYear}のセグメント別${data.segments.label}と構成比を確認できます。セグメントは会社が有価証券報告書で報告する区分で、業界構造の分類とは別の分け方です。`,
`For the business breakdown in money terms, see "Business and revenue structure" below for ${data.segments.labelEn} by segment and share in ${data.segments.fiscalYear}. Segments are the divisions the company reports in its annual securities report, a different division from the industry structure.`,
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
`平均年間給与・平均勤続年数・従業員数（提出会社）は、${hc.fiscalYear}の有価証券報告書「従業員の状況」に印字された、提出会社単体の数値です。グループ全体（連結）の従業員数とは対象が異なるため、連結の数値がある会社では分けて表示しています。`,
`Average annual salary, average years of service and employees (filing company) are the filing company's own figures printed in "Employees" in the ${hc.fiscalYear} annual securities report. They cover a different scope from consolidated employees, so the two are shown separately where both exist.`,
)}</p>
<p>{B(
"平均年間給与は、報告書の記載方法として基準外賃金（残業代など）や賞与を含めた年間の平均です。基本給だけの金額ではないため、初任給や月給と直接比べることはできません。平均勤続年数は、提出会社の従業員がその会社に勤めている年数の平均です。",
"Average annual salary, as the report defines it, includes non-scheduled wages (such as overtime) and bonuses. It is not base pay alone, so it cannot be compared directly with a starting or monthly salary. Average years of service is how long the filing company's employees have worked there on average.",
)}</p>
<p>{B(
`業界中央値は、${hc.industryName}の掲載企業${hc.industryMembers}社のうち、同じ項目を印字する会社（給与${hc.salaryMedianMembers}社・勤続${hc.tenureMedianMembers}社）の中央値です。各社の最新期を使うため、会社によって対象期がずれる場合があります。バーは当社と中央値の大きさを並べたもので、順位や優劣の判定ではありません。`,
`The industry median is taken over the companies among the ${hc.industryMembers} listed in ${hc.industryNameEn} that print the same item (salary ${hc.salaryMedianMembers}, years of service ${hc.tenureMedianMembers}). Each company's latest period is used, so periods may differ between companies. The bars place this company beside the median; they are not a ranking or a judgement.`,
)}</p>
<p>{B(
"平均年齢と人的資本開示の各比率（管理職に占める女性労働者の割合・男性労働者の育児休業取得率・労働者の男女の賃金の差異）も、同じ「従業員の状況」に印字された提出会社の値です。男女の賃金の差異は、男性労働者の平均賃金を100とした女性労働者の平均賃金の割合（全労働者）です。男性育児休業取得率の算出方法は会社により異なります。有価証券報告書に印字されていない項目（残業時間、初任給、有給休暇取得率など）は、このページでは表示しません。数値がない会社・項目は、推測で補わずに表示しません。",
"Average age and the human-capital ratios (women in managerial positions, male employees taking childcare leave, and the gender wage gap) are likewise the filing company's figures printed in the same \"Employees\" section. The gender wage gap is women's average wage as a percentage of men's (all employees). The basis for the male childcare-leave rate differs by company. Items not printed in the annual securities report (overtime hours, starting salary, paid-leave uptake and the like) are not shown on this page. Where a company or item has no figure, nothing is shown rather than estimated.",
)}</p>
</DetailDisclosure>
</section>
)}

{/* §2-4 事業内容・収益構造 */}
{data.segments && (
<section id="detail-segments" data-tab-panel="detail-segments" className={`${styles.section} ${styles.orderSegments}`} aria-label="事業内容・収益構造">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("事業内容・収益構造", "Business and revenue structure")}</h2>
<span className={styles.sectionPeriod}>{B(`対象期：${data.segments.fiscalYear}`, `Period: ${data.segments.fiscalYear}`)}</span>
</div>
<div className={styles.card}>
{data.segments.items.filter((item) => item.amount > 0).length >= 2 && (
<div className="mb-6">
<h3 className="mb-1 font-serif text-lg font-semibold">{B(`事業ごとの${data.segments.label}の大きさ`, `Size of each business by ${data.segments.labelEn}`)}</h3>
<p className="mb-3 text-sm text-muted-foreground">{B("面積が金額に比例します。どの事業が会社の売上の中心か、構成比の表より先に目で分かります。", "Area is proportional to the amount, so which business is at the centre of revenue is visible before the share table.")}</p>
<SegmentTreemap items={data.segments.items} label={data.segments.label} />
</div>
)}
<div className={styles.segmentRows}>
{data.segments.items.map((item) => (
<div key={item.name}>
<div className={styles.segmentHead}>
<span className={styles.segmentName}>{item.name}</span>
<span className={styles.segmentFigures}>
{B(`${oku(item.amount)}億円（${percent(item.sharePercent)}）`, `¥${oku(item.amount)}00M (${percent(item.sharePercent)})`)}
{item.profit!== null &&
B(`／${data.segments!.profitLabel} ${oku(item.profit)}億円（利益率 ${percent(item.profitMarginPercent)}）`, ` / ${data.segments!.profitLabelEn} ¥${oku(item.profit)}00M (margin ${percent(item.profitMarginPercent)})`)}
</span>
</div>
<div className={styles.segmentTrack}>
<div className={styles.segmentFill} style={{ width: `${item.sharePercent}%`}} />
</div>
</div>
))}
</div>
</div>
<StackedRows
className="mt-4"
rows={[
...data.segments.items.map((item) => ({
key: item.name,
title: item.name,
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
</tr>
</thead>
<tbody>
{data.segments.items.map((item) => (
<tr key={item.name}>
<td>{item.name}</td>
<td>{oku(item.amount)}</td>
<td>{percent(item.sharePercent)}</td>
{data.segments!.previousFiscalYear && <td>{oku(item.previousAmount)}</td>}
{data.segments!.profitLabel && <td>{oku(item.profit)}</td>}
{data.segments!.profitLabel && <td>{percent(item.profitMarginPercent)}</td>}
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
</tr>
</tbody>
</table>
</div>
<DetailDisclosure id="detail-segments-detail" label={B("セグメントの見方を詳しく見る", "How to read the segments")} labelText="セグメントの見方を詳しく見る">
<p>{B(
`セグメントは、会社が有価証券報告書のセグメント注記で報告する事業の区分です。区分の切り方は会社ごとに決められているため、他社のセグメントとそのまま比べることはできません。対象期は${data.segments.fiscalYear}で、金額は注記に印字された${data.segments.label}です。`,
`Segments are the business divisions the company reports in the segment note of its annual securities report. Each company decides its own divisions, so they cannot be compared directly with another company's segments. The period is ${data.segments.fiscalYear} and the amounts are the ${data.segments.labelEn} printed in the note.`,
)}</p>
<p>{B(
"構成比は計算値で、各セグメントの金額を合計で割った割合です。バーはこの構成比の大きさを示しています。セグメントの金額には、同じグループ内の会社同士の取引（内部取引）が含まれる場合があり、合計が連結の売上高と一致しないことがあります。",
"Share is a computed value: each segment's amount divided by the total. The bars show that share. Segment amounts may include transactions within the group (intersegment), so the total may not match consolidated revenue.",
)}</p>
{data.segments.profitLabel && (
<p>{B(
`${data.segments.profitLabel}は、セグメント注記が報告する利益です。全社共通の費用などの調整が入る前の区分ごとの利益のため、合計は連結の営業利益などと一致しない場合があります。利益率は${data.segments.profitLabel}をセグメントの売上高（内部取引含む）で割った計算値です。`,
`${data.segments.profitLabelEn} is the profit reported in the segment note. It is profit by division before adjustments such as company-wide costs, so the total may not match consolidated operating income. Margin is ${data.segments.profitLabelEn} divided by segment revenue (including intersegment), computed.`,
)}</p>
)}
{data.segments.previousFiscalYear && (
<p>{B(
`表の${data.segments.previousFiscalYear}の列は、同じ有価証券報告書のセグメント注記が前期分として併記する数値です。区分が変わった会社では、前期の数値も新しい区分に組み替えて併記されることがあります。`,
`The ${data.segments.previousFiscalYear} column is the prior period presented alongside in the same segment note. Where divisions changed, prior figures may be restated into the new divisions.`,
)}</p>
)}
</DetailDisclosure>
</section>
)}

{/* §2-5 財務推移 */}
{fin && (
<section id="detail-financials" data-tab-panel="detail-financials" className={`${styles.section} ${styles.orderFinancials}`} aria-label="財務推移">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("財務推移", "Financial trend")}</h2>
<span className={styles.sectionPeriod}>{B(`対象期：${fin.rows[0]?.fiscalYear}〜${latestRow?.fiscalYear}（連結）`, `Periods: ${fin.rows[0]?.fiscalYear}–${latestRow?.fiscalYear} (consolidated)`)}</span>
</div>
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
"金額は印字値を億円に丸めた表示で、売上・利益の下は前期比（計算値）です。正式な印字値と出典は最下部「注釈・出典」にあります。",
"Amounts are printed values rounded to ¥100M; below revenue and profit is the year-on-year change (computed). Exact printed values and sources are in the annotations at the bottom.",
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
`数値は有価証券報告書「主要な経営指標等の推移」に印字された連結の数値を、そのまま並べたものです。対象は${fin.rows[0]?.fiscalYear}から${latestRow?.fiscalYear}までの${fin.rows.length}期です。グラフの棒は${fin.revenueLabel}（左軸）、折れ線は${fin.profitLabel?? "利益"}（右軸）で、軸の目盛りが左右で異なるため、棒と線の高さ同士は比べられません。正確な金額は直下の表にあります。`,
`The figures are the consolidated values printed in "Key financial indicators" in the annual securities report, shown as printed, for the ${fin.rows.length} periods from ${fin.rows[0]?.fiscalYear} to ${latestRow?.fiscalYear}. Bars are ${fin.revenueLabelEn} (left axis) and the line is ${fin.profitLabelEn?? "profit"} (right axis); the scales differ, so bar and line heights cannot be compared with each other. Exact amounts are in the table below.`,
)}</p>
<p>{B(
`利益の行は、報告書が印字する${fin.profitLabel?? "利益"}の表示のままです。会計基準や業種によって印字される利益の名前が異なるため、会社ごとに表示が変わります。${fin.netIncomeLabel}も報告書の表示のままです。`,
`The profit line keeps the name the report prints (${fin.profitLabelEn?? "profit"}). Accounting standards and industries print different profit names, so the label varies by company. ${fin.netIncomeLabelEn} is also as printed.`,
)}</p>
<p>{B(
`前期比は当期の印字値を前期の印字値と比べた計算値、純利益率は${fin.netIncomeLabel}を${fin.revenueLabel}で割った計算値です。金額は億円単位に丸めて表示し、マイナスは日本の開示の慣行に合わせて▲で示しています。丸めのため、表の数値から計算し直すと前期比や利益率がわずかにずれる場合があります。`,
`Year-on-year change compares this period's printed figure with the prior period's, computed; net margin is ${fin.netIncomeLabelEn} divided by ${fin.revenueLabelEn}, computed. Amounts are rounded to ¥100M and negatives use ▲, following Japanese disclosure convention. Because of rounding, recomputing from the table may differ slightly.`,
)}</p>
<p>{B(
"過去の期の数値は、その期の報告書の印字値です。あとから修正報告書が出た場合の扱いは下の「有価証券報告書・一次資料」で原文を確認できます。",
"Figures for past periods are as printed in that period's report. If a correction report was filed later, the original can be checked under \"Annual securities report and primary sources\" below.",
)}</p>
</DetailDisclosure>
</section>
)}

{/* §2-6 業界・競合比較 */}
{data.peers && (
<section id="detail-peers" data-tab-panel="detail-peers" className={`${styles.section} ${styles.orderPeers}`} aria-label="業界・競合比較">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("業界・競合比較", "Industry and peer comparison")}</h2>
<span className={styles.sectionPeriod}>{B(`${data.peers.industryName}・掲載${data.peers.industryMembers}社`, `${data.peers.industryNameEn}, ${data.peers.industryMembers} listed companies`)}</span>
</div>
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
<p className="mb-3 text-sm text-muted-foreground">{B("業界の中でどれくらい散らばっているかを示します。当社の点だけ色を変えています。", "How widely margins are spread across the industry. Only this company's dot is coloured differently.")}</p>
<MarginDistribution points={data.peers.marginPoints} industryName={data.peers.industryName} />
</div>
)}
<DetailDisclosure id="detail-peers-detail" label={B("比較の前提を詳しく見る", "Basis of this comparison")} labelText="比較の前提を詳しく見る">
<p>{B(
`並べている会社は、${data.peers.industryName}の掲載企業${data.peers.industryMembers}社の中から、最新期の売上高が当社に近い会社を機械的に選んだものです。当社が競合として挙げた会社や、事業内容が似ている会社を選んだものではありません。`,
`The companies listed are chosen mechanically from the ${data.peers.industryMembers} listed companies in ${data.peers.industryNameEn} by closeness of latest revenue to this company. They are not companies this company names as competitors, nor chosen for similar business.`,
)}</p>
<p>{B(
"売上高は各社の最新期の印字値で、会社によって対象期（決算の時期）が異なります。表の「対象期」の列で、各社の数値がどの期のものかを確認できます。純利益率は純利益÷売上高の計算値で、計算式は全社でそろえています。平均年間給与は各社の提出会社単体の印字値です。",
"Revenue is each company's latest printed figure, and periods (fiscal year ends) differ between companies; the Period column shows which period each figure belongs to. Net margin is net income ÷ revenue, computed with the same formula for all. Average annual salary is each filing company's printed figure.",
)}</p>
<p>{B(
"この表は、単位と計算式をそろえて数値を並べたもので、会社の優劣や将来の見通しを示すものではありません。事業の内訳が異なる会社同士では、同じ指標でも意味合いが変わる場合があります。各社の詳しい数値は、会社名からその会社のページで確認できます。",
"This table aligns units and formulas and places figures side by side; it does not show superiority or future outlook. Between companies with different business mixes, the same indicator can mean different things. Each company's figures in detail are on its own page, via its name.",
)}</p>
</DetailDisclosure>
</section>
)}

{/* §2-7 企業間ネットワーク */}
{data.network && (
<section id="detail-network" data-tab-panel="detail-network" className={`${styles.section} ${styles.orderNetwork}`} aria-label="企業間ネットワーク">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>{B("企業間ネットワーク", "Company network")}</h2>
<span className={styles.sectionPeriod}>{B(`関係${data.network.items.length}件`, `${data.network.items.length} relationships`)}</span>
</div>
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
"ここに並ぶのは、有価証券報告書に書かれた関係だけです。取引の金額や割合は報告書に書かれていないため、関係の大きさや重要さは示していません。一覧の並び順も、関係の強さの順ではありません。",
"Only relationships stated in annual securities reports are listed. Transaction amounts and shares are not in the reports, so the size or importance of a relationship is not shown. The order of the list is not an order of strength either.",
)}</p>
<p>{B(
"図の区分は、登録された関係の種類からの機械的な振り分けです。「取引先」は仕入先・顧客・取引関係、「関連企業」は親会社・子会社・関連会社・その他の関係会社・大株主、「同業他社」は同じ業界・競合に当たる関係です。技術のつながりや似たビジネスモデルのようにこの3区分に当てはまらない関係は、無理に振り分けず「その他のつながり」としています。",
"Diagram groups are a mechanical mapping from the registered relationship kinds: \"Trading partners\" are suppliers, customers and business partners; \"Related companies\" are parents, subsidiaries, affiliates, other affiliated companies and major shareholders; \"Same industry\" are same-industry and competitor relationships. Kinds that fit none of the three, such as technology links or similar business models, stay \"Other connections\" rather than being forced in.",
)}</p>
<p>{B(
"「ほかの会社の項目に記載」と付いた関係は、当社の報告書ではなく、相手の会社の有価証券報告書に書かれた関係です。各項目の説明文は、報告書の記載をもとにした概要です。サムネイル写真は相手の会社の業界のイメージで、その会社の施設・製品ではありません。",
"Relationships marked \"Listed in another company's entry\" come from the other company's annual securities report, not this company's. Each description summarises what the report states. Thumbnail photographs are images of the other company's industry, not its facilities or products.",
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
<DetailDisclosure id="detail-filings-detail" label={B("出典・対象期の詳細を見る", "Sources and periods in detail")} labelText="出典・対象期の詳細を見る">
<p>{B(
"このページの数値は、すべて有価証券報告書などの一次資料に印字された値か、印字値同士の計算値（構成比・前期比・利益率など、式を併記したもの）です。出典資料名はページ最下部の「注釈・出典」にまとめて、対象期は各セクション見出しの右に表示しています。",
"Every figure on this page is either printed in a primary source such as the annual securities report, or computed from printed figures (share, year-on-year change, margins, with formulas stated). Source document names are collected in \"Notes and sources\" at the very bottom, and periods are shown at the right of each section heading.",
)}</p>
<p>{B(
"「直近の開示」は、EDINET（金融庁の開示システム）に提出された書類を、提出日と書類名（提出時の表示のまま）で並べたものです。書類名を選ぶとEDINETの原文PDFが開きます。訂正報告書が出ている場合は、訂正の書類も同じ一覧に並びます。",
"\"Recent filings\" lists documents filed on EDINET (the Financial Services Agency disclosure system) by filing date and title as filed. Selecting a title opens the original PDF on EDINET. Correction reports, where filed, appear in the same list.",
)}</p>
{data.filings.sources.length > 0 && (
<p>{B(
"下に並ぶ資料の一覧は、このページの数値のもとになった出典資料です。数値の根拠を確かめる場合は、対象期の合う資料の原文で、該当する項目（「従業員の状況」「主要な経営指標等の推移」セグメント注記など）を確認できます。",
"The documents listed below are the sources behind this page's figures. To check a figure, look at the relevant item (\"Employees\", \"Key financial indicators\", the segment note and so on) in the original document for the matching period.",
)}</p>
)}
<p>{B(
"資料に印字されていない数値は、推測や外部の推計で補わず、このページには表示しません。写真は業界のイメージ写真で、その旨はページ最下部の「注釈・出典」にまとめています。",
"Figures not printed in the sources are not estimated or filled in from outside; they are not shown. Photographs are industry images, noted in \"Notes and sources\" at the very bottom.",
)}</p>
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

{bottomTabs.length >= 2 && (
<nav className={styles.bottomTabs} aria-label="主要区分">
{bottomTabs.map((tab) => {
const active = tab.sections.includes(activeTab);
return (
<button
type="button"
key={tab.id}
aria-current={active? "true": undefined}
onClick={() => selectTab(tab.id, true)}
className={active? `${styles.bottomTab} ${styles.bottomTabActive}`: styles.bottomTab}
>
{tab.label}
</button>
);
})}
</nav>
)}
</div>
);
}
