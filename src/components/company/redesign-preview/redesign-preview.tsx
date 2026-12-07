"use client";

import Image from "next/image";
import Link from "next/link";
import { INDUSTRY_IMAGES} from "@/assets/industries";
import { pickIndustryImage} from "@/assets/industries/variants";
import { useEffect, useRef, useState, type ReactNode} from "react";
import { currentSectionIndex} from "@/lib/scrollspy";
import { FavoriteButton} from "@/components/company/favorite-button";
import { PageAnnotations, type AnnotationGroup} from "@/components/annotations/page-annotations";
import { DisclosureTimeline} from "@/components/company/disclosure-timeline";
import { formatDateJa, formatYen} from "@/lib/utils/format";
import type { PreviewData} from "./preview-data";
import styles from "./redesign-preview.module.css";

/**
* Company-detail redesign preview (operator spec 2026-12-07). Eight sections,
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

function manYen(value: number | null): string {
if (value === null) return "—";
return `${value.toLocaleString("ja-JP", { maximumFractionDigits: 1})}万円`;
}

function CompareBars({
companyLabel,
companyValue,
companyText,
medianLabel,
medianValue,
medianText,
}: {
companyLabel: string;
companyValue: number;
companyText: string;
medianLabel: string;
medianValue: number;
medianText: string;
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

function FinancialChart({ data}: { data: NonNullable<PreviewData["financials"]>}) {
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
{data.revenueLabel}と{data.profitLabel?? "利益"}の推移（直近{rows.length}期）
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
{data.revenueLabel}（左軸）
</span>
{data.profitLabel && (
<span className={styles.legendItem}>
<span className={styles.swatchProfit} />
{data.profitLabel}（右軸）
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
items: NonNullable<PreviewData["network"]>["items"];
}) {
const order = ["取引先", "関連企業", "同業他社", "その他のつながり"] as const;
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
{g.group}
</text>
</g>
))}
</svg>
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
children,
}: {
id: string;
label: string;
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
<div id={panelId} role="region" aria-label={label} hidden={!open} className={styles.detailPanel}>
{children}
</div>
</div>
);
}

export function RedesignPreview({ data}: { data: PreviewData}) {
const [mode, setMode] = useState<Mode>("job");
const hc = data.humanCapital;
const fin = data.financials;
const latestRow = fin?.rows[fin.rows.length - 1];

// §2-2 + section jump nav, pinned under the site header (operator request
// 2026-12-07: 選択肢は上の方で). Only sections that render get a chip.
const sectionDefs = [
hc && { id: "preview-human", label: "給与・人的資本", lead: mode === "job"? 1: 3},
data.segments && { id: "preview-segments", label: "事業・収益構造", lead: 2},
fin && { id: "preview-financials", label: "財務推移", lead: mode === "job"? 3: 1},
data.peers && { id: "preview-peers", label: "競合比較", lead: 4},
data.network && { id: "preview-network", label: "つながり", lead: 5},
data.filings && { id: "preview-filings", label: "一次資料", lead: 6},
].filter((x): x is { id: string; label: string; lead: number} => Boolean(x))
.sort((a, b) => a.lead - b.lead);
const [activeSection, setActiveSection] = useState<string | undefined>(undefined);
// Bottom tab bar (mock elements, operator approval 2026-12-07): phone-only jump
// nav to the four major divisions. The top sticky bar keeps mode + fine section
// choice; this bar is the coarse division jump, so the two do not duplicate.
const bottomTabs = [
{ id: "preview-top", label: "概要", sections: ["preview-human"]},
(data.segments || data.images.stages.length > 0) && {
id: data.segments? "preview-segments": "preview-work",
label: "事業",
sections: ["preview-segments"],
},
fin && { id: "preview-financials", label: "業績", sections: ["preview-financials", "preview-peers"]},
data.network && { id: "preview-network", label: "ネットワーク", sections: ["preview-network", "preview-filings"]},
].filter((x): x is { id: string; label: string; sections: string[]} => Boolean(x));
const chipListRef = useRef<HTMLUListElement>(null);
const sectionKey = sectionDefs.map((x) => x.id).join(",");
useEffect(() => {
const elements = sectionKey.split(",").filter(Boolean)
.map((id) => document.getElementById(id))
.filter((el): el is HTMLElement => el !== null);
if (elements.length === 0) return;
// Same rule as SectionTabs: recompute from every section's position, never
// from the observer's changed entries alone, so landing by chip cannot leave
// the highlight on the previous section (JCE-225 follow-up).
const update = () => {
const tops = elements.map((el) => el.getBoundingClientRect().top);
setActiveSection(elements[currentSectionIndex(tops, window.innerHeight * 0.35)].id);
};
const observer = new IntersectionObserver(update, { rootMargin: "-20% 0px -65% 0px"});
elements.forEach((el) => observer.observe(el));
update();
return () => observer.disconnect();
}, [sectionKey]);
useEffect(() => {
const list = chipListRef.current;
const chip = list?.querySelector<HTMLElement>(`[data-section="${activeSection}"]`);
if (!list || !chip) return;
const chipBox = chip.getBoundingClientRect();
const listBox = list.getBoundingClientRect();
if (chipBox.left < listBox.left) list.scrollBy({ left: chipBox.left - listBox.left - 12});
else if (chipBox.right > listBox.right) list.scrollBy({ left: chipBox.right - listBox.right + 12});
}, [activeSection]);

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
title: "概要",
notes: [
...(data.images.industries.length > 0
? [`背景画像は${data.images.industries.map((i) => i.name).join("・")}業界のイメージです。同社の設備ではありません。`]
: []),
...(data.profileSourceNote? [data.profileSourceNote]: []),
],
},
...(data.images.stages.length > 0
? [{
id: "annotations-work",
title: "事業領域",
notes: [`「当社の分類」は、${data.industryName}の構造の中で当社が置かれた分類です。`],
}]
: []),
...(hc
? [{
id: "annotations-human",
title: "給与・待遇・人的資本",
notes: [
`対象期：${hc.fiscalYear}（提出会社）。有価証券報告書に印字された数値だけを載せています。業界との比較は順位ではなく、${hc.industryName}の掲載企業${hc.industryMembers}社の中央値との並置です。`,
`業界中央値（平均年間給与）：${hc.industryName}で平均年間給与を印字する${hc.salaryMedianMembers}社の中央値（各社最新期）。`,
`業界中央値（平均勤続年数）：${hc.industryName}で平均勤続年数を印字する${hc.tenureMedianMembers}社の中央値（各社最新期）。`,
hc.sourceNote,
],
}]
: []),
...(data.segments
? [{
id: "annotations-segments",
title: "事業内容・収益構造",
notes: [
`対象期：${data.segments.fiscalYear}。セグメント別の${data.segments.label}と構成比（計算値：各セグメント ÷ 合計）です。${data.segments.profitLabel? `セグメント利益は同注記が報告する${data.segments.profitLabel}で、利益率はセグメント利益 ÷ セグメント売上高（内部取引含む）の計算値です。`: ""}`,
`表の単位は億円、▲はマイナス。構成比は計算値です。${data.segments.previousFiscalYear? `前期は同じ有価証券報告書のセグメント注記が併記する${data.segments.previousFiscalYear}の数値です。`: ""}`,
data.segments.sourceNote,
],
}]
: []),
...(fin
? [{
id: "annotations-financials",
title: "財務推移",
notes: [
`対象期：${fin.rows[0]?.fiscalYear}〜${latestRow?.fiscalYear}（連結）。有価証券報告書「主要な経営指標等の推移」の印字値をそのまま並べています。利益の行は報告書が印字する${fin.profitLabel?? "利益"}で、純利益率は${fin.netIncomeLabel} ÷ ${fin.revenueLabel}の計算値です。`,
`グラフの単位は億円。棒は${fin.revenueLabel}（左軸）、折れ線は${fin.profitLabel?? "利益"}（右軸）で、数値は表と連動しています。`,
"表の単位は億円、▲はマイナス。前期比と純利益率は印字値からの計算値です。",
fin.sourceNote,
],
}]
: []),
...(data.peers
? [{
id: "annotations-peers",
title: "業界・競合比較",
notes: [
`同じ業界で最新期の売上規模が近い会社を機械的に並べています（当社と、その前後）。単位と計算式をそろえ、各社の対象期を明記しています。優劣の判定ではありません。`,
"売上高は各社最新期の印字値（単位：億円）。純利益率＝純利益 ÷ 売上高、自己資本比率＝純資産 ÷ 総資産（いずれも計算値）。平均年間給与は提出会社の印字値です。",
data.peers.sourceNote,
],
}]
: []),
...(data.network
? [{
id: "annotations-network",
title: "企業間ネットワーク",
notes: [
"有価証券報告書に書かれた関係だけを並べています。取引の金額は報告書にないため、関係の大きさは示しません。図の区分は登録された関係の種類からの機械的な振り分けで、件数は一覧と一致します。",
"サムネイル写真は相手の会社の業界のイメージです。その会社の施設・製品ではありません。",
data.network.sourceNote,
],
}]
: []),
...(data.filings
? [{
id: "annotations-filings",
title: "有価証券報告書・一次資料",
notes: [
"直近の開示は提出日と書類名（提出時の表示のまま）で、選ぶとEDINETの原文PDFが開きます。このページの数値の出典資料も並べています。",
...(data.filings.disclosures.length > 0
? [`出典：EDINET（金融庁）提出書類一覧（${formatDateJa(data.filings.generatedAt)}取得）。書類名はEDINETの表示のままで、リンク先は原文PDFです。`]
: []),
"出典：EDINET（金融庁）提出書類一覧および各資料の原文。書類名・数値は提出時の表示のままです。",
],
}]
: []),
];

return (
<div className={styles.page}>
<div className={styles.previewBand}>
<strong>プレビュー</strong>
<span>企業詳細ページ再設計（2026-12-07仕様）— 本番ページとは別の確認用ページです</span>
<span>
実データ：{data.name}（{data.code}）／最終更新 {formatDateJa(data.updatedAt)}
</span>
</div>

{/* §2-1 企業基本情報 */}
<header id="preview-top" className={styles.header}>
<nav className={styles.breadcrumb} aria-label="パンくずリスト">
<Link href="/">ホーム</Link>
<span aria-hidden>›</span>
<Link href="/companies">企業一覧</Link>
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
{data.industryName && <p className={styles.industryLabel}>{data.industryName}</p>}
<div className={styles.headerAction}>
<FavoriteButton companyId={data.id} companyName={data.name} appearance="editorial" />
</div>
</div>
<h1 className={styles.companyName}>{data.officialName}</h1>
<p className={styles.metaLine}>
<span className={styles.code}>{data.code}</span>
{data.listingsLabel && <><span aria-hidden>/</span>{data.listingsLabel}</>}
{data.industryName && <><span aria-hidden>/</span>{data.industryName}</>}
</p>
{/* 事業概要は折りたたみ「事業内容を詳しく見る」の冒頭にあるため、
ヒーローでは省いて圧縮する（2026-12-08指示）。工程・分類が未登録で
その折りたたみ自体が出ない会社だけ、概要が消えないようここに残す。 */}
{data.description && data.images.stages.length === 0 && (
<p className={styles.description}>{data.description}</p>
)}
{data.images.stages.length > 0 && (
<div
className={styles.positionMap}
role="img"
aria-label={`${data.industryName}の工程・分類の中で、当社が置かれた分類は${data.images.stages.filter((st) => st.placed).map((st) => st.label).join("、") || "未登録"}です。`}
>
<p className={styles.positionMapLabel}>
{data.industryName}の工程・分類の中で当社の位置
</p>
<ul className={styles.positionChips}>
{data.images.stages.map((stage) => (
<li
key={stage.key}
className={stage.placed? `${styles.positionChip} ${styles.positionChipPlaced}`: styles.positionChip}
>
{stage.label}
{stage.placed && <span className={styles.positionHere}>当社</span>}
</li>
))}
</ul>
</div>
)}
</div>
</div>
{data.profile.length > 0 && (
<>
<div className={styles.profileStrip}>
{data.profile.map((cell) => (
<div key={cell.label} className={styles.profileCell}>
<p className={styles.profileLabel}>{cell.label}</p>
<p className={styles.profileValue}>{cell.value}</p>
{cell.sub && <p className={styles.profileSub}>{cell.sub}</p>}
</div>
))}
</div>
</>
)}
</header>


