"use client";

// A Client Component: the reader's conditions are applied in the browser to the build-time index (JCE-060); nothing
// about what they look for is sent anywhere.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLocalStore } from "@/hooks/use-local-store";
import {
  applyConditions,
  coverage,
  decodeView,
  EMPTY_CONDITIONS,
  encodeView,
  FIELD_IDS,
  FIELDS,
  MAX_RULES,
  REVENUE_BANDS,
  SAVED_CONDITIONS_LIMITS,
  sortRows,
    type Conditions,
  type FieldId,
  type Rule,
  type ScreeningIndex,
  type ScreeningRow,
  type SortDirection,
} from "@/lib/screening";
import { PREMIUM_FEATURES_OPEN, usePlan } from "@/lib/plan";
import { savedScreeningsStore } from "@/lib/storage/stores";
import { REGIONAL_ABSENCE } from "@/lib/regional-absence";
import { formatYen } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

const PREFECTURES = ["北海道","青森県","岩手県","宮城県","秋田県","山形県","福島県","茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県","新潟県","富山県","石川県","福井県","山梨県","長野県","岐阜県","静岡県","愛知県","三重県","滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県","鳥取県","島根県","岡山県","広島県","山口県","徳島県","香川県","愛媛県","高知県","福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県","沖縄県"];

const STEPS = {
  growthMin: [{ v: 1, label: "減っていない（1.0倍以上）" }, { v: 1.2, label: "1.2倍以上" }, { v: 1.5, label: "1.5倍以上" }, { v: 2, label: "2倍以上" }],
  marginMin: [{ v: 0, label: "黒字（0%以上）" }, { v: 5, label: "5%以上" }, { v: 10, label: "10%以上" }, { v: 20, label: "20%以上" }],
  overseasMin: [{ v: 10, label: "10%以上" }, { v: 30, label: "30%以上" }, { v: 50, label: "50%以上" }, { v: 70, label: "70%以上" }],
  employeesMin: [{ v: 100, label: "100人以上" }, { v: 1000, label: "1,000人以上" }, { v: 5000, label: "5,000人以上" }, { v: 10000, label: "1万人以上" }],
} as const;

const PAGE = 50;
const select = "min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const DEFAULT_COLUMNS: FieldId[] = ["revenue", "growth5y", "netMargin", "overseas", "employees"];

const ruleText = (rule: Rule) =>
  `${FIELDS[rule.field].short}${(rule.value / FIELDS[rule.field].scale).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}${FIELDS[rule.field].unit}${rule.op === "gte" ? "以上" : "以下"}${rule.not ? "を除く" : ""}`;

/** A figure as the row prints it; 「データなし」 stays a word, never a zero or a dash that could read as one. */
function figure(row: ScreeningRow, field: FieldId): string {
  const value = row[field];
  if (value === null) return field === "overseas" && row.overseasAbsence ? REGIONAL_ABSENCE[row.overseasAbsence].short : "データなし";
  if (field === "revenue" || field === "operatingCashFlow" || field === "salary") return formatYen(value);
  if (field === "growth5y") return `${value.toFixed(2)}倍`;
  if (field === "employees") return `${value.toLocaleString("ja-JP")}人`;
  if (field === "growthStreak") return value === 0 ? "なし" : `${value}期`;
  return `${value}%`;
}

function summary(c: Conditions, names: Map<string, string>): string {
  const parts = [
    ...c.industries.map((id) => names.get(id) ?? id),
    c.prefecture,
    REVENUE_BANDS.find((b) => b.id === c.revenueBand)?.name,
    c.growthMin !== null ? `伸び${c.growthMin}倍以上` : null,
    c.marginMin !== null ? `純利益率${c.marginMin}%以上` : null,
    c.overseasMin !== null ? `海外${c.overseasMin}%以上` : null,
    c.employeesMin !== null ? `${c.employeesMin.toLocaleString("ja-JP")}人以上` : null,
    c.rules?.length ? c.rules.map(ruleText).join(c.join === "any" ? " または " : "・") : null,
  ].filter(Boolean);
  return parts.join("・") || "条件なし";
}

