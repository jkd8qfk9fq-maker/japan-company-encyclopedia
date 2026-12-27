"use client";

// A Client Component: the companies come from the address (?ids=…) and the reader's picks, both only in the browser,
// and the registration that allows more than two companies is known only here (JCE-061/391).

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { RegistrationGate } from "@/components/company/registration-gate";
import { useEnglish } from "@/hooks/use-english";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { FigureImage } from "@/components/tools/figure-image";
import { trackEvent } from "@/lib/analytics/runtime";
import {
  barShares,
  COMPARE_LIMITS,
  compareHref,
  compareShardOf,
  parseIds,
  visibleCompareMetrics,
  type CompareLightIndex,
  type CompareMetricKey,
  type CompareMode,
  type CompareRow,
  type CompareShard,
} from "@/lib/compare";
import { oddPeriodNote } from "@/lib/fiscal-period";
import { usePlan, useRegistration } from "@/lib/plan";
import { documentTitleEn } from "@/lib/figure-en";
import { REGIONAL_ABSENCE } from "@/lib/regional-absence";
import { compareTable, saveTable } from "@/lib/tool-csv";
import { formatYen } from "@/lib/utils/format";
import { displayCompanyName } from "@/lib/company-name";

type Metric = {
  label: string;
  en: string;
  /** Shown beside the label: the filing's own lines, or that the figure is computed (formula below). */
  note: (rows: CompareRow[]) => string[];
  format: (v: number, row: CompareRow) => string;
};

const PRINTED = "印字どおり";
const COMPUTED = "計算値";
const distinct = (values: (string | null)[]) => {
  const labels = [...new Set(values.filter((v): v is string => v !== null))];
  return labels.length > 0 ? labels : [PRINTED];
};
const printed = () => [PRINTED];
const computed = () => [COMPUTED];
const people = (v: number) => `${v.toLocaleString("ja-JP")}人`;
const percent = (v: number) => `${v}%`;

/** Every figure a mode can show (JCE-260); which rows appear, in which order, is visibleCompareMetrics. */
const METRICS: Record<CompareMetricKey, Metric> = {
  revenue: { label: "売上高", en: "Revenue", note: (rows) => distinct(rows.map((r) => r.revenueLabel)), format: formatYen },
  netIncome: { label: "純利益", en: "Net income", note: (rows) => distinct(rows.map((r) => r.netIncomeLabel)), format: formatYen },
  netMargin: { label: "純利益率", en: "Net profit margin", note: computed, format: percent },
  growth5y: { label: "5期の売上高の伸び", en: "Five-year revenue growth", note: computed, format: (v) => `${v.toFixed(2)}倍` },
  employees: { label: "従業員数（連結）", en: "Employees (consolidated)", note: printed, format: people },
  overseas: { label: "海外売上高比率", en: "Overseas sales ratio", note: computed, format: percent },
  salary: { label: "平均年間給与（提出会社）", en: "Average annual salary (filing company)", note: printed, format: (v) => `${Math.round(v / 10_000).toLocaleString("ja-JP")}万円` },
  tenure: {
    label: "平均勤続年数（提出会社）",
    en: "Average years of service (filing company)",
    note: printed,
    // The filing's own writing: 「15年3ヶ月」 stays years and months, 「15.3年」 stays decimal.
    format: (_v, row) =>
      row.tenureMonths !== null && row.tenureYears !== null
        ? `${row.tenureYears}年${row.tenureMonths}ヶ月`
        : `${row.tenureYears ?? _v}年`,
  },
  age: {
    label: "平均年齢（提出会社）",
    en: "Average age (filing company)",
    note: printed,
    format: (_v, row) =>
      row.ageMonths !== null && row.ageYears !== null ? `${row.ageYears}歳${row.ageMonths}ヶ月` : `${row.ageYears ?? _v}歳`,
  },
  femaleManagerRatio: { label: "管理職に占める女性労働者の割合（提出会社）", en: "Women in management (filing company)", note: printed, format: percent },
  maleChildcareLeaveRatio: { label: "男性労働者の育児休業取得率（提出会社）", en: "Men taking childcare leave (filing company)", note: printed, format: percent },
  genderWageGapRatio: { label: "労働者の男女の賃金の差異（提出会社・全労働者）", en: "Women's pay as a share of men's (filing company, all workers)", note: printed, format: percent },
  parentEmployees: { label: "従業員数（提出会社）", en: "Employees (filing company)", note: printed, format: people },
  parentRatio: { label: "提出会社の従業員の割合", en: "Filing company's share of employees", note: computed, format: percent },
  revenuePerEmployee: { label: "従業員1人あたり売上高", en: "Revenue per employee", note: computed, format: formatYen },
  netIncomePerEmployee: { label: "従業員1人あたり純利益", en: "Net income per employee", note: computed, format: formatYen },
  operatingIncome: { label: "営業利益", en: "Operating income", note: (rows) => distinct(rows.map((r) => r.operatingIncomeLabel)), format: formatYen },
  operatingMargin: { label: "営業利益率", en: "Operating margin", note: computed, format: percent },
  operatingCashFlow: { label: "営業キャッシュフロー", en: "Operating cash flow", note: printed, format: formatYen },
  freeCashFlow: { label: "フリーキャッシュフロー", en: "Free cash flow", note: computed, format: formatYen },
  equityRatio: { label: "自己資本比率", en: "Equity ratio", note: computed, format: percent },
  dividendPerShare: { label: "1株当たり配当額（提出会社）", en: "Dividend per share (filing company)", note: printed, format: (v) => `${v.toLocaleString("ja-JP")}円` },
  rdRatio: { label: "研究開発費率", en: "R&D ratio", note: computed, format: percent },
};

