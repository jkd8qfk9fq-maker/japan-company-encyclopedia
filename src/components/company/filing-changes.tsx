"use client";

// A Client Component: up to a few hundred KB per company, read only when the reader asks (JCE-376).

import { useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import { FILING_SECTIONS, loadChanges, type FilingChanges as Changes, type FilingSection } from "@/lib/filing-search";
import { formatDateJa } from "@/lib/utils/format";

const ORDER: FilingSection[] = ["risks", "issues", "business", "analysis", "research", "contracts"];
const pdf = (id: string) => `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${id}.pdf`;

/** The part of two wordings between their common beginning and end: what to mark, without claiming more. */
function differing(a: string, b: string): { start: number; endA: number; endB: number } {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, endA: a.length - end, endB: b.length - end };
}

const Marked = ({ text, from, to }: { text: string; from: number; to: number }) => (
  <>{text.slice(0, from)}{to > from && <mark className="bg-accent text-inherit">{text.slice(from, to)}</mark>}{text.slice(to)}</>
);

export function FilingChanges({ companyId }: { companyId: string }) {
  const { t, f } = useEnglish();
  const [state, setState] = useState<"idle" | "loading" | "failed" | "none">("idle");
  const [data, setData] = useState<Changes | null>(null);
  const open = () => {
    setState("loading");
    loadChanges(companyId).then((x) => { setData(x); setState(x ? "idle" : "none"); }, () => setState("failed"));
  };
  if (!data) {
    return (
      <div className="mt-5 print:hidden">
        {state !== "none" && (
          <button type="button" onClick={open} disabled={state === "loading"} className="min-h-11 rounded-full border border-border px-5 py-2 text-sm hover:border-foreground">
            {state === "loading" ? t("読み込んでいます…", "Loading…") : t("前年の有報から変わった文を見る", "See what changed from last year’s report")}
          </button>
        )}
        <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">
          {state === "failed" && t("読み込めませんでした。もう一度お試しください。", "Could not load. Please try again.")}
          {state === "none" && t("比べられる前年の有価証券報告書が、このサイトにはまだありません。", "This site does not yet have a report from the year before to compare with.")}
        </p>
      </div>
    );
  }
  const period = (iso: string) => f(formatDateJa(iso));
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="font-serif text-lg font-semibold">{t("前年の有報から変わった文", "What changed from last year’s report")}</h3>
      <p className="mt-2 text-xs leading-6 text-muted-foreground">
        {t("比べた書類：", "Compared: ")}
        <a href={pdf(data.before.pdf)} target="_blank" rel="noopener noreferrer" className="link-ink">{t(`${period(data.before.periodEnd)}期末（${data.before.pdf}）`, `year ended ${period(data.before.periodEnd)} (${data.before.pdf})`)}</a>
        {t(" と ", " and ")}
        <a href={pdf(data.after.pdf)} target="_blank" rel="noopener noreferrer" className="link-ink">{t(`${period(data.after.periodEnd)}期末（${data.after.pdf}）`, `year ended ${period(data.after.periodEnd)} (${data.after.pdf})`)}</a>
        {t("。段落ごとに機械で比べ、数字と日付だけが違う段落は同じと数えています。表は比べていません。変化の良し悪しや重要さを示すものではありません。出典はEDINETで、比較は日本企業百科事典によるものです。", ". Paragraphs are compared by program; those that differ only in figures or dates count as the same. Tables are not compared. This says nothing about whether a change is good, bad or important. Source: EDINET; comparison by 日本企業百科事典. The text is in Japanese, as filed.")}
      </p>
      {ORDER.filter((s) => data.sections[s]).map((s) => {
        const { same, added, removed, rewritten } = data.sections[s]!;
        const changed = added.length + removed.length + rewritten.length;
        return (
          <details key={s} className="border-b border-border">
            <summary className="flex min-h-11 cursor-pointer flex-wrap items-baseline justify-between gap-x-4 py-3 text-sm">
              <span className="font-medium">{t(FILING_SECTIONS[s].ja, FILING_SECTIONS[s].en)}</span>
              <span className="figures text-xs text-muted-foreground">
                {changed === 0 ? t("変わった段落なし", "No changed paragraphs") : t(`新しい ${added.length}・書き換え ${rewritten.length}・なくなった ${removed.length}・同じ ${same}`, `New ${added.length} · Rewritten ${rewritten.length} · Gone ${removed.length} · Same ${same}`)}
              </span>
            </summary>
            <div className="space-y-6 pb-5">
              {added.length > 0 && <Group title={t("今年の有報で新しい段落", "New this year")}>{added.map((x, i) => <blockquote key={i} lang="ja" className="border-l-2 border-foreground/60 pl-3">{x}</blockquote>)}</Group>}
              {rewritten.length > 0 && (
                <Group title={t("書き換えられた段落", "Rewritten")}>
                  {rewritten.map((x, i) => {
                    const d = differing(x.before, x.after);
                    return (
                      <div key={i} className="grid gap-3 md:grid-cols-2">
                        <blockquote lang="ja" className="border-l-2 border-border pl-3 text-muted-foreground"><span className="block text-xs">{t("前年", "Last year")}</span><Marked text={x.before} from={d.start} to={d.endA} /></blockquote>
                        <blockquote lang="ja" className="border-l-2 border-foreground/60 pl-3"><span className="block text-xs text-muted-foreground">{t("今年", "This year")}</span><Marked text={x.after} from={d.start} to={d.endB} /></blockquote>
                      </div>
                    );
                  })}
                </Group>
              )}
              {removed.length > 0 && <Group title={t("前年にだけある段落", "Only in last year’s report")}>{removed.map((x, i) => <blockquote key={i} lang="ja" className="border-l-2 border-border pl-3 text-muted-foreground">{x}</blockquote>)}</Group>}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">{title}</p>
      <div className="mt-2 space-y-4 text-sm leading-7 break-words">{children}</div>
    </div>
  );
}
