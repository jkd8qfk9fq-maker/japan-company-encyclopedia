"use client";

// A Client Component: the reader's conditions are applied in the browser to the build-time index (JCE-060); nothing
// about what they look for is sent anywhere.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import { useLocalStore } from "@/hooks/use-local-store";
import { parseFormula } from "@/lib/formula";
import {
  applyConditions,
  coverage,
  decodeView,
  EMPTY_CONDITIONS, fieldsIn, MIN_INDUSTRY, readerOf,
  encodeView,
  FIELD_IDS,
  isMore,
  MAX_RULES,
  PRESETS,
  relaxed,
  REVENUE_BANDS,
  SAVED_CONDITIONS_LIMITS,
  sortRows,
  valueOf,
  withMore,
  type Conditions,
  type FieldId,
  type Relaxed,
  type Rule,
  type ScreeningIndex,
  type SortDirection
} from "@/lib/screening";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { encodeNotebook, NOTEBOOK_LIMITS } from "@/lib/notebook";
import { oddPeriodNote } from "@/lib/fiscal-period";
import { PREMIUM_FEATURES_OPEN, usePlan } from "@/lib/plan";
import { savedScreeningsStore } from "@/lib/storage/stores";
import { CSV_MAX_ROWS, saveTable, screeningTable } from "@/lib/tool-csv";
import { FigureImage } from "@/components/tools/figure-image";
import { drawnBars, type FigureSize } from "@/lib/figure-image";
import { displayCompanyName } from "@/lib/company-name";
import { cn } from "@/lib/utils";
import { FieldOptions, fieldsOf, figure, reasonText, type English } from "./field-text";

const PREFECTURES = ["北海道","青森県","岩手県","宮城県","秋田県","山形県","福島県","茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県","新潟県","富山県","石川県","福井県","山梨県","長野県","岐阜県","静岡県","愛知県","三重県","滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県","鳥取県","島根県","岡山県","広島県","山口県","徳島県","香川県","愛媛県","高知県","福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県","沖縄県"];

const STEPS = {
  growthMin: [{ v: 1, label: "減っていない（1.0倍以上）", en: "Not shrinking (1.0× or more)" }, { v: 1.2, label: "1.2倍以上", en: "1.2× or more" }, { v: 1.5, label: "1.5倍以上", en: "1.5× or more" }, { v: 2, label: "2倍以上", en: "2× or more" }],
  marginMin: [{ v: 0, label: "黒字（0%以上）", en: "In profit (0% or more)" }, { v: 5, label: "5%以上", en: "5% or more" }, { v: 10, label: "10%以上", en: "10% or more" }, { v: 20, label: "20%以上", en: "20% or more" }],
  overseasMin: [{ v: 10, label: "10%以上", en: "10% or more" }, { v: 30, label: "30%以上", en: "30% or more" }, { v: 50, label: "50%以上", en: "50% or more" }, { v: 70, label: "70%以上", en: "70% or more" }],
  employeesMin: [{ v: 100, label: "100人以上", en: "100 or more" }, { v: 1000, label: "1,000人以上", en: "1,000 or more" }, { v: 5000, label: "5,000人以上", en: "5,000 or more" }, { v: 10000, label: "1万人以上", en: "10,000 or more" }],
} as const;

const PAGE = 50;
const select = "min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const DEFAULT_COLUMNS: FieldId[] = ["revenue", "growth5y", "netMargin", "overseas", "employees"];

function ruleText(rule: Rule, l: English): string {
  const field = fieldsOf(l)[rule.field];
  if (rule.of === "industry" || rule.formula !== undefined) {
    const name = rule.formula ?? field.short;
    const bound = rule.value.toLocaleString("ja-JP", { maximumFractionDigits: 4 });
    const [ja, en] = rule.of === "industry" ? [`${name}が業界内で下から${bound}%`, `${name}, industry percentile `] : [`${name} が${bound}`, `${name} `];
    if (!l.en) return `${ja}${rule.op === "gte" ? "以上" : "以下"}${rule.not ? "を除く" : ""}`;
    return `${rule.not ? "not " : ""}${en}${rule.op === "gte" ? "≥" : "≤"} ${bound}`;
  }
  const value = (rule.value / field.scale).toLocaleString("ja-JP", { maximumFractionDigits: l.en ? 4 : 2 });
  if (!l.en) return `${field.short}${value}${field.unit}${rule.op === "gte" ? "以上" : "以下"}${rule.not ? "を除く" : ""}`;
  const amount = field.unit.startsWith("¥ ") ? `¥${value} ${field.unit.slice(2)}` : field.unit === "%" || field.unit === "×" ? `${value}${field.unit}` : `${value} ${field.unit}`;
  return `${rule.not ? "not " : ""}${field.short} ${rule.op === "gte" ? "≥" : "≤"} ${amount}`;
}