/** What one unit is in the file, where the label alone does not say it. */
const YEN: [string, string] = ["円", "yen"];
const PERCENT: [string, string] = ["%", "%"];
const CSV_UNIT: Record<CompareMetricKey, [ja: string, en: string]> = {
  revenue: YEN, netIncome: YEN, operatingIncome: YEN, operatingCashFlow: YEN, freeCashFlow: YEN, salary: YEN, dividendPerShare: YEN,
  revenuePerEmployee: YEN, netIncomePerEmployee: YEN,
  netMargin: PERCENT, overseas: PERCENT, operatingMargin: PERCENT, equityRatio: PERCENT, rdRatio: PERCENT, parentRatio: PERCENT,
  femaleManagerRatio: PERCENT, maleChildcareLeaveRatio: PERCENT, genderWageGapRatio: PERCENT,
  growth5y: ["倍", "×"], tenure: ["年", "years"], age: ["歳", "years old"], employees: ["人", "people"], parentEmployees: ["人", "people"],
};

const MODES: { mode: CompareMode; label: string; en: string }[] = [
  { mode: "general", label: "総合", en: "Overview" },
  { mode: "job", label: "就活生モード", en: "Job seeker" },
  { mode: "investor", label: "投資家モード", en: "Investor" },
];

/**
 * A figure with its unit as a separate inline block, so a narrow phone column wraps between the
 * number and the unit (50兆6,850／億円) instead of inside the unit (50兆6,850億／円) as break-all did.
 */
function FigureText({ text }: { text: string }) {
  const match = text.match(/^(.*?)(億円|万円|円|人|倍|%|歳)$/);
  if (!match) return <>{text}</>;
  return (
    <>
      <span className="inline-block">{match[1]}</span>
      <span className="inline-block">{match[2]}</span>
    </>
  );
}

/**
 * The computed figures' formulas and the reading notes, stated once under the table instead of inside
 * every row heading (JCE-149, annotations gathered at the bottom). The bar is a share of the largest
 * value, never a verdict (JCE-260).
 */