{/* §2-2 モード切替＋セクション選択（上部固定） */}
<div className={styles.stickyBar}>
<div className={styles.modeTabs} role="tablist" aria-label="表示モード">
<button type="button" role="tab" aria-selected={mode === "job"} className={styles.modeTab} onClick={() => setMode("job")}>就活生向け</button>
<button type="button" role="tab" aria-selected={mode === "investor"} className={styles.modeTab} onClick={() => setMode("investor")}>投資家向け</button>
</div>
<nav aria-label="このページの項目" className={styles.chipNav}>
<ul ref={chipListRef} className={styles.chipList}>
{sectionDefs.map((section) => (
<li key={section.id} className={styles.chipItem}>
<a href={`#${section.id}`} data-section={section.id}
aria-current={activeSection === section.id? "true": undefined}
className={activeSection === section.id? `${styles.chip} ${styles.chipActive}`: styles.chip}>
{section.label}
</a>
</li>
))}
</ul>
</nav>
</div>

{/* 着目指標サマリー（モードで切替） */}
<div className={styles.summaryStrip} aria-label="主要指標">
{mode === "job"? (
<>
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>平均年間給与（提出会社）</p>
<p className={styles.summaryValue}>{hc? manYen(hc.salaryManYen): "—"}</p>
<p className={styles.summarySub}>{hc? `${hc.fiscalYear} 有価証券報告書`: "未収録"}</p>
</div>
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>平均勤続年数（提出会社）</p>
<p className={styles.summaryValue}>{hc?.tenureLabel?? "—"}</p>
<p className={styles.summarySub}>{hc? `${hc.fiscalYear} 有価証券報告書`: "未収録"}</p>
</div>
{hc?.employeesConsolidated != null ? (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>従業員数（連結）</p>
<p className={styles.summaryValue}>{grouped.format(hc.employeesConsolidated)}人</p>
<p className={styles.summarySub}>{hc.consolidatedFiscalYear ?? ""}</p>
</div>
) : (
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>業界中央値・平均年間給与</p>
<p className={styles.summaryValue}>{hc ? manYen(hc.salaryMedianManYen) : "—"}</p>
<p className={styles.summarySub}>{hc ? `${hc.industryName} ${hc.salaryMedianMembers}社（各社最新期）` : ""}</p>
</div>
)}
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>従業員数（提出会社）</p>
<p className={styles.summaryValue}>
{hc?.employeesFilingCompany!= null? `${grouped.format(hc.employeesFilingCompany)}人`: "—"}
</p>
<p className={styles.summarySub}>{hc? `${hc.fiscalYear} 有価証券報告書`: "未収録"}</p>
</div>
</>
): (
<>
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{fin?.revenueLabel?? "売上高"}（最新期）</p>
<p className={styles.summaryValue}>{latestRow? formatYen(latestRow.revenue?? 0): "—"}</p>
<p className={styles.summarySub}>
{latestRow? `${latestRow.fiscalYear}／前期比 ${signedPercent(latestRow.revenueYoYPercent)}`: ""}
</p>
</div>
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{fin?.profitLabel?? "利益"}（最新期）</p>
<p className={styles.summaryValue}>{latestRow?.profit!= null? formatYen(latestRow.profit): "—"}</p>
<p className={styles.summarySub}>
{latestRow? `${latestRow.fiscalYear}／前期比 ${signedPercent(latestRow.profitYoYPercent)}`: ""}
</p>
</div>
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>{fin?.netIncomeLabel?? "純利益"}（最新期）</p>
<p className={styles.summaryValue}>
{latestRow?.netIncome!= null? formatYen(latestRow.netIncome): "—"}
</p>
<p className={styles.summarySub}>{latestRow?.fiscalYear?? ""}</p>
</div>
<div className={styles.summaryCell}>
<p className={styles.summaryLabel}>純利益率（計算値）</p>
<p className={styles.summaryValue}>{percent(latestRow?.netMarginPercent?? null)}</p>
<p className={styles.summarySub}>
{fin? `${fin.netIncomeLabel} ÷ ${fin.revenueLabel}（${latestRow?.fiscalYear}）`: ""}
</p>
</div>
</>
)}
</div>

