"use client";

// A Client Component: the companies come from the address (?ids=…) and the reader's picks, both only in the browser,
// and the plan that allows a third company is known only here (JCE-043/061).

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PremiumGate } from "@/components/company/premium-gate";
import { barShares, COMPARE_LIMITS, compareHref, compareShardOf, parseIds, type CompareLightIndex, type CompareRow, type CompareShard } from "@/lib/compare";
import { PREMIUM_FEATURES_OPEN, usePlan } from "@/lib/plan";
import { formatYen } from "@/lib/utils/format";

type Metric = {
  key: "revenue" | "netIncome" | "netMargin" | "growth5y" | "employees" | "overseas";
  label: string;
  /** Shown under the label: the filing's own line, or the formula of a computed figure. */
  note: (rows: CompareRow[]) => string;
  format: (v: number) => string;
};

const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => v !== null))].join("／");

const METRICS: Metric[] = [
  { key: "revenue", label: "売上高", note: (rows) => distinct(rows.map((r) => r.revenueLabel)) || "印字どおり", format: formatYen },
  { key: "netIncome", label: "純利益", note: (rows) => distinct(rows.map((r) => r.netIncomeLabel)) || "印字どおり", format: formatYen },
  { key: "netMargin", label: "純利益率", note: () => "計算値", format: (v) => `${v}%` },
  { key: "growth5y", label: "5期の売上高の伸び", note: () => "計算値", format: (v) => `${v.toFixed(2)}倍` },
  { key: "employees", label: "従業員数（連結）", note: () => "印字どおり", format: (v) => `${v.toLocaleString("ja-JP")}人` },
  { key: "overseas", label: "海外売上高比率", note: () => "計算値", format: (v) => `${v}%` },
];

/**
 * A figure with its unit as a separate inline block, so a narrow phone column wraps between the
 * number and the unit (50兆6,850／億円) instead of inside the unit (50兆6,850億／円) as break-all did.
 */
function FigureText({ text }: { text: string }) {
  const match = text.match(/^(.*?)(億円|万円|円|人|倍|%)$/);
  if (!match) return <>{text}</>;
  return (
    <>
      <span className="inline-block">{match[1]}</span>
      <span className="inline-block">{match[2]}</span>
    </>
  );
}

/** The computed figures' formulas, stated once under the table instead of inside every row heading (JCE-149). */
const METRIC_DEFINITIONS =
  "計算値の定義：純利益率＝純利益 ÷ 売上高（同じ期）。5期の売上高の伸び＝最新期の売上高 ÷ 5期前の売上高。海外売上高比率＝国内以外の地域の売上 ÷ 地域別の売上の合計。";