function summary(c: Conditions, names: Map<string, string>, l: English): string {
  const { t } = l;
  const band = REVENUE_BANDS.find((b) => b.id === c.revenueBand);
  const people = c.employeesMin?.toLocaleString("ja-JP");
  const parts = [
    ...c.industries.map((id) => names.get(id) ?? id),
    c.prefecture ? l.label(c.prefecture) : null,
    band ? t(band.name, band.nameEn) : null,
    c.growthMin !== null ? t(`伸び${c.growthMin}倍以上`, `growth ≥ ${c.growthMin}×`) : null,
    c.marginMin !== null ? t(`純利益率${c.marginMin}%以上`, `net margin ≥ ${c.marginMin}%`) : null,
    c.overseasMin !== null ? t(`海外${c.overseasMin}%以上`, `overseas ≥ ${c.overseasMin}%`) : null,
    c.employeesMin !== null ? t(`${people}人以上`, `≥ ${people} employees`) : null,
    c.filedSince ? t(`${c.filedSince}以後に提出`, `filed since ${c.filedSince}`) : null,
    c.amended ? t("訂正報告書のある会社", "with a corrected report") : null,
    c.rules?.length ? c.rules.map((rule) => ruleText(rule, l)).join(c.join === "any" ? t(" または ", " or ") : t("・", ", ")) : null,
  ].filter(Boolean);
  return parts.join(t("・", ", ")) || t("条件なし", "No conditions");
}

/** One condition in words: the summary of a set that holds nothing else. */
const conditionText = (o: Relaxed, c: Conditions, names: Map<string, string>, l: English) =>
  o.key === "rule" ? ruleText(c.rules![o.rule!]!, l) : summary({ ...EMPTY_CONDITIONS, [o.key]: c[o.key] }, names, l);