{/* 事業領域（モック取込 2026-12-07）: 業界構造の工程・分類を、モック通り
文字カードで並べ、当社が置かれた分類を青枠＋ピルタグで強調する。 */}
{data.images.stages.length > 0 && (
<section id="preview-work" className={styles.workBand} aria-label="事業領域">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>事業領域</h2>
<span className={styles.sectionPeriod}>{data.industryName}の工程・分類</span>
</div>
<div className={styles.workGrid}>
{data.images.stages.map((stage) => (
<article key={stage.key} className={stage.placed? `${styles.workCard} ${styles.workCardPlaced}`: styles.workCard}>
{stage.placed && <span className={styles.placedTag}>当社の分類</span>}
<div className={styles.workBody}>
<p className={styles.workTitle}>{stage.label}</p>
<p className={styles.workDesc}>{stage.description}</p>
</div>
</article>
))}
</div>
<DetailDisclosure id="preview-work-detail" label="事業内容を詳しく見る">
{data.description && <p>{data.description}</p>}
<p>
上のカードは、{data.industryName}を工程・分類に分けた業界構造です。
{data.images.stages.filter((st) => st.placed).length > 0
? `当社が置かれた分類は「${data.images.stages.filter((st) => st.placed).map((st) => st.label).join("」「")}」で、青い枠と「当社の分類」のタグで示しています。`
: "当社の分類はまだ登録されていないため、どのカードにも印は付いていません。"}
分類は業界全体の分け方であり、会社の事業の大きさや順位を示すものではありません。
</p>
{data.images.stages.filter((st) => st.placed).map((stage) => (
<p key={stage.key}>
「{stage.label}」：{stage.description}
</p>
))}
{data.segments && (
<p>
事業の内訳を金額で見る場合は、下の「事業内容・収益構造」で{data.segments.fiscalYear}の
セグメント別{data.segments.label}と構成比を確認できます。セグメントは会社が有価証券報告書で
報告する区分で、上の業界構造の分類とは別の分け方です。
</p>
)}
<p>
ヘッダーの背景写真は{data.industryName}の仕事の種類を示すイメージ写真で、当社の施設・製品ではありません。
</p>
</DetailDisclosure>
</section>
)}

