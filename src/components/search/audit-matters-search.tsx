"use client";

// A Client Component: the titles are filtered in the reader's browser (JCE-415), so what they look for is never sent.

import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import { loadAuditMatters } from "@/components/engagement/load";
import { useEnglish } from "@/hooks/use-english";
import { matchMatters, type AuditMattersData } from "@/lib/audit-matters";
import { formatDateJa } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

const PAGE = 20;
const control = "min-h-11 rounded-lg border border-border bg-background px-3 text-base sm:text-sm";

export function AuditMattersSearch({ industries, words, named }: { industries: { id: string; name: string }[]; words: { word: string; companies: number }[]; named: number }) {
  const { t, f, company, label } = useEnglish();
  const [data, setData] = useState<AuditMattersData["companies"] | "failed" | null>(null);
  const [query, setQuery] = useState("");
  const [industry, setIndustry] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const deferred = useDeferredValue(query);
  useEffect(() => {
    loadAuditMatters().then((d) => setData(d.companies), () => setData("failed"));
  }, []);

  const hits = Array.isArray(data) ? matchMatters(data, deferred, industry) : null;
  const look = (text: string) => { setQuery(text); setShown(PAGE); };

  return (
    <div>
      <input type="search" value={query} onChange={(e) => look(e.target.value)} aria-label={t("表題の中の言葉", "Words in a title")} placeholder={t("例: のれん 評価", "e.g. のれん 評価")} className={cn(control, "w-full")} />
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("よく出る言葉と会社数", "Common words, with the number of companies")}>
        {words.map((w) => (
          <button key={w.word} type="button" aria-pressed={query === w.word} onClick={() => look(query === w.word ? "" : w.word)} className={cn("min-h-11 rounded-full border px-3 text-xs", query === w.word ? "border-navy bg-navy text-white" : "border-border hover:border-foreground")}>
            {w.word} <span className="tabular-nums opacity-80">{w.companies.toLocaleString("ja-JP")}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("数字は、その言葉が表題にある会社の数です。1社が複数の言葉に入ることがあります。", "The number is how many companies have the word in a title. One company can count under several words.")}</p>
      <label className="mt-4 block text-sm">
        <span className="text-xs text-muted-foreground">{t("主な業界", "Main industry")}</span>
        <select value={industry ?? ""} onChange={(e) => { setIndustry(e.target.value || null); setShown(PAGE); }} className={cn(control, "mt-1 block w-full sm:w-72")}>
          <option value="">{t("すべて", "All")}</option>
          {industries.map((i) => <option key={i.id} value={i.id}>{label(i.name)}</option>)}
        </select>
      </label>

      <p aria-live="polite" className="mt-6 border-t border-border pt-4 text-sm">
        {data === null && t(`${named.toLocaleString("ja-JP")}社の表題を読み込んでいます…`, `Loading titles of ${named.toLocaleString("en-US")} companies…`)}
        {data === "failed" && t("読み込めませんでした。通信状態を確かめて、もう一度開いてください。", "Could not load. Check your connection and open the page again.")}
        {hits && (hits.length === 0 ? t("この言葉が表題にある会社は見つかりませんでした。", "No company has these words in a title.") : t(`${hits.length.toLocaleString("ja-JP")}社。証券コード順です。`, `${hits.length.toLocaleString("en-US")} companies, in order of securities code.`))}
      </p>
      {hits && hits.length > 0 && (
        <>
          <ul className="mt-2 divide-y divide-border">
            {hits.slice(0, shown).map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <Link href={`/companies/${c.id}#governance`} className="link-ink inline-flex min-h-11 items-center font-medium">{company(c.id, c.name)}</Link>
                  <span className="text-xs text-muted-foreground">{f(formatDateJa(c.periodEnd))}{t("期末", " year-end")}</span>
                </div>
                <ul lang="ja" className="list-disc pl-5 text-sm leading-6">{c.titles.map((x) => <li key={x}>{x}</li>)}</ul>
              </li>
            ))}
          </ul>
          {hits.length > shown && (
            <button type="button" onClick={() => setShown(shown + PAGE)} className="mt-2 min-h-11 w-full rounded-full border border-border text-sm hover:border-foreground">
              {t(`さらに表示（残り${(hits.length - shown).toLocaleString("ja-JP")}社）`, `Show more (${(hits.length - shown).toLocaleString("en-US")} left)`)}
            </button>
          )}
        </>
      )}
    </div>
  );
}