export function ScreeningTool() {
  const l = useEnglish();
  const { t, f: fig, company, label } = l;
  const fields = fieldsOf(l);
  const [index, setIndex] = useState<ScreeningIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [c, setC] = useState<Conditions>(EMPTY_CONDITIONS);
  const [sort, setSort] = useState<FieldId>("revenue");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [columns, setColumns] = useState<FieldId[]>(DEFAULT_COLUMNS);
  const [draft, setDraft] = useState<{ field: FieldId; op: Rule["op"]; text: string; industry: boolean; formula: string }>({ field: "operatingMargin", op: "gte", text: "", industry: false, formula: "" });
  const [shared, setShared] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const saved = useLocalStore(savedScreeningsStore);
  const savedLimit = usePlan() || PREMIUM_FEATURES_OPEN ? SAVED_CONDITIONS_LIMITS.premium : SAVED_CONDITIONS_LIMITS.free;

  useEffect(() => {
    fetch("/screening.json")
      .then((r) => (r.ok ? (r.json() as Promise<ScreeningIndex>) : Promise.reject(new Error(String(r.status)))))
      .then(
        (loaded) => {
          const view = decodeView(window.location.hash);
          if (view) {
            setC(view.c);
            setSort(view.sort);
            setDirection(view.direction);
          }
          setIndex(withMore(loaded));
        },
        () => setFailed(true),
      );
  }, []);

  const names = new Map((index?.industries ?? []).map((i) => [i.id, label(i.name)]));
  const result = useMemo(() => (index ? applyConditions(index.rows, c) : null), [index, c]);
  const sorted = useMemo(() => (result ? sortRows(result.matches, sort, direction) : []), [result, sort, direction]);
  const counts = useMemo(() => (index ? coverage(index.rows) : null), [index]);
  // A rule on a formula or a place has no column of its own, so each row says what it came to.
  const computed = useMemo(() => (index ? (c.rules ?? []).filter((rule) => rule.of !== undefined || rule.formula !== undefined).map((rule) => ({ rule, read: readerOf(rule, index.rows) })) : []), [index, c.rules]);
  // Only a short result asks which condition made it short.
  const relax = useMemo(() => (index && result && result.matches.length < 10 ? relaxed(index.rows, c) : []), [index, result, c]);

  const set = <K extends keyof Conditions>(key: K, value: Conditions[K]) => {
    setC((prev) => ({ ...prev, [key]: value }));
    setShown(PAGE);
    setShared(null);
  };
  const rules = c.rules ?? [];
  // A figure the reader filters or sorts by is always shown, so each row carries why it is here (a shared link included).
  const pinned = new Set<FieldId>([sort, ...rules.flatMap(fieldsIn)]);
  const visible = FIELD_IDS.filter((f) => pinned.has(f) || columns.includes(f));
  const draftValue = draft.text.trim() === "" ? Number.NaN : Number(draft.text.normalize("NFKC").replaceAll(",", ""));
  // A formula, when there is one, takes the place of the single figure.
  const formula = draft.formula.trim() === "" ? null : parseFormula(draft.formula);
  const canAdd = Number.isFinite(draftValue) && rules.length < MAX_RULES && (formula === null || formula.ok);
  const addRule = () => {
    if (!canAdd) return;
    const own = formula?.ok ? { formula: draft.formula.trim() } : {};
    set("rules", [...rules, { field: formula?.ok ? formula.fields[0]! : draft.field, op: draft.op, value: draftValue * (formula || draft.industry ? 1 : fields[draft.field].scale), ...own, ...(draft.industry ? { of: "industry" as const } : {}) }]);
    setDraft({ ...draft, text: "" });
  };
  const share = async () => {
    const hash = encodeView({ c, sort, direction });
    window.history.replaceState(null, "", hash);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared(t("リンクをコピーしました", "Link copied"));
    } catch {
      setShared(t("アドレスバーのURLをコピーしてください", "Please copy the URL in the address bar")); // no clipboard permission: the address bar already holds the link
    }
  };
  const numberSelect = (key: "growthMin" | "marginMin" | "overseasMin" | "employeesMin", text: string) => (
    <label className="block text-sm">
      <span className="font-medium">{text}</span>
      <select className={cn(select, "mt-1")} value={c[key] ?? ""} onChange={(e) => set(key, e.target.value === "" ? null : Number(e.target.value))}>
        <option value="">{t("指定しない", "Any")}</option>
        {STEPS[key].map((s) => (
          <option key={s.v} value={s.v}>{t(s.label, s.en)}</option>
        ))}
      </select>
    </label>
  );

  if (failed) return <p className="text-sm text-muted-foreground">{t("データを読み込めませんでした。通信状態を確かめて、もう一度開いてください。", "The data could not be loaded. Check your connection and open the page again.")}</p>;
  if (!index || !result || !counts) return <p className="text-sm text-muted-foreground">{t("読み込んでいます…", "Loading…")}</p>;

  const picture = (size: FigureSize) => {
    const bars = sorted.map((r) => ({ label: displayCompanyName(company(r.id, r.name)), note: r.fiscalYear ? fig(r.fiscalYear) : undefined, value: valueOf(r, sort), text: figure(r, sort, l) }));
    const n = drawnBars(bars, size).length;
    const order = direction === "desc" ? t("大きい順", "largest first") : t("小さい順", "smallest first");
    return {
      title: fields[sort].label,
      subtitle: t(`条件：${summary(c, names, l)}。当てはまる${sorted.length.toLocaleString("ja-JP")}社のうち、${order}に${n}社`, `Conditions: ${summary(c, names, l)}. ${n} of ${sorted.length.toLocaleString("ja-JP")} matching companies, ${order}`),
      bars,
      notes: [
        ...(fields[sort].formula ? [t(`計算値：${fields[sort].formula}`, `Computed: ${fields[sort].formula}`)] : []),
        t("並びは数値の順で、会社の良し悪しではありません。数値のない会社は含みません。", "The order is by the figure, not a judgment of the companies. Companies without the figure are not included."),
        t(`出典：各社の最新の有価証券報告書（EDINET）、${index.asOf}時点の掲載`, `Source: annual securities reports (EDINET); each company’s latest year, as listed on ${index.asOf}`),
      ],
      site: t("日本企業百科事典 kigyo-hyakka.com/screening/", "Encyclopedia of Japanese Companies, kigyo-hyakka.com/screening/"),
    };
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <section aria-label={t("条件", "Conditions")} className="h-fit space-y-5 rounded-3xl glass-card p-4 md:p-5">
        <fieldset>
          <legend className="text-sm font-medium">{t("業界（いくつでも）", "Industries (any number)")}</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {index.industries.map((i) => {
              const on = c.industries.includes(i.id);
              return (
                <button
                  key={i.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("industries", on ? c.industries.filter((x) => x !== i.id) : [...c.industries, i.id])}
                  className={cn("min-h-9 rounded-full border px-3 text-xs", on ? "border-navy bg-navy text-white" : "glass-button hover:border-foreground")}
                >
                  {label(i.name)}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("選んだ業界に関係する企業を表示します（主業種が別の企業も含みます）。各社の行に、関係する業界をすべて併記しています。", "Shows companies related to the industries you choose, including those whose main industry is another. Each row lists every related industry.")}</p>
        </fieldset>
        <label className="block text-sm">
          <span className="font-medium">{t("本社の都道府県", "Prefecture of head office")}</span>
          <select className={cn(select, "mt-1")} value={c.prefecture ?? ""} onChange={(e) => set("prefecture", e.target.value || null)}>
            <option value="">{t("指定しない", "Any")}</option>
            {PREFECTURES.map((p) => (
              <option key={p} value={p}>{label(p)}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">{t("売上高の規模（最新期）", "Revenue (latest year)")}</span>
          <select className={cn(select, "mt-1")} value={c.revenueBand ?? ""} onChange={(e) => set("revenueBand", e.target.value || null)}>
            <option value="">{t("指定しない", "Any")}</option>
            {REVENUE_BANDS.map((b) => (
              <option key={b.id} value={b.id}>{t(b.name, b.nameEn)}</option>
            ))}
          </select>
        </label>
        {numberSelect("growthMin", t("5期の売上高の伸び", "Five-year revenue growth"))}
        {numberSelect("marginMin", t("純利益率", "Net profit margin"))}
        {numberSelect("overseasMin", t("海外売上高比率", "Overseas sales ratio"))}
        {numberSelect("employeesMin", t("従業員数（連結）", "Employees (consolidated)"))}
        <fieldset className="rounded-2xl border border-border p-3">
          <legend className="px-1 text-sm font-medium">{t("数値を自分で決める", "Set your own numbers")}</legend>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); addRule(); }}>
            <select aria-label={t("指標", "Figure")} className={select} value={draft.field} onChange={(e) => setDraft({ ...draft, field: e.target.value as FieldId })}>
              <FieldOptions l={l} text={(f) => t(`${fields[f].label}（${counts[f].toLocaleString("ja-JP")}社）`, `${fields[f].label} (${counts[f].toLocaleString("ja-JP")})`)} />
            </select>
            <details className="text-sm" open={draft.formula !== "" || undefined}>
              <summary className="flex min-h-11 cursor-pointer items-center text-xs text-muted-foreground">{t("自分の計算式を条件にする", "Use your own formula")}</summary>
              <input aria-label={t("計算式", "Formula")} className={select} maxLength={200} value={draft.formula} placeholder={t("例: [営業利益率] − [純利益率]", "e.g. [Operating margin] - [Net margin]")} onChange={(e) => setDraft({ ...draft, formula: e.target.value })} />
              <select className={cn(select, "mt-2")} value="" aria-label={t("式に数値を入れる", "Insert a figure")} onChange={(e) => { if (e.target.value) setDraft({ ...draft, formula: `${draft.formula}[${fields[e.target.value as FieldId].short}]` }); }}>
                <option value="">{t("式に数値を入れる", "Insert a figure")}</option>
                <FieldOptions l={l} text={(f) => `${fields[f].short}${t("（", " (")}${fields[f].unit}${t("）", ")")}`} />
              </select>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{formula !== null && !formula.ok ? (formula.at ? t(`「${formula.at}」のところで読めなくなります`, `Cannot read it at “${formula.at}”`) : t("式の途中です。数値の名前が1つは必要です", "Incomplete: at least one figure is needed")) : t("+ − × ÷ とかっこが使えます。式を入れると、上で選んだ指標の代わりに使います。", "Use + − × ÷ and parentheses. A formula takes the place of the figure chosen above.")}</p>
            </details>
            <label className="block text-xs text-muted-foreground">{t("何と比べるか", "Compare")}
              <select className={cn(select, "mt-1 text-foreground")} value={draft.industry ? "industry" : ""} onChange={(e) => setDraft({ ...draft, industry: e.target.value === "industry" })}>
                <option value="">{t("数値そのもの", "The figure itself")}</option>
                <option value="industry">{t("同じ業界の中での位置（下から何%か）", "Its place in its industry (% at or below)")}</option>
              </select>
            </label>
            {draft.industry && <p className="text-xs leading-5 text-muted-foreground">{t(`主業種が同じ会社のうち、その値以下の会社の割合です。「75以上」なら大きい方の約4分の1。数値のある会社が${MIN_INDUSTRY}社に満たない業界では判定しません。`, `The share of companies with the same main industry at or below the value: “75 or more” is about the largest quarter. Industries with fewer than ${MIN_INDUSTRY} companies that have the figure are not judged.`)}</p>}
            {formula === null && fields[draft.field].formula && <p className="text-xs leading-5 text-muted-foreground">{t("計算式：", "Formula: ")}{fields[draft.field].formula}</p>}
            <div className="flex gap-2">
              <label className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
                <span className="sr-only">{t("数値", "Value")}</span>
                <input inputMode="text" className={cn(select, "min-w-0")} value={draft.text} placeholder={t("例: 10", "e.g. 10")} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
                <span className="shrink-0">{draft.industry ? "%" : formula ? "" : fields[draft.field].unit}</span>
              </label>
              <select aria-label={t("以上か以下か", "At least or at most")} className={cn(select, "w-28 shrink-0")} value={draft.op} onChange={(e) => setDraft({ ...draft, op: e.target.value as Rule["op"] })}>
                <option value="gte">{t("以上", "or more")}</option>
                <option value="lte">{t("以下", "or less")}</option>
              </select>
            </div>
            <button type="submit" disabled={!canAdd} className="min-h-11 w-full rounded-full glass-button text-sm hover:border-foreground disabled:opacity-50">
              {t("条件に加える", "Add condition")}
            </button>
          </form>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("（ ）内は数値がある会社の数。マイナスは「-5」のように入れます。", "In parentheses: companies that have the figure. Enter negatives like -5. ")}{rules.length >= MAX_RULES ? t(`条件は${MAX_RULES}件までです。`, `Up to ${MAX_RULES} conditions.`) : ""}</p>
          {rules.length > 0 && (
            <>
              {rules.length > 1 && (
                <div className="mt-3 flex glass-seg" role="group" aria-label={t("条件のつなぎ方", "How conditions combine")}>
                  {(["all", "any"] as const).map((j) => (
                    <button key={j} type="button" aria-pressed={(c.join ?? "all") === j} onClick={() => set("join", j)} className="min-h-11 flex-1 px-3 text-xs">
                      {j === "all" ? t("すべて満たす", "Meet all") : t("どれか満たす", "Meet any")}
                    </button>
                  ))}
                </div>
              )}
              <ul className="mt-3 space-y-2">
                {rules.map((rule, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="min-w-0 flex-1">{ruleText(rule, l)}</span>
                    <button type="button" aria-pressed={!!rule.not} onClick={() => set("rules", rules.map((x, j) => (j === i ? { ...x, not: !x.not } : x)))} className={cn("min-h-11 rounded-full border px-3 text-xs", rule.not ? "border-navy bg-navy text-white" : "glass-button hover:border-foreground")}>
                      {t("除く", "Exclude")}
                    </button>
                    <button type="button" onClick={() => set("rules", rules.filter((_, j) => j !== i))} aria-label={t(`「${ruleText(rule, l)}」を削除`, `Remove “${ruleText(rule, l)}”`)} className="min-h-11 px-2 text-xs text-muted-foreground hover:text-foreground">
                      {t("削除", "Remove")}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </fieldset>
        <label className="block text-sm">
          <span className="font-medium">{t("有価証券報告書の提出日", "Annual report filed on or after")}</span>
          <span className="mt-1 flex items-center gap-2"><input type="date" className={cn(select, "min-w-0")} value={c.filedSince ?? ""} max={index.asOf} onChange={(e) => set("filedSince", e.target.value || null)} /><span className="shrink-0">{t("以後", "")}</span></span>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" checked={c.amended === true} onChange={(e) => set("amended", e.target.checked)} />
          {t("最新期の数値が訂正報告書による会社だけ", "Only companies whose latest year is from a corrected report")}
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setC(EMPTY_CONDITIONS); setShown(PAGE); }} className="min-h-11 rounded-full glass-button px-4 text-sm hover:border-foreground">
            {t("条件をクリア", "Clear conditions")}
          </button>
          <button
            type="button"
            disabled={saved.length >= savedLimit}
            onClick={() => savedScreeningsStore.set([{ name: summary(c, names, l), conditions: c }, ...saved].slice(0, savedLimit))}
            className="min-h-11 rounded-full bg-navy px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            {t("この条件を保存", "Save these conditions")}
          </button>
          <button type="button" onClick={share} className="min-h-11 rounded-full glass-button px-4 text-sm hover:border-foreground">
            {t("条件のリンクをコピー", "Copy a link to these conditions")}
          </button>
          <p role="status" className="w-full text-xs text-muted-foreground">{shared}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{t("保存した条件（この端末だけ・", "Saved conditions (this device only, ")}{saved.length}/{savedLimit}{savedLimit === SAVED_CONDITIONS_LIMITS.free ? t(`・プレミアムプランでは${SAVED_CONDITIONS_LIMITS.premium}件まで`, `; up to ${SAVED_CONDITIONS_LIMITS.premium} with the Premium plan`) : ""}{t("）", ")")}</p>
          <ul className="mt-1 space-y-1">
            {saved.map((s, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <button type="button" className="flex-1 truncate text-left underline-offset-2 hover:underline" onClick={() => { setC(s.conditions); setShown(PAGE); }}>
                  {t(s.name, summary(s.conditions, names, l))}
                </button>
                <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => savedScreeningsStore.set(saved.filter((_, j) => j !== i))} aria-label={t(`「${s.name}」を削除`, `Remove “${summary(s.conditions, names, l)}”`)}>
                  {t("削除", "Remove")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label={t("結果", "Results")} aria-live="polite">
        <details className="mb-4 rounded-3xl glass-card px-4 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center">{t("数字の動きから探す（例）", "Find by what the figures did (examples)")}</summary>
          <p className="text-xs leading-5 text-muted-foreground">{t("押すと条件が入ります。選んだ業界などはそのままで、数値はあとから変えられます。数字の動きを並べたもので、会社の良し悪しや問題の有無を示すものではありません。", "Pressing one fills in its conditions. Your industries and other choices stay, and the numbers can be changed afterwards. These describe how figures moved, not whether a company is good or has a problem.")}</p>
          <ul className="mt-2 flex flex-wrap gap-2 pb-3">
            {PRESETS.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => { setC((prev) => ({ ...prev, rules: p.rules, join: "all" })); setSort(p.sort); setDirection(p.rules.some((r) => r.field === p.sort && r.op === "lte") ? "asc" : "desc"); setShown(PAGE); setShared(null); }} className="min-h-11 rounded-2xl border border-border px-3 py-2 text-left text-xs leading-5 hover:border-foreground">
                  {t(p.name, p.nameEn)}
                </button>
              </li>
            ))}
          </ul>
        </details>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
          <p className="text-sm">
            <span className="font-serif text-2xl font-semibold figures">{sorted.length.toLocaleString("ja-JP")}</span> {t("社が当てはまります", "companies match")}
          </p>
          <div className="flex gap-2">
            <label className="text-sm">
              <span className="sr-only">{t("並べ替え", "Sort by")}</span>
              <select className={select} value={sort} onChange={(e) => setSort(e.target.value as FieldId)}>
                <FieldOptions l={l} text={(f) => fields[f].short} />
              </select>
            </label>
            <label className="text-sm">
              <span className="sr-only">{t("並べる向き", "Order")}</span>
              <select className={select} value={direction} onChange={(e) => setDirection(e.target.value as SortDirection)}>
                <option value="desc">{t("大きい順", "Largest first")}</option>
                <option value="asc">{t("小さい順", "Smallest first")}</option>
              </select>
            </label>
          </div>
        </div>
        {result.withoutData > 0 && (
          <details className="border-b border-border py-2 text-xs leading-6 text-muted-foreground">
            <summary className="cursor-pointer">{t(`条件の数値がない ${result.withoutData.toLocaleString("ja-JP")} 社は、当てはまるかどうかを判定できないため除いています`, `${result.withoutData.toLocaleString("ja-JP")} companies without a figure for these conditions are left out, because whether they match cannot be said`)}</summary>
            <ul className="mt-1 list-disc pl-5">
              {FIELD_IDS.filter((f) => result.missing[f]).map((f) => (
                <li key={f}>
                  {fields[f].short}{t("：", ": ")}
                  {(["absent", "na", "gap", "uncomputed"] as const).filter((r) => (result.missing[f]![r] ?? 0) > 0).map((r) => `${reasonText(r, t)} ${result.missing[f]![r]!.toLocaleString("ja-JP")}${t("社", "")}`).join(t("・", ", "))}
                  {t("（", " (")}{fields[f].missing}{t("）", ")")}
                </li>
              ))}
            </ul>
            <p className="mt-1">{t("記載なし＝有価証券報告書を読んだが書かれていない。対象外＝会計基準や業種の様式に、その行がない。未取得＝このサイトがまだ持っていない。計算できない＝計算に使う行が印字されていないか、同じ基準で比べられる前の期がない。", "Not stated: we read the filing and it does not print it. Not applicable: the accounting standard or industry format has no such line. Not yet collected: this site does not have it yet. Cannot be computed: a line it needs is not printed, or there is no earlier year on the same basis.")}</p>
          </details>
        )}
        {relax.length > 1 && (
          <div className="border-b border-border py-3 text-sm">
            <p className="font-medium">{t("条件を1つ外すと、何社になるか", "How many match with one condition taken off")}</p>
            <ul className="mt-1">
              {relax.map((o, i) => (
                <li key={i}>
                  <button type="button" onClick={() => { setC(o.without); setShown(PAGE); setShared(null); }} className="flex min-h-11 w-full items-center justify-between gap-3 text-left underline-offset-2 hover:underline">
                    <span className="min-w-0">{t(`「${conditionText(o, c, names, l)}」を外す`, `Take off “${conditionText(o, c, names, l)}”`)}</span>
                    <span className="figures shrink-0">{o.count.toLocaleString("ja-JP")}{t("社", "")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <details className="border-b border-border py-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground">{t(`表示する数値を選ぶ（${visible.length}）`, `Choose the figures to show (${visible.length})`)}</summary>
          <div className="mt-2 flex flex-wrap gap-1.5 pb-2">
            {FIELD_IDS.map((f) => {
              const on = visible.includes(f);
              return (
                <button key={f} type="button" aria-pressed={on} disabled={pinned.has(f)} onClick={() => setColumns(on ? columns.filter((x) => x !== f) : [...columns, f])} className={cn("min-h-11 rounded-full border px-3", on ? "border-navy bg-navy text-white" : "glass-button hover:border-foreground")}>
                  {fields[f].short}
                </button>
              );
            })}
          </div>
          <p className="pb-1 leading-5 text-muted-foreground">{t("条件と並べ替えに使っている数値は、いつも表示します。", "Figures used in a condition or for sorting are always shown.")}</p>
        </details>
        <ul className="divide-y divide-border">
          {sorted.slice(0, shown).map((r) => (
            <li key={r.id} className="py-3">
              <Link href={`/companies/${r.id}`} className="font-medium underline-offset-2 hover:underline">{company(r.id, r.name)}</Link>
              <p className="text-xs text-muted-foreground">
                {r.industries.length > 0
                  ? r.industries.map((id, i) => (
                      <span key={id}>
                        {i > 0 && "・"}
                        {c.industries.includes(id) ? <span className="font-semibold text-foreground">{names.get(id) ?? id}</span> : (names.get(id) ?? id)}
                      </span>
                    ))
                  : "—"}
                ・{r.prefecture ? label(r.prefecture) : t("本社所在地なし", "No head office location")}{r.fiscalYear ? `・${fig(r.fiscalYear)}` : ""}{(c.filedSince || c.amended) && r.filed ? t(`・${r.filed}提出`, `, filed ${r.filed}`) : ""}{r.months !== undefined && <span className="font-semibold text-foreground">{t(`（${oddPeriodNote(r.months).ja}）`, ` (${oddPeriodNote(r.months).en})`)}</span>}
              </p>
              <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-5">
                {visible.map((f) => (
                  <div key={f}>
                    <dt className="inline text-muted-foreground">{f === "revenue" ? (r.topLine ? label(r.topLine) : fields[f].short) : fields[f].short} </dt>
                    <dd className="inline figures">{figure(r, f, l)}</dd>
                  </div>
                ))}
                {computed.map(({ rule, read }, i) => {
                  const v = read(r);
                  return (
                    <div key={i} className="col-span-2">
                      <dt className="inline text-muted-foreground">{rule.formula ?? fields[rule.field].short}{rule.of === "industry" ? t("（業界内で下から）", " (industry percentile)") : ""} </dt>
                      <dd className="inline figures">{v === null ? reasonText("uncomputed", t) : `${v.toLocaleString("ja-JP", { maximumFractionDigits: rule.of === "industry" ? 0 : 2 })}${rule.of === "industry" ? "%" : ""}`}</dd>
                    </div>
                  );
                })}
              </dl>
            </li>
          ))}
        </ul>
        {shown < sorted.length && (
          <button type="button" onClick={() => setShown(shown + PAGE)} className="mt-4 min-h-11 w-full rounded-full glass-button text-sm hover:border-foreground">
            {t(`さらに表示（残り ${(sorted.length - shown).toLocaleString("ja-JP")} 社）`, `Show more (${(sorted.length - shown).toLocaleString("ja-JP")} left)`)}
          </button>
        )}
        {sorted.length > 0 && (
          <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {(["xlsx", "csv", "json"] as const).map((format) => (
              <button key={format} type="button" onClick={() => saveTable(`screening-${index.asOf}`, format, screeningTable(sorted, visible, names, index.asOf, l))} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-foreground hover:border-foreground">
                {format === "xlsx" ? t("Excelでダウンロード", "Download as Excel") : t(`${format.toUpperCase()}でダウンロード`, `Download as ${format.toUpperCase()}`)}
              </button>
            ))}
            <SaveToNotebook make={() => ({
              kind: "view", title: t(`財務で探す：${summary(c, names, l)}`, `Screener: ${summary(c, names, l)}`), href: `/screening/${encodeView({ c, sort, direction })}`,
              detail: [t(`${sorted.length.toLocaleString("ja-JP")}社。${fields[sort].label}の${direction === "desc" ? "大きい順" : "小さい順"}に`, `${sorted.length} companies, by ${fields[sort].label}, ${direction === "desc" ? "largest" : "smallest"} first`), ...sorted.slice(0, 10).map((r) => `${displayCompanyName(company(r.id, r.name))} ${figure(r, sort, l)}`)].join("\n"),
              source: t(`各社の最新の有価証券報告書（EDINET）、${index.asOf}時点の掲載`, `Latest annual securities reports (EDINET), as listed on ${index.asOf}`),
            })} />
            <a href={`/notebook/${encodeNotebook({ name: "", companies: sorted.slice(0, NOTEBOOK_LIMITS.companies).map((r) => r.id), fields: visible.slice(0, NOTEBOOK_LIMITS.fields), formulas: [] })}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-foreground hover:border-foreground">
              {t(`上から${Math.min(sorted.length, NOTEBOOK_LIMITS.companies)}社を分析ノートで開く`, `Open the first ${Math.min(sorted.length, NOTEBOOK_LIMITS.companies)} in an analysis notebook`)}
            </a>
            {sorted.length > CSV_MAX_ROWS
              ? t(`いまの並びの上から${CSV_MAX_ROWS}社と、表示中の数値。`, `The first ${CSV_MAX_ROWS} companies in this order, with the figures shown.`)
              : t(`${sorted.length}社と、表示中の数値。`, `${sorted.length} companies, with the figures shown.`)}
          </p>
        )}
        {sorted.some((r) => valueOf(r, sort) !== null) && <FigureImage name={`screening-${index.asOf}`} make={picture} />}
        <p className="mt-6 text-xs leading-6 text-muted-foreground">
          {t(
            `数値は各社の有価証券報告書の最新期（${index.asOf} 時点の掲載データ）。計算値: 純利益率＝純利益 ÷ 売上高、海外売上高比率＝国内以外の地域の売上 ÷ 地域別の売上の合計、5期の売上高の伸び＝最新期の売上高 ÷ 5期前の売上高、営業利益率＝営業利益 ÷ 売上高、自己資本比率＝純資産 ÷ 総資産（いずれも最新期）。連続増収＝最新期から数えて、会計基準・売上高の行の名前・集計範囲が同じまま前の期を上回った期の数（基準が変わった所で数え終えます）。平均年間給与は提出会社のもので、連結ではありません。${visible.filter(isMore).map((f) => `${fields[f].short}＝${fields[f].formula}。`).join("")}銀行・保険・証券などの経常収益や保険料等収入は、売上高とは別の収益なので、売上高の条件や並べ替えには使わず、その名前で示します。並びは数値の順で、良し悪しではありません。`,
            `Figures are from each company's latest annual securities report (as listed on this site on ${index.asOf}). Computed figures: net profit margin = net income ÷ revenue; overseas sales ratio = revenue from regions other than Japan ÷ total revenue by region; five-year revenue growth = latest year's revenue ÷ revenue at the start of the five years; operating margin = operating income ÷ revenue; equity ratio = net assets ÷ total assets (all for the latest year). Growth streak = the number of years, counted back from the latest, in which revenue exceeded the year before on the same accounting standard, revenue line and scope (the count stops where the basis changes). Average annual salary is for the filing company, not the group. ${visible.filter(isMore).map((f) => `${fields[f].short} = ${fields[f].formula}. `).join("")}The ordinary revenue, insurance premiums and similar income of banks, insurers and securities firms are a different kind of income from sales, so they are shown under their own names and not used in revenue conditions or sorting. The order is by the figure; it is not a judgment of better or worse.`,
          )}
          {" "}<Link href="/data-quality/metrics" className="underline underline-offset-2 hover:text-foreground">{t("すべての数値の定義", "All definitions")}</Link>
        </p>
      </section>
    </div>
  );
}