<div className={styles.sections} data-mode={mode}>
{/* §2-3 人的資本・処遇ファクト */}
{hc && (
<section id="preview-human" className={`${styles.section} ${styles.orderHuman}`} aria-label="給与・待遇・人的資本">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>給与・待遇・人的資本</h2>
<span className={styles.sectionPeriod}>対象期：{hc.fiscalYear}（提出会社）</span>
</div>
<div className={styles.cardGrid}>
<div className={styles.card}>
<p className={styles.cardTitle}>平均年間給与</p>
<p className={styles.bigFigure}>
{hc.salaryManYen!== null? hc.salaryManYen.toLocaleString("ja-JP", { maximumFractionDigits: 1}): "—"}
<span className={styles.unit}>万円</span>
</p>
{hc.salaryManYen!== null && hc.salaryMedianManYen!== null && (
<CompareBars
companyLabel="当社"
companyValue={hc.salaryManYen}
companyText={manYen(hc.salaryManYen)}
medianLabel="業界中央値"
medianValue={hc.salaryMedianManYen}
medianText={manYen(hc.salaryMedianManYen)}
/>
)}
</div>
<div className={styles.card}>
<p className={styles.cardTitle}>平均勤続年数・従業員数</p>
<p className={styles.bigFigure}>
{hc.tenureLabel?? "—"}
<span className={styles.unit}>平均勤続</span>
</p>
{hc.tenureYears!== null && hc.tenureMedianYears!== null && (
<CompareBars
companyLabel="当社"
companyValue={hc.tenureYears}
companyText={`${hc.tenureYears.toFixed(1)}年`}
medianLabel="業界中央値"
medianValue={hc.tenureMedianYears}
medianText={`${hc.tenureMedianYears.toFixed(1)}年`}
/>
)}
<div className={styles.factList}>
<div className={styles.factRow}>
<span>従業員数（提出会社）</span>
<span className={styles.factValue}>
{hc.employeesFilingCompany!== null? `${grouped.format(hc.employeesFilingCompany)}人`: "—"}
</span>
</div>
{hc.employeesConsolidated !== null && (
<div className={styles.factRow}>
<span>従業員数（連結{hc.consolidatedFiscalYear? `・${hc.consolidatedFiscalYear}`: ""}）</span>
<span className={styles.factValue}>
{hc.employeesConsolidated!== null? `${grouped.format(hc.employeesConsolidated)}人`: "—"}
</span>
</div>
)}
</div>
</div>
</div>
<DetailDisclosure id="preview-human-detail" label="給与・勤続の読み方を詳しく見る">
<p>
平均年間給与・平均勤続年数・従業員数（提出会社）は、{hc.fiscalYear}の有価証券報告書
「従業員の状況」に印字された、提出会社単体の数値です。グループ全体（連結）の従業員数とは
対象が異なるため、連結の数値がある会社では分けて表示しています。
</p>
<p>
平均年間給与は、報告書の記載方法として基準外賃金（残業代など）や賞与を含めた年間の平均です。
基本給だけの金額ではないため、初任給や月給と直接比べることはできません。
平均勤続年数は、提出会社の従業員がその会社に勤めている年数の平均です。
</p>
<p>
業界中央値は、{hc.industryName}の掲載企業{hc.industryMembers}社のうち、同じ項目を印字する
会社（給与{hc.salaryMedianMembers}社・勤続{hc.tenureMedianMembers}社）の中央値です。
各社の最新期を使うため、会社によって対象期がずれる場合があります。
バーは当社と中央値の大きさを並べたもので、順位や優劣の判定ではありません。
</p>
<p>
有価証券報告書に印字されていない項目（平均年齢、残業時間、初任給など）は、このページでは
表示しません。数値がない会社・項目は、推測で補わずに空欄のままにしています。
</p>
</DetailDisclosure>
</section>
)}