const METRIC_DEFINITIONS: Record<CompareMode, string> = {
  general:
    "計算値の定義：純利益率＝純利益 ÷ 売上高（同じ期）。5期の売上高の伸び＝最新期の売上高 ÷ 5期前の売上高。海外売上高比率＝国内以外の地域の売上 ÷ 地域別の売上の合計。バーは並べた会社の中の最大値を基準にした長さで、優劣の判定ではありません。",
  job: "平均年間給与・平均年齢・平均勤続年数・従業員数（提出会社）と、管理職に占める女性労働者の割合・男性労働者の育児休業取得率・労働者の男女の賃金の差異（全労働者）は、有価証券報告書「従業員の状況」に印字された提出会社（単体）の値です。男女の賃金の差異は、男性労働者の平均賃金を100とした女性労働者の平均賃金の割合です。男性育児休業取得率の算出方法は会社により異なります（育児・介護休業法施行規則第71条の6第1号・第2号、女性活躍推進法に基づく算出のいずれか）。平均年齢と人的資本開示の各比率は、並べた全社に印字があるときにだけ表示します。計算値の定義：提出会社の従業員の割合＝従業員数（提出会社）÷ 従業員数（連結）。従業員1人あたり売上高＝売上高 ÷ 従業員数（連結）、同純利益＝純利益 ÷ 従業員数（連結）。純利益率＝純利益 ÷ 売上高（同じ期）。研究開発費率＝研究開発費 ÷ 売上高（同じ期）で、並べた全社に印字があるときにだけ表示します（資格・語学の観点の探索ヒントであり、採用要件や合否の予測ではありません）。バーは並べた会社の中の最大値を基準にした長さで、優劣の判定ではありません。",
  investor:
    "営業利益・営業キャッシュフローは、財務諸表の詳細を登録した会社についてのみ、並べた全社にそろうときに表示します。計算値の定義：営業利益率＝営業利益 ÷ 売上高（同じ期）。純利益率＝純利益 ÷ 売上高（同じ期）。フリーキャッシュフロー＝営業キャッシュフロー ＋ 投資キャッシュフロー。自己資本比率＝純資産 ÷ 総資産（同じ期。純資産の内訳は会社により異なります）。1株当たり配当額は提出会社の印字値です。バーは並べた会社の中の最大値を基準にした長さで、優劣の判定ではありません。",
};

const METRIC_DEFINITIONS_EN: Record<CompareMode, string> = {
  general:
    "How the computed figures are defined: net profit margin = net income ÷ revenue (same year). Five-year revenue growth = latest year's revenue ÷ revenue at the start of the five years. Overseas sales ratio = revenue from regions other than Japan ÷ total revenue by region. Each bar's length is relative to the largest value among the companies shown; it is not a judgment of better or worse.",
  job: "Average annual salary, average age, average years of service, employees (filing company), women in management, men taking childcare leave and women's pay as a share of men's (all workers) are the values printed for the filing company alone (non-consolidated) under “Employees” in its annual securities report. Women's pay as a share of men's sets men's average pay at 100. How the men's childcare leave rate is calculated differs by company (Article 71-6, item 1 or 2 of the Enforcement Regulations of the Child Care and Family Care Leave Act, or the calculation under the Act on Promotion of Women's Participation). Average age and the human-capital ratios appear only when every company shown prints them. How the computed figures are defined: filing company's share of employees = employees (filing company) ÷ employees (consolidated). Revenue per employee = revenue ÷ employees (consolidated); net income per employee = net income ÷ employees (consolidated). Net profit margin = net income ÷ revenue (same year). R&D ratio = R&D expenses ÷ revenue (same year), shown only when every company prints it (a hint for exploring by qualification or language, not a hiring requirement or a prediction of selection results). Each bar's length is relative to the largest value among the companies shown; it is not a judgment of better or worse.",
  investor:
    "Operating income and operating cash flow appear only for companies whose detailed financial statements are registered, and only when every company shown has them. How the computed figures are defined: operating margin = operating income ÷ revenue (same year). Net profit margin = net income ÷ revenue (same year). Free cash flow = operating cash flow + investing cash flow. Equity ratio = net assets ÷ total assets (same year; what net assets include differs by company). Dividend per share is the value printed for the filing company. Each bar's length is relative to the largest value among the companies shown; it is not a judgment of better or worse.",
};