export function CompareTool() {
  const [light, setLight] = useState<CompareLightIndex | null>(null);
  const [shards, setShards] = useState<Map<number, CompareRow[]>>(new Map());
  const loadingShards = useRef(new Set<number>());
  const [failed, setFailed] = useState(false);
  const [ids, setIds] = useState<string[] | null>(null);
  const [query, setQuery] = useState("");
  const plan = usePlan();
  const limit = plan || PREMIUM_FEATURES_OPEN ? COMPARE_LIMITS.premium : COMPARE_LIMITS.free;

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
  // at most three — and each is kept for the rest of the visit, so adding a company from an already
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
  const held = chosen.length - shown.length;

  const update = (next: string[]) => {
    setIds(next);
    setQuery("");
    window.history.replaceState(window.history.state, "", compareHref(next));
  };

  const matches = useMemo(() => {
    const q = query.trim();
    if (!light || q === "") return [];
    return light.rows.filter((r) => !(ids ?? []).includes(r.id) && r.name.includes(q)).slice(0, 8);
  }, [light, query, ids]);

  // Same-industry companies of the first pick, largest revenue first: a starting point, not a recommendation.
  const peers = useMemo(() => {
    const first = chosen[0];
    if (!light || !first?.industry) return [];
    return light.rows
      .filter((r) => r.industry === first.industry && !chosen.some((c) => c.id === r.id) && r.revenue !== null)
      .sort((a, b) => b.revenue! - a.revenue!)
      .slice(0, 4);
  }, [light, chosen]);

  if (failed) return <p className="text-sm text-muted-foreground">データを読み込めませんでした。通信状態を確かめて、もう一度開いてください。</p>;
  if (!light || ids === null) return <p className="text-sm text-muted-foreground">読み込んでいます…</p>;

  // The chips name every picked company from the light index at once — a pick never waits on its shard.
  const lightById = new Map(light.rows.map((r) => [r.id, r]));
  const picks = (ids ?? []).map((id) => ({ id, name: byId.get(id)?.name ?? lightById.get(id)?.name ?? id }));
  const canAdd = picks.length < COMPARE_LIMITS.premium;

  return (
    <div className="space-y-8">
      <section aria-label="見比べる企業" className="space-y-3">
        <ul className="flex flex-wrap gap-2">
          {picks.map((r) => (
            <li key={r.id} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border pl-4 pr-1 text-sm">
              {r.name}
              <button type="button" onClick={() => update(picks.filter((c) => c.id !== r.id).map((c) => c.id))} className="inline-flex size-9 items-center justify-center rounded-full hover:bg-muted" aria-label={`${r.name}を外す`}>
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {canAdd && (
          <div className="max-w-md">
            <label className="block text-sm">
              <span className="font-medium">企業を追加（{picks.length}/{COMPARE_LIMITS.premium}社）</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="企業名で探す"
                className="mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
              />
            </label>
            {matches.length > 0 && (
              <ul className="mt-1 divide-y divide-border rounded-md border border-border">
                {matches.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => update([...picks.map((c) => c.id), r.id])} className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm hover:bg-muted">
                      {r.name}
                      <span className="text-xs text-muted-foreground">{r.industry ?? ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {peers.length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs text-muted-foreground">同じ業界（{chosen[0]!.industry}）から：</span>
                {peers.map((r) => (
                  <button key={r.id} type="button" onClick={() => update([...picks.map((c) => c.id), r.id])} className="min-h-9 rounded-full border border-border px-3 text-xs hover:border-foreground">
                    ＋ {r.name}
                  </button>
                ))}
              </p>
            )}
          </div>
        )}
      </section>

      {!ready ? (
        <p className="text-sm text-muted-foreground">読み込んでいます…</p>
      ) : shown.length < 2 ? (
        <p className="text-sm leading-7 text-muted-foreground">
          {shown.length === 0 ? "見比べる企業を2社以上選んでください。" : "もう1社選ぶと、横に並べて見比べられます。"}
          企業のページの「見比べる」からも追加できます。
        </p>
      ) : (
        <section aria-label="見比べ" className="rounded-2xl border border-border bg-card px-4 py-2 md:px-8">
          {/* Apple-style comparison (operator direction 2026-12-06): company columns stay pinned at the top,
              each figure is one centred section with the value large and a bar under it, so the eye compares
              across a row instead of reading a table. */}
          <div
            className="sticky top-16 z-10 grid gap-3 border-b border-border bg-card py-4"
            style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
          >
            {shown.map((r) => (
              <div key={r.id} className="text-center">
                <Link href={`/companies/${r.id}`} className="text-base font-bold underline-offset-2 hover:underline md:text-lg">
                  {r.name}
                </Link>
                <span className="mt-0.5 block text-xs break-keep text-muted-foreground">
                  <span className="block sm:inline">{r.industry ?? "—"}</span>
                  <span className="hidden sm:inline">・</span>
                  <span className="block sm:inline">{r.fiscalYear ?? "決算期なし"}</span>
                </span>
              </div>
            ))}
          </div>
          {METRICS.map((m) => {
            const values = shown.map((r) => r[m.key]);
            const shares = barShares(values);
            return (
              <div key={m.key} className="border-b border-border py-5 last:border-b-0">
                <p className="text-center text-xs font-bold text-muted-foreground">
                  {m.label}
                  <span className="ml-2 font-normal">{m.note(shown)}</span>
                </p>
                <div className="mt-2 grid gap-3" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
                  {values.map((v, i) => (
                    <div key={shown[i]!.id} className="grid content-start gap-1.5 text-center">
                      {v === null ? (
                        <span className="text-sm text-muted-foreground">データなし</span>
                      ) : (
                        <>
                          <span className="figures text-lg leading-snug font-bold break-keep sm:text-xl md:text-2xl">
                            <FigureText text={m.format(v)} />
                          </span>
                          {m.key === "growth5y" && shown[i]!.growthFrom && <span className="text-xs text-muted-foreground">{shown[i]!.growthFrom}から</span>}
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
          <p className="py-4 text-xs leading-6 text-muted-foreground">{METRIC_DEFINITIONS}</p>
        </section>
      )}

      {held > 0 && (
        <PremiumGate
          title={`${COMPARE_LIMITS.premium}社目の見比べ`}
          teaser={`無料では${COMPARE_LIMITS.free}社まで並べられます。プレミアムプランでは${COMPARE_LIMITS.premium}社を一度に並べられます（いま選んでいる${chosen.length}社目：${chosen.slice(limit).map((r) => r.name).join("・")}）。`}
          returnAnchor="compare"
        >
          {null}
        </PremiumGate>
      )}

      {shown.length > 0 && (
        <section aria-label="出典" className="text-xs leading-6 text-muted-foreground">
          <p className="font-medium text-foreground">出典（決算期）</p>
          <ul className="mt-1">
            {shown.map((r) => (
              <li key={r.id}>
                {r.name}：
                {r.source ? (
                  <a href={r.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                    {r.source.title}
                  </a>
                ) : (
                  "出典なし"
                )}
                {r.fiscalYear ? `（${r.fiscalYear}）` : ""}
              </li>
            ))}
          </ul>
          <p className="mt-2">
            数値は各社の最新期の有価証券報告書に印字された値と、そこから計算した値です（{light.asOf} 時点の掲載データ）。決算期・会計基準・連結の範囲が会社ごとに異なることがあります。
          </p>
        </section>
      )}
    </div>
  );
}