{/* §2-4 事業内容・収益構造 */}
{data.segments && (
<section id="preview-segments" className={`${styles.section} ${styles.orderSegments}`} aria-label="事業内容・収益構造">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>事業内容・収益構造</h2>
<span className={styles.sectionPeriod}>対象期：{data.segments.fiscalYear}</span>
</div>
<div className={styles.card}>
<div className={styles.segmentRows}>
{data.segments.items.map((item) => (
<div key={item.name}>
<div className={styles.segmentHead}>
<span className={styles.segmentName}>{item.name}</span>
<span className={styles.segmentFigures}>
{oku(item.amount)}億円（{percent(item.sharePercent)}）
{item.profit!== null &&
`／${data.segments!.profitLabel} ${oku(item.profit)}億円（利益率 ${percent(item.profitMarginPercent)}）`}
</span>
</div>
<div className={styles.segmentTrack}>
<div className={styles.segmentFill} style={{ width: `${item.sharePercent}%`}} />
</div>
</div>
))}
</div>
</div>
<div className={styles.tableWrap}>
<table className={styles.table} aria-label="セグメント別の金額と構成比の表">
<thead>
<tr>
<th scope="col">セグメント</th>
<th scope="col">{data.segments.fiscalYear}</th>
<th scope="col">構成比</th>
{data.segments.previousFiscalYear && <th scope="col">{data.segments.previousFiscalYear}</th>}
{data.segments.profitLabel && <th scope="col">{data.segments.profitLabel}</th>}
{data.segments.profitLabel && <th scope="col">利益率（計算値）</th>}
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
<td>合計</td>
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
<DetailDisclosure id="preview-segments-detail" label="セグメントの見方を詳しく見る">
<p>
セグメントは、会社が有価証券報告書のセグメント注記で報告する事業の区分です。
区分の切り方は会社ごとに決められているため、他社のセグメントとそのまま比べることはできません。
対象期は{data.segments.fiscalYear}で、金額は注記に印字された{data.segments.label}です。
</p>
<p>
構成比は計算値で、各セグメントの金額を合計で割った割合です。バーはこの構成比の大きさを
示しています。セグメントの金額には、同じグループ内の会社同士の取引（内部取引）が含まれる
場合があり、合計が連結の売上高と一致しないことがあります。
</p>
{data.segments.profitLabel && (
<p>
{data.segments.profitLabel}は、セグメント注記が報告する利益です。全社共通の費用などの
調整が入る前の区分ごとの利益のため、合計は連結の営業利益などと一致しない場合があります。
利益率は{data.segments.profitLabel}をセグメントの売上高（内部取引含む）で割った計算値です。
</p>
)}
{data.segments.previousFiscalYear && (
<p>
表の{data.segments.previousFiscalYear}の列は、同じ有価証券報告書のセグメント注記が
前期分として併記する数値です。区分が変わった会社では、前期の数値も新しい区分に
組み替えて併記されることがあります。
</p>
)}
</DetailDisclosure>
</section>
)}