export function CompareTool() {
  const l = useEnglish();
  const { en, t, f, company, label } = l;
  const nameOf = (r: { id: string; name: string }) => company(r.id, displayCompanyName(r.name));
  const [light, setLight] = useState<CompareLightIndex | null>(null);
  const [shards, setShards] = useState<Map<number, CompareRow[]>>(new Map());
  const loadingShards = useRef(new Set<number>());
  const [failed, setFailed] = useState(false);
  const [ids, setIds] = useState<string[] | null>(null);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<CompareMode>("general");
  const [pictured, setPictured] = useState<CompareMetricKey>("revenue");
  const plan = usePlan();
  const registered = useRegistration();
  const limit = plan || registered ? COMPARE_LIMITS.registered : COMPARE_LIMITS.guest;

  useEffect(() => {
    // The address is read after hydration: the static page cannot know it, and a shared link must open as sent.
    // The ids are known as soon as the address is read — they no longer wait on any download (JCE-149).
    // (Delivered through a promise callback like the fetches below: a synchronous setState in the effect
    // body is what the hooks lint forbids, and the ids still land before the first paint settles.)
    void Promise.resolve(parseIds(new URLSearchParams(window.location.search).get("ids"))).then(setIds);
    fetch("/compare-index.json")
      .then((r) => (r.ok ? (r.json() as Promise<CompareLightIndex>) : Promise.reject(new Error(String(r.status)))))
      .then(setLight, () => setFailed(true));
  }, []);

  // Full rows arrive per shard (JCE-149): only the shards holding the chosen companies are downloaded —
  // at most one per company — and each is kept for the rest of the visit, so adding a company from an already
  // downloaded shard costs nothing.
  useEffect(() => {
    for (const id of ids ?? []) {
      const shard = compareShardOf(id);
      if (shards.has(shard) || loadingShards.current.has(shard)) continue;
      loadingShards.current.add(shard);
      fetch(`/compare-shards/${shard}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<CompareShard>) : Promise.reject(new Error(String(r.status)))))
        .then(
          (data) => setShards((prev) => new Map(prev).set(shard, data.rows)),
          () => setFailed(true),
        );
    }
  }, [ids, shards]);

  const byId = useMemo(() => {
    const map = new Map<string, CompareRow>();
    for (const rows of shards.values()) for (const r of rows) map.set(r.id, r);
    return map;
  }, [shards]);
  const chosen = useMemo(() => (ids ?? []).map((id) => byId.get(id)).filter((r): r is CompareRow => r !== undefined), [ids, byId]);
  // An id is settled once its shard is in: either the row is here, or the company is not in the index.
  const ready = (ids ?? []).every((id) => byId.has(id) || shards.has(compareShardOf(id)));
  const shown = chosen.slice(0, limit);
  const odd = shown.some((r) => r.months !== undefined);
  const held = chosen.length - shown.length;
  const many = shown.length > 3;
  const missing = (key: CompareMetricKey, r: CompareRow) =>
    key === "overseas" && r.overseasAbsence ? t(REGIONAL_ABSENCE[r.overseasAbsence].short, REGIONAL_ABSENCE[r.overseasAbsence].shortEn) : t("データなし", "No data");

  const update = (next: string[]) => {
    setIds(next);
    setQuery("");
    window.history.replaceState(window.history.state, "", compareHref(next));
  };

  const matches = useMemo(() => {
    const q = query.trim();
    if (!light || q === "") return [];
    return light.rows
      .filter((r) => !(ids ?? []).includes(r.id) && (r.name.includes(q) || (en && company(r.id, "").toLowerCase().includes(q.toLowerCase()))))
      .slice(0, 8);
  }, [light, query, ids, en, company]);

  // Same-industry companies of the first pick, largest revenue first: a starting point, not a recommendation.
  const peers = useMemo(() => {
    const first = chosen[0];
    if (!light || !first?.industry) return [];
    return light.rows
      .filter((r) => r.industry === first.industry && !chosen.some((c) => c.id === r.id) && r.revenue !== null)
      .sort((a, b) => b.revenue! - a.revenue!)
      .slice(0, 4);
  }, [light, chosen]);

  // Two printed labels can share one English name, so the list is made distinct after translating.
  const noteOf = (m: Metric) => [...new Set(m.note(shown).map((n) => (n === PRINTED ? t(n, "as printed") : n === COMPUTED ? t(n, "computed") : label(n))))].join(t("／", " / "));
  const download = (format: "csv" | "json" | "xlsx", asOf: string) => {
    const rows = visibleCompareMetrics(mode, shown).map((key) => ({ label: `${t(METRICS[key].label, METRICS[key].en)}${t(`（${CSV_UNIT[key][0]}）`, ` (${CSV_UNIT[key][1]})`)}`, note: noteOf(METRICS[key]), values: shown.map((r) => r[key]) }));
    saveTable(`compare-${shown.map((r) => r.id).join("-")}`, format, compareTable(shown, rows, asOf, { ...l, company: (id, name) => company(id, displayCompanyName(name)) }));
  };

  if (failed) return <p className="text-sm text-muted-foreground">{t("データを読み込めませんでした。通信状態を確かめて、もう一度開いてください。", "The data could not be loaded. Check your connection and open the page again.")}</p>;
  if (!light || ids === null) return <p className="text-sm text-muted-foreground">{t("読み込んでいます…", "Loading…")}</p>;

  // The chips name every picked company from the light index at once — a pick never waits on its shard.
  const lightById = new Map(light.rows.map((r) => [r.id, r]));
  const picks = (ids ?? []).map((id) => ({ id, name: byId.get(id)?.name ?? lightById.get(id)?.name ?? id }));
  const canAdd = picks.length < limit;
  const pictureKeys = shown.length < 2 ? [] : visibleCompareMetrics(mode, shown).filter((key) => shown.some((r) => r[key] !== null));
  const drawn = pictureKeys.includes(pictured) ? pictured : (pictureKeys[0] ?? "revenue");

  return (
    <div className="space-y-8">
      <section aria-label={t("見比べる企業", "Companies to compare")} className="glass-card space-y-3 rounded-3xl p-4 md:p-5">
        <ul className="flex flex-wrap gap-2">
          {picks.map((r) => (
            <li key={r.id} className="inline-flex min-h-11 items-center gap-1 rounded-full glass-button pl-4 pr-1 text-sm">
              {nameOf(r)}
              <button type="button" onClick={() => update(picks.filter((c) => c.id !== r.id).map((c) => c.id))} className="inline-flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label={t(`${displayCompanyName(r.name)}を外す`, `Remove ${nameOf(r)}`)}>
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {canAdd && (
          <div className="max-w-md">
            <label className="block text-sm">
              <span className="font-medium">{t(`企業を追加（${picks.length}/${limit}社）`, `Add a company (${picks.length}/${limit})`)}</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("企業名で探す", "Search by company name")}
                className="mt-1 min-h-11 w-full rounded-full border border-input bg-background px-4 text-sm"
              />
            </label>
            {matches.length > 0 && (
              <ul className="mt-2 glass-panel divide-y divide-border overflow-hidden rounded-3xl">
                {matches.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => update([...picks.map((c) => c.id), r.id])} className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm hover:bg-muted">
                      {nameOf(r)}
                      <span className="text-xs text-muted-foreground">{label(r.industry ?? "")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {peers.length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs text-muted-foreground">{t(`同じ業界（${chosen[0]!.industry}）から：`, `Same industry (${label(chosen[0]!.industry!)}):`)}</span>
                {peers.map((r) => (
                  <button key={r.id} type="button" onClick={() => update([...picks.map((c) => c.id), r.id])} className="min-h-9 rounded-full glass-button px-3 text-xs hover:border-foreground">
                    ＋ {nameOf(r)}
                  </button>
                ))}
              </p>
            )}
          </div>
        )}
        {limit < COMPARE_LIMITS.registered && (
          <p className="text-xs leading-5 text-muted-foreground">
            {t(`登録なしで${COMPARE_LIMITS.guest}社、メールアドレスの無料登録で${COMPARE_LIMITS.registered}社まで並べられます。`, `Line up ${COMPARE_LIMITS.guest} companies without an account, or ${COMPARE_LIMITS.registered} with a free e-mail sign-up.`)}{" "}
            <Link href="/account?from=compare" className="inline-flex min-h-9 items-center underline underline-offset-2 hover:text-foreground">{t("無料で登録する", "Sign up free")}</Link>
          </p>
        )}
      </section>

      {!ready ? (
        <p className="text-sm text-muted-foreground">{t("読み込んでいます…", "Loading…")}</p>
      ) : shown.length < 2 ? (
        <p className="text-sm leading-7 text-muted-foreground">
          {shown.length === 0
            ? t("見比べる企業を2社以上選んでください。", "Choose two or more companies to compare.")
            : t("もう1社選ぶと、横に並べて見比べられます。", "Choose one more company to see them side by side.")}
          {t("企業のページの「見比べる」からも追加できます。", " You can also add a company from “Compare” on its page.")}
        </p>
      ) : (
        <section aria-label={t("見比べ", "Comparison")} className="rounded-2xl border border-border bg-card px-4 py-2 md:px-8">
          {/* Mode switch (JCE-260): the same companies and columns, the figures re-ordered by purpose.
              Display only — no new destination; one event counts the switch. */}
          <div role="tablist" aria-label={t("見比べのモード", "Comparison mode")} className="mt-3 grid glass-seg grid-cols-3">
            {MODES.map(({ mode: m, label: ja, en: english }) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  if (mode !== m) trackEvent("compare_mode_switch");
                  setMode(m);
                }}
                className="min-h-11 px-2 text-sm"
              >
                {t(ja, english)}
              </button>
            ))}
          </div>
          {/* Apple-style comparison (operator direction 2026-12-06): company columns stay pinned at the top,
              each figure is one centred section with the value large and a bar under it, so the eye compares
              across a row instead of reading a table.
              data-compare-header: its sticky offset follows the site header (globals.css, JCE-308) — under the
              bar while it shows, at the very top while it is hidden — so no figure peeks above or is cut below.
              -mx/px: the background, shadow and rule span the whole card so figures scrolling under it are hidden
              edge to edge, while the matching padding keeps the columns over the figure columns below. */}
          <div
            data-compare-header
            className="sticky z-10 -mx-4 grid gap-3 border-b border-border bg-card px-4 py-4 max-md:data-[many=true]:hidden md:-mx-8 md:px-8"
            data-many={many}
            style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
          >
            {shown.map((r) => (
              <div key={r.id} className="min-w-0 text-center">
                <Link href={`/companies/${r.id}`} className={en ? "text-sm font-bold break-words underline-offset-2 hover:underline md:text-lg" : "text-base font-bold underline-offset-2 hover:underline md:text-lg"}>
                  {nameOf(r)}
                </Link>
                {/* One line where it fits (JCE-308); a long industry wraps whole before the period rather than
                    widening the page, and only an industry wider than the column is cut with an ellipsis. */}
                <span className="mt-0.5 block text-[11px] leading-tight tracking-tight text-muted-foreground sm:text-xs sm:tracking-normal">
                  <span className="inline-block max-w-full truncate align-bottom">{r.industry ? label(r.industry) : "—"}</span>
                  ・
                  <span className="inline-block whitespace-nowrap">{r.fiscalYear ? f(r.fiscalYear) : t("決算期なし", "No fiscal year")}</span>
                  {r.months !== undefined && <span className="block font-semibold text-foreground">{t(oddPeriodNote(r.months).ja, oddPeriodNote(r.months).en)}</span>}
                </span>
              </div>
            ))}
          </div>
          {many && (
            <ul className="space-y-1 border-b border-border py-4 text-xs leading-5 text-muted-foreground md:hidden">
              {shown.map((r) => (
                <li key={r.id}>
                  <span className="text-foreground">{nameOf(r)}</span> {r.industry ? label(r.industry) : "—"}・{r.fiscalYear ? f(r.fiscalYear) : t("決算期なし", "No fiscal year")}
                  {r.months !== undefined && <span className="font-semibold text-foreground"> {t(oddPeriodNote(r.months).ja, oddPeriodNote(r.months).en)}</span>}
                </li>
              ))}
            </ul>
          )}
          {visibleCompareMetrics(mode, shown).map((key) => {
            const m = METRICS[key];
            const values = shown.map((r) => r[key]);
            const shares = barShares(values);
            return (
              <div key={key} className="border-b border-border py-5 last:border-b-0">
                <p className="text-center text-xs font-bold text-muted-foreground">
                  {t(m.label, m.en)}
                  <span className="ml-2 font-normal">
                    {noteOf(m)}
                  </span>
                </p>
                {/* Four or five columns do not fit a phone: there each figure lists the companies line by line. */}
                {many && (
                  <ul className="mt-3 space-y-3 md:hidden">
                    {values.map((v, i) => (
                      <li key={shown[i]!.id} className="grid gap-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <Link href={`/companies/${shown[i]!.id}`} className="min-w-0 text-sm break-words underline-offset-2 hover:underline">{nameOf(shown[i]!)}</Link>
                          <span className={v === null ? "shrink-0 text-xs text-muted-foreground" : "figures shrink-0 text-base font-bold"}>{v === null ? missing(key, shown[i]!) : <FigureText text={f(m.format(v, shown[i]!))} />}</span>
                        </span>
                        {v !== null && (
                          <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                            <span className={v < 0 ? "block h-full rounded-full bg-destructive" : "block h-full rounded-full bg-ink"} style={{ width: `${Math.max(2, shares[i]! * 100)}%` }} />
                          </span>
                        )}
                        {key === "growth5y" && v !== null && shown[i]!.growthFrom && <span className="text-xs text-muted-foreground">{t(`${shown[i]!.growthFrom}から`, `since ${f(shown[i]!.growthFrom!)}`)}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                <div className={`mt-2 gap-3 ${many ? "hidden md:grid" : "grid"}`} style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
                  {values.map((v, i) => (
                    <div key={shown[i]!.id} className="grid content-start gap-1.5 text-center">
                      {v === null ? (
                        <span className="text-sm text-muted-foreground">{missing(key, shown[i]!)}</span>
                      ) : (
                        <>
                          <span className={en ? "figures text-base leading-snug font-bold sm:text-xl md:text-2xl" : "figures text-lg leading-snug font-bold break-keep sm:text-xl md:text-2xl"}>
                            <FigureText text={f(m.format(v, shown[i]!))} />
                          </span>
                          {key === "growth5y" && shown[i]!.growthFrom && <span className="text-xs text-muted-foreground">{t(`${shown[i]!.growthFrom}から`, `since ${f(shown[i]!.growthFrom!)}`)}</span>}
                          <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                            <span className={v < 0 ? "block h-full rounded-full bg-destructive" : "block h-full rounded-full bg-ink"} style={{ width: `${Math.max(2, shares[i]! * 100)}%` }} />
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <p className="flex flex-wrap gap-2 pt-4">
            <SaveToNotebook make={() => ({
              kind: "view", title: t(`企業を見比べる：${shown.map(nameOf).join("・")}`, `Comparison: ${shown.map(nameOf).join(", ")}`), href: compareHref(shown.map((r) => r.id)),
              detail: visibleCompareMetrics(mode, shown).map((key) => `${t(METRICS[key].label, METRICS[key].en)}${t("：", ": ")}${shown.map((r) => `${nameOf(r)} ${r[key] === null ? missing(key, r) : f(METRICS[key].format(r[key]!, r))}`).join(t("／", " / "))}`).join("\n"),
              source: t(`各社の有価証券報告書（${shown.map((r) => r.fiscalYear ?? "—").join("・")}）、${light.asOf}時点の掲載`, `Annual securities reports (${shown.map((r) => (r.fiscalYear ? f(r.fiscalYear) : "—")).join(", ")}), as listed on ${light.asOf}`),
            })} />
            {(["xlsx", "csv", "json"] as const).map((format) => (
              <button key={format} type="button" onClick={() => download(format, light.asOf)} className="inline-flex min-h-11 items-center rounded-full glass-button px-4 text-xs hover:border-foreground">
                {format === "xlsx" ? t("Excelでダウンロード", "Download as Excel") : t(`${format.toUpperCase()}でダウンロード`, `Download as ${format.toUpperCase()}`)}
              </button>
            ))}
          </p>
          {pictureKeys.length > 0 && (
            <>
              <label className="mt-4 block max-w-md text-sm">
                <span className="font-medium">{t("図にする数値", "Figure to draw")}</span>
                <select className="mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm" value={drawn} onChange={(e) => setPictured(e.target.value as CompareMetricKey)}>
                  {pictureKeys.map((key) => <option key={key} value={key}>{t(METRICS[key].label, METRICS[key].en)}</option>)}
                </select>
              </label>
              <FigureImage
                name={`compare-${shown.map((r) => r.id).join("-")}-${drawn}`}
                make={() => {
                  const m = METRICS[drawn];
                  const without = shown.filter((r) => r[drawn] === null);
                  return {
                    title: t(m.label, m.en),
                    subtitle: t("各社の最新期の有価証券報告書から", "From each company’s latest annual securities report"),
                    bars: shown.map((r) => ({ label: nameOf(r), note: r.fiscalYear ? f(r.fiscalYear) + (r.months === undefined ? "" : t(`・${oddPeriodNote(r.months).ja}`, `, ${oddPeriodNote(r.months).en}`)) : undefined, value: r[drawn], text: r[drawn] === null ? "" : f(m.format(r[drawn]!, r)) })),
                    notes: [
                      ...(without.length > 0 ? [t(`数値がなく図に入れていない会社：${without.map(nameOf).join("、")}`, `Not drawn, no figure: ${without.map(nameOf).join(", ")}`)] : []),
                      t(`${noteOf(m)}。決算期・会計基準・集計範囲が会社によって違うことがあります。`, `${noteOf(m)}. Year-ends, accounting standards and scope can differ between companies.`),
                      t(`出典：各社の有価証券報告書（EDINET）。${light.asOf}時点の掲載データ`, `Source: annual securities reports (EDINET), as listed on ${light.asOf}`),
                    ],
                    site: t("日本企業百科事典 kigyo-hyakka.com/compare/", "Encyclopedia of Japanese Companies, kigyo-hyakka.com/compare/"),
                  };
                }}
              />
            </>
          )}
          <p className="py-4 text-xs leading-6 text-muted-foreground">{t(METRIC_DEFINITIONS[mode], METRIC_DEFINITIONS_EN[mode])}</p>
        </section>
      )}

      {held > 0 && (
        <RegistrationGate
          readOn={false}
          title={t(`${COMPARE_LIMITS.guest + 1}社目からの見比べ`, "Comparing three or more companies")}
          teaser={t(
            `登録なしでは${COMPARE_LIMITS.guest}社まで、無料登録で${COMPARE_LIMITS.registered}社まで並べられます（まだ並んでいない会社：${chosen.slice(limit).map((r) => displayCompanyName(r.name)).join("・")}）。`,
            `You can line up ${COMPARE_LIMITS.guest} companies without an account and ${COMPARE_LIMITS.registered} with a free sign-up (not shown yet: ${chosen.slice(limit).map(nameOf).join(", ")}).`,
          )}
        >
          {null}
        </RegistrationGate>
      )}

      {shown.length > 0 && (
        <section aria-label={t("出典", "Sources")} className="text-xs leading-6 text-muted-foreground">
          <p className="font-medium text-foreground">{t("出典（決算期）", "Sources (fiscal year)")}</p>
          <ul className="mt-1">
            {shown.map((r) => (
              <li key={r.id}>
                {nameOf(r)}{t("：", ": ")}
                {r.source ? (
                  <a href={r.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                    {en ? documentTitleEn(r.source.title) : r.source.title}
                  </a>
                ) : (
                  t("出典なし", "No source")
                )}
                {r.fiscalYear ? t(`（${r.fiscalYear}）`, ` (${f(r.fiscalYear)})`) : ""}
              </li>
            ))}
          </ul>
          <p className="mt-2">
            {t(
              `数値は各社の最新期の有価証券報告書に印字された値と、そこから計算した値です（${light.asOf} 時点の掲載データ）。決算期・会計基準・連結の範囲が会社ごとに異なることがあります。${odd ? "「9か月の決算」のように書いた会社は、決算期の変更で期間が12か月ではありません。売上高や利益、その伸び、1人あたりの額をほかの会社とそのまま比べられません。" : ""}`,
              `Figures are the values printed in each company's latest annual securities report and values computed from them (as listed on this site on ${light.asOf}). Fiscal year-ends, accounting standards and the scope of consolidation can differ between companies.${odd ? " A company marked with a number of months changed its fiscal year-end: its revenue, profit, growth and per-employee figures do not cover twelve months and cannot be compared as they are." : ""}`,
            )}
          </p>
        </section>
      )}
    </div>
  );
}