export function ScreeningTool() {
  const [index, setIndex] = useState<ScreeningIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [c, setC] = useState<Conditions>(EMPTY_CONDITIONS);
  const [sort, setSort] = useState<FieldId>("revenue");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [columns, setColumns] = useState<FieldId[]>(DEFAULT_COLUMNS);
  const [draft, setDraft] = useState<{ field: FieldId; op: Rule["op"]; text: string }>({ field: "operatingMargin", op: "gte", text: "" });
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
          setIndex(loaded);
        },
        () => setFailed(true),
      );
  }, []);

  const names = useMemo(() => new Map((index?.industries ?? []).map((i) => [i.id, i.name])), [index]);
  const result = useMemo(() => (index ? applyConditions(index.rows, c) : null), [index, c]);
  const sorted = useMemo(() => (result ? sortRows(result.matches, sort, direction) : []), [result, sort, direction]);
  const counts = useMemo(() => (index ? coverage(index.rows) : null), [index]);

  const set = <K extends keyof Conditions>(key: K, value: Conditions[K]) => {
    setC((prev) => ({ ...prev, [key]: value }));
    setShown(PAGE);
    setShared(null);
  };
  const rules = c.rules ?? [];
  // A figure the reader filters or sorts by is always shown, so each row carries why it is here (a shared link included).
  const pinned = new Set<FieldId>([sort, ...rules.map((rule) => rule.field)]);
  const visible = FIELD_IDS.filter((f) => pinned.has(f) || columns.includes(f));
  const draftValue = draft.text.trim() === "" ? Number.NaN : Number(draft.text.normalize("NFKC").replaceAll(",", ""));
  const addRule = () => {
    if (!Number.isFinite(draftValue) || rules.length >= MAX_RULES) return;
    set("rules", [...rules, { field: draft.field, op: draft.op, value: draftValue * FIELDS[draft.field].scale }]);
    setDraft({ ...draft, text: "" });
  };
  const share = async () => {
    const hash = encodeView({ c, sort, direction });
    window.history.replaceState(null, "", hash);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared("リンクをコピーしました");
    } catch {
      setShared("アドレスバーのURLをコピーしてください"); // no clipboard permission: the address bar already holds the link
    }
  };
  const numberSelect = (key: "growthMin" | "marginMin" | "overseasMin" | "employeesMin", label: string) => (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <select className={cn(select, "mt-1")} value={c[key] ?? ""} onChange={(e) => set(key, e.target.value === "" ? null : Number(e.target.value))}>
        <option value="">指定しない</option>
        {STEPS[key].map((s) => (
          <option key={s.v} value={s.v}>{s.label}</option>
        ))}
      </select>
    </label>
  );

  if (failed) return <p className="text-sm text-muted-foreground">データを読み込めませんでした。通信状態を確かめて、もう一度開いてください。</p>;
  if (!index || !result || !counts) return <p className="text-sm text-muted-foreground">読み込んでいます…</p>;

  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <section aria-label="条件" className="space-y-5">
        <fieldset>
          <legend className="text-sm font-medium">業界（いくつでも）</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {index.industries.map((i) => {
              const on = c.industries.includes(i.id);
              return (
                <button
                  key={i.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("industries", on ? c.industries.filter((x) => x !== i.id) : [...c.industries, i.id])}
                  className={cn("min-h-9 rounded-full border px-3 text-xs", on ? "border-navy bg-navy text-white" : "border-border hover:border-foreground")}
                >
                  {i.name}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">選んだ業界に関係する企業を表示します（主業種が別の企業も含みます）。各社の行に、関係する業界をすべて併記しています。</p>
        </fieldset>
        <label className="block text-sm">
          <span className="font-medium">本社の都道府県</span>
          <select className={cn(select, "mt-1")} value={c.prefecture ?? ""} onChange={(e) => set("prefecture", e.target.value || null)}>
            <option value="">指定しない</option>
            {PREFECTURES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">売上高の規模（最新期）</span>
          <select className={cn(select, "mt-1")} value={c.revenueBand ?? ""} onChange={(e) => set("revenueBand", e.target.value || null)}>
            <option value="">指定しない</option>
            {REVENUE_BANDS.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </label>
        {numberSelect("growthMin", "5期の売上高の伸び")}
        {numberSelect("marginMin", "純利益率")}
        {numberSelect("overseasMin", "海外売上高比率")}
        {numberSelect("employeesMin", "従業員数（連結）")}
        <fieldset className="rounded-md border border-border p-3">
          <legend className="px-1 text-sm font-medium">数値を自分で決める</legend>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); addRule(); }}>
            <select aria-label="指標" className={select} value={draft.field} onChange={(e) => setDraft({ ...draft, field: e.target.value as FieldId })}>
              {FIELD_IDS.map((f) => (
                <option key={f} value={f}>{FIELDS[f].label}（{counts[f].toLocaleString("ja-JP")}社）</option>
              ))}
            </select>
            <div className="flex gap-2">
              <label className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
                <span className="sr-only">数値</span>
                <input inputMode="text" className={cn(select, "min-w-0")} value={draft.text} placeholder="例: 10" onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
                <span className="shrink-0">{FIELDS[draft.field].unit}</span>
              </label>
              <select aria-label="以上か以下か" className={cn(select, "w-24 shrink-0")} value={draft.op} onChange={(e) => setDraft({ ...draft, op: e.target.value as Rule["op"] })}>
                <option value="gte">以上</option>
                <option value="lte">以下</option>
              </select>
            </div>
            <button type="submit" disabled={!Number.isFinite(draftValue) || rules.length >= MAX_RULES} className="min-h-11 w-full rounded-full border border-border text-sm hover:border-foreground disabled:opacity-50">
              条件に加える
            </button>
          </form>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">（ ）内は数値がある会社の数。マイナスは「-5」のように入れます。{rules.length >= MAX_RULES ? `条件は${MAX_RULES}件までです。` : ""}</p>
          {rules.length > 0 && (
            <>
              {rules.length > 1 && (
                <div className="mt-3 flex gap-2" role="group" aria-label="条件のつなぎ方">
                  {(["all", "any"] as const).map((j) => (
                    <button key={j} type="button" aria-pressed={(c.join ?? "all") === j} onClick={() => set("join", j)} className={cn("min-h-11 flex-1 rounded-full border px-3 text-xs", (c.join ?? "all") === j ? "border-navy bg-navy text-white" : "border-border hover:border-foreground")}>
                      {j === "all" ? "すべて満たす" : "どれか満たす"}
                    </button>
                  ))}
                </div>
              )}
              <ul className="mt-3 space-y-2">
                {rules.map((rule, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="min-w-0 flex-1">{ruleText(rule)}</span>
                    <button type="button" aria-pressed={!!rule.not} onClick={() => set("rules", rules.map((x, j) => (j === i ? { ...x, not: !x.not } : x)))} className={cn("min-h-11 rounded-full border px-3 text-xs", rule.not ? "border-navy bg-navy text-white" : "border-border hover:border-foreground")}>
                      除く
                    </button>
                    <button type="button" onClick={() => set("rules", rules.filter((_, j) => j !== i))} aria-label={`「${ruleText(rule)}」を削除`} className="min-h-11 px-2 text-xs text-muted-foreground hover:text-foreground">
                      削除
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setC(EMPTY_CONDITIONS); setShown(PAGE); }} className="min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground">
            条件をクリア
          </button>
          <button
            type="button"
            disabled={saved.length >= savedLimit}
            onClick={() => savedScreeningsStore.set([{ name: summary(c, names), conditions: c }, ...saved].slice(0, savedLimit))}
            className="min-h-11 rounded-full bg-navy px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            この条件を保存
          </button>
          <button type="button" onClick={share} className="min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground">
            条件のリンクをコピー
          </button>
          <p role="status" className="w-full text-xs text-muted-foreground">{shared}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">保存した条件（この端末だけ・{saved.length}/{savedLimit}{savedLimit === SAVED_CONDITIONS_LIMITS.free ? `・プレミアムプランでは${SAVED_CONDITIONS_LIMITS.premium}件まで` : ""}）</p>
          <ul className="mt-1 space-y-1">
            {saved.map((s, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <button type="button" className="flex-1 truncate text-left underline-offset-2 hover:underline" onClick={() => { setC(s.conditions); setShown(PAGE); }}>
                  {s.name}
                </button>
                <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => savedScreeningsStore.set(saved.filter((_, j) => j !== i))} aria-label={`「${s.name}」を削除`}>
                  削除
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="結果" aria-live="polite">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
          <p className="text-sm">
            <span className="font-serif text-2xl font-semibold figures">{sorted.length.toLocaleString("ja-JP")}</span> 社が当てはまります
          </p>
          <div className="flex gap-2">
            <label className="text-sm">
              <span className="sr-only">並べ替え</span>
              <select className={select} value={sort} onChange={(e) => setSort(e.target.value as FieldId)}>
                {FIELD_IDS.map((f) => (
                  <option key={f} value={f}>{FIELDS[f].short}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="sr-only">並べる向き</span>
              <select className={select} value={direction} onChange={(e) => setDirection(e.target.value as SortDirection)}>
                <option value="desc">大きい順</option>
                <option value="asc">小さい順</option>
              </select>
            </label>
          </div>
        </div>
        {result.withoutData > 0 && (
          <details className="border-b border-border py-2 text-xs leading-6 text-muted-foreground">
            <summary className="cursor-pointer">条件の数値がない {result.withoutData.toLocaleString("ja-JP")} 社は、当てはまるかどうかを判定できないため除いています</summary>
            <ul className="mt-1 list-disc pl-5">
              {FIELD_IDS.filter((f) => result.missing[f]).map((f) => (
                <li key={f}>{FIELDS[f].short} {result.missing[f]!.toLocaleString("ja-JP")}社：{FIELDS[f].missing}</li>
              ))}
            </ul>
          </details>
        )}
        <details className="border-b border-border py-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground">表示する数値を選ぶ（{visible.length}）</summary>
          <div className="mt-2 flex flex-wrap gap-1.5 pb-2">
            {FIELD_IDS.map((f) => {
              const on = visible.includes(f);
              return (
                <button key={f} type="button" aria-pressed={on} disabled={pinned.has(f)} onClick={() => setColumns(on ? columns.filter((x) => x !== f) : [...columns, f])} className={cn("min-h-11 rounded-full border px-3", on ? "border-navy bg-navy text-white" : "border-border hover:border-foreground")}>
                  {FIELDS[f].short}
                </button>
              );
            })}
          </div>
          <p className="pb-1 leading-5 text-muted-foreground">条件と並べ替えに使っている数値は、いつも表示します。</p>
        </details>
        <ul className="divide-y divide-border">
          {sorted.slice(0, shown).map((r) => (
            <li key={r.id} className="py-3">
              <Link href={`/companies/${r.id}`} className="font-medium underline-offset-2 hover:underline">{r.name}</Link>
              <p className="text-xs text-muted-foreground">
                {r.industries.length > 0
                  ? r.industries.map((id, i) => (
                      <span key={id}>
                        {i > 0 && "・"}
                        {c.industries.includes(id) ? <span className="font-semibold text-foreground">{names.get(id) ?? id}</span> : (names.get(id) ?? id)}
                      </span>
                    ))
                  : "—"}
                ・{r.prefecture ?? "本社所在地なし"}{r.fiscalYear ? `・${r.fiscalYear}` : ""}
              </p>
              <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-5">
                {visible.map((f) => (
                  <div key={f}>
                    <dt className="inline text-muted-foreground">{f === "revenue" ? (r.topLine ?? FIELDS[f].short) : FIELDS[f].short} </dt>
                    <dd className="inline figures">{figure(r, f)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        {shown < sorted.length && (
          <button type="button" onClick={() => setShown(shown + PAGE)} className="mt-4 min-h-11 w-full rounded-full border border-border text-sm hover:border-foreground">
            さらに表示（残り {(sorted.length - shown).toLocaleString("ja-JP")} 社）
          </button>
        )}
        <p className="mt-6 text-xs leading-6 text-muted-foreground">
          数値は各社の有価証券報告書の最新期（{index.asOf} 時点の掲載データ）。計算値: 純利益率＝純利益 ÷ 売上高、海外売上高比率＝国内以外の地域の売上 ÷ 地域別の売上の合計、5期の売上高の伸び＝最新期の売上高 ÷ 5期前の売上高、営業利益率＝営業利益 ÷ 売上高、自己資本比率＝純資産 ÷ 総資産（いずれも最新期）。連続増収＝最新期から数えて、会計基準・売上高の行の名前・集計範囲が同じまま前の期を上回った期の数（基準が変わった所で数え終えます）。平均年間給与は提出会社のもので、連結ではありません。銀行・保険・証券などの経常収益や保険料等収入は、売上高とは別の収益なので、売上高の条件や並べ替えには使わず、その名前で示します。並びは数値の順で、良し悪しではありません。
        </p>
      </section>
    </div>
  );
}