{/* §2-5 財務推移 */}
{fin && (
<section id="preview-financials" className={`${styles.section} ${styles.orderFinancials}`} aria-label="財務推移">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>財務推移</h2>
<span className={styles.sectionPeriod}>
対象期：{fin.rows[0]?.fiscalYear}〜{latestRow?.fiscalYear}（連結）
</span>
</div>
<FinancialChart data={fin} />
<div className={styles.tableWrap}>
<table className={styles.table} aria-label="財務推移の数値表">
<thead>
<tr>
<th scope="col">対象期</th>
<th scope="col">{fin.revenueLabel}</th>
<th scope="col">前期比</th>
{fin.profitLabel && <th scope="col">{fin.profitLabel}</th>}
{fin.profitLabel && <th scope="col">前期比</th>}
<th scope="col">{fin.netIncomeLabel}</th>
<th scope="col">純利益率（計算値）</th>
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
<DetailDisclosure id="preview-financials-detail" label="財務推移の読み方を詳しく見る">
<p>
数値は有価証券報告書「主要な経営指標等の推移」に印字された連結の数値を、そのまま並べたものです。
対象は{fin.rows[0]?.fiscalYear}から{latestRow?.fiscalYear}までの{fin.rows.length}期です。
グラフの棒は{fin.revenueLabel}（左軸）、折れ線は{fin.profitLabel?? "利益"}（右軸）で、
軸の目盛りが左右で異なるため、棒と線の高さ同士は比べられません。正確な金額は直下の表にあります。
</p>
<p>
利益の行は、報告書が印字する{fin.profitLabel?? "利益"}の表示のままです。
会計基準や業種によって印字される利益の名前が異なるため、会社ごとに表示が変わります。
{fin.netIncomeLabel}も報告書の表示のままです。
</p>
<p>
前期比は当期の印字値を前期の印字値と比べた計算値、純利益率は{fin.netIncomeLabel}を
{fin.revenueLabel}で割った計算値です。金額は億円単位に丸めて表示し、マイナスは
日本の開示の慣行に合わせて▲で示しています。丸めのため、表の数値から計算し直すと
前期比や利益率がわずかにずれる場合があります。
</p>
<p>
過去の期の数値は、その期の報告書の印字値です。あとから修正報告書が出た場合の扱いは
下の「有価証券報告書・一次資料」で原文を確認できます。
</p>
</DetailDisclosure>
</section>
)}

{/* §2-6 業界・競合比較 */}
{data.peers && (
<section id="preview-peers" className={`${styles.section} ${styles.orderPeers}`} aria-label="業界・競合比較">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>業界・競合比較</h2>
<span className={styles.sectionPeriod}>
{data.peers.industryName}・掲載{data.peers.industryMembers}社
</span>
</div>
<div className={styles.tableWrap}>
<table className={styles.table} aria-label="業界・競合比較の表">
<thead>
<tr>
<th scope="col">会社</th>
<th scope="col">対象期</th>
<th scope="col">売上高（億円）</th>
<th scope="col">純利益率（計算値）</th>
<th scope="col">平均年間給与</th>
<th scope="col">自己資本比率（計算値）</th>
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
<td>{percent(row.equityRatioPercent)}</td>
</tr>
))}
</tbody>
</table>
</div>
<DetailDisclosure id="preview-peers-detail" label="比較の前提を詳しく見る">
<p>
並べている会社は、{data.peers.industryName}の掲載企業{data.peers.industryMembers}社の中から、
最新期の売上高が当社に近い会社を機械的に選んだものです。当社が競合として挙げた会社や、
事業内容が似ている会社を選んだものではありません。
</p>
<p>
売上高は各社の最新期の印字値で、会社によって対象期（決算の時期）が異なります。
表の「対象期」の列で、各社の数値がどの期のものかを確認できます。
純利益率は純利益÷売上高、自己資本比率は純資産÷総資産の計算値で、計算式は全社でそろえています。
平均年間給与は各社の提出会社単体の印字値です。
</p>
<p>
この表は、単位と計算式をそろえて数値を並べたもので、会社の優劣や将来の見通しを示すものではありません。
事業の内訳が異なる会社同士では、同じ指標でも意味合いが変わる場合があります。
各社の詳しい数値は、会社名からその会社のページで確認できます。
</p>
</DetailDisclosure>
</section>
)}

{/* §2-7 企業間ネットワーク */}
{data.network && (
<section id="preview-network" className={`${styles.section} ${styles.orderNetwork}`} aria-label="企業間ネットワーク">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>企業間ネットワーク</h2>
<span className={styles.sectionPeriod}>関係{data.network.items.length}件</span>
</div>
<NetworkDiagram name={data.name} items={data.network.items} />
<div className={styles.networkList}>
{data.network.items.map((item, i) => (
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
<span className={styles.kindTag}>{item.kindLabel}</span>
{item.inbound && <span className={styles.kindTag}>ほかの会社の項目に記載</span>}
</div>
<p className={styles.networkDesc}>{item.description}</p>
</div>
</div>
))}
</div>
<DetailDisclosure id="preview-network-detail" label="関係の説明を詳しく見る">
<p>
ここに並ぶのは、有価証券報告書に書かれた関係だけです。取引の金額や割合は報告書に
書かれていないため、関係の大きさや重要さは示していません。一覧の並び順も、
関係の強さの順ではありません。
</p>
<p>
図の区分は、登録された関係の種類からの機械的な振り分けです。「取引先」は仕入先・顧客・
取引関係、「関連企業」は親会社・子会社・関連会社・その他の関係会社・大株主、
「同業他社」は同じ業界・競合に当たる関係です。技術のつながりや似たビジネスモデルのように
この3区分に当てはまらない関係は、無理に振り分けず「その他のつながり」としています。
</p>
<p>
「ほかの会社の項目に記載」と付いた関係は、当社の報告書ではなく、相手の会社の
有価証券報告書に書かれた関係です。各項目の説明文は、報告書の記載をもとにした概要です。
サムネイル写真は相手の会社の業界のイメージで、その会社の施設・製品ではありません。
</p>
</DetailDisclosure>
</section>
)}

{/* §2-8 一次資料 */}
{data.filings && (
<section id="preview-filings" className={`${styles.section} ${styles.orderFilings}`} aria-label="有価証券報告書・一次資料">
<div className={styles.sectionHead}>
<h2 className={styles.sectionTitle}>有価証券報告書・一次資料</h2>
<span className={styles.sectionPeriod}>EDINET提出書類</span>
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
<DetailDisclosure id="preview-filings-detail" label="出典・対象期の詳細を見る">
<p>
このページの数値は、すべて有価証券報告書などの一次資料に印字された値か、
印字値同士の計算値（構成比・前期比・利益率など、式を併記したもの）です。
出典資料名はページ最下部の「注釈・出典」にまとめて、対象期は各セクション見出しの右に表示しています。
</p>
<p>
「直近の開示」は、EDINET（金融庁の開示システム）に提出された書類を、提出日と
書類名（提出時の表示のまま）で並べたものです。書類名を選ぶとEDINETの原文PDFが開きます。
訂正報告書が出ている場合は、訂正の書類も同じ一覧に並びます。
</p>
{data.filings.sources.length > 0 && (
<p>
下に並ぶ資料の一覧は、このページの数値のもとになった出典資料です。
数値の根拠を確かめる場合は、対象期の合う資料の原文で、該当する項目
（「従業員の状況」「主要な経営指標等の推移」セグメント注記など）を確認できます。
</p>
)}
<p>
資料に印字されていない数値は、推測や外部の推計で補わず、このページには表示しません。
写真は業界のイメージ写真で、その旨はページ最下部の「注釈・出典」にまとめています。
</p>
</DetailDisclosure>
</section>
)}
</div>

<PageAnnotations groups={annotationGroups} />

{bottomTabs.length >= 2 && (
<nav className={styles.bottomTabs} aria-label="主要区分">
{bottomTabs.map((tab) => {
const active =
tab.sections.includes(activeSection?? "") ||
(tab.id === "preview-top" && activeSection === undefined);
return (
<a
key={tab.id}
href={`#${tab.id}`}
aria-current={active? "true": undefined}
className={active? `${styles.bottomTab} ${styles.bottomTabActive}`: styles.bottomTab}
>
{tab.label}
</a>
);
})}
</nav>
)}
</div>
);
}
