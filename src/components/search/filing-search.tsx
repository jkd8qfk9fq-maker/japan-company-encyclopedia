"use client";

// A Client Component: the words are looked up in static index files by the reader's browser (JCE-372), so what they
// search for is never sent anywhere.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { useEnglish } from "@/hooks/use-english";
import { FILING_SECTIONS, excerpt, hitsOf, loadMeta, loadText, lookUp, searchable, termsOf, type FilingHit, type FilingMeta, type FilingSection, type FilingText } from "@/lib/filing-search";
import { formatDateJa } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

const SECTIONS = (Object.keys(FILING_SECTIONS) as FilingSection[]).map((id) => ({ id, ...FILING_SECTIONS[id] }));
/** Words to start from; no company or stance in them. */
const EXAMPLES = ["為替 原材料", "人手不足", "サイバー攻撃", "生成AI", "関税", "半導体", "金利上昇", "データセンター"];
const PAGE = 10;
const EXCERPTS = 3;
const control = "min-h-11 rounded-lg border border-border bg-background px-3 text-base sm:text-sm";

type Found = { terms: string[]; numbers: number[] };

export function FilingSearch({ industries }: { industries: { id: string; name: string }[] }) {
  const { t, f, company, label } = useEnglish();
  const [query, setQuery] = useState("");
  const [meta, setMeta] = useState<FilingMeta | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [sections, setSections] = useState<ReadonlySet<FilingSection>>(new Set(SECTIONS.map((s) => s.id)));
  const [industry, setIndustry] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [state, setState] = useState<"idle" | "loading" | "failed" | "short">("idle");
  const latest = useRef(0);

  const search = async (text: string) => {
    setQuery(text);
    const terms = termsOf(text);
    if (terms.length === 0) return;
    if (!terms.every(searchable)) return setState("short");
    const run = ++latest.current;
    setState("loading");
    try {
      const [m, numbers] = await Promise.all([meta ?? loadMeta(), lookUp(terms)]);
      if (run !== latest.current) return; // a newer search has started
      setMeta(m);
      setFound({ terms, numbers });
      setShown(PAGE);
      setState("idle");
    } catch {
      if (run === latest.current) setState("failed");
    }
  };

  useEffect(() => {
    // A link from 「経済の動きと業界」 carries the word, section and industry after the #, which no server is sent.
    const link = new URLSearchParams(window.location.hash.slice(1));
    const word = link.get("q");
    if (!word) return;
    void Promise.resolve().then(() => {
      const section = link.get("section") as FilingSection | null;
      if (section && section in FILING_SECTIONS) setSections(new Set([section]));
      const wanted = link.get("industry");
      if (wanted && industries.some((x) => x.id === wanted)) setIndustry(wanted);
      return search(word.slice(0, 60));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  const hits = meta && found ? hitsOf(meta, found.numbers, sections, industry) : null;
  const toggle = (id: FilingSection) => {
    const next = new Set(sections);
    if (!next.delete(id)) next.add(id);
    setSections(next);
    setShown(PAGE);
  };

  return (
    <div>
      <form role="search" onSubmit={(e) => { e.preventDefault(); void search(query); }} className="flex gap-2">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("探す言葉", "Words to find")} placeholder={t("例: 為替 原材料", "e.g. 為替 原材料")} className={cn(control, "min-w-0 flex-1")} />
        <button type="submit" className="min-h-11 shrink-0 rounded-full bg-navy px-5 text-sm text-white">{t("検索", "Search")}</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("言葉の例", "Example words")}>
        {EXAMPLES.map((x) => (
          <button key={x} type="button" onClick={() => void search(x)} className="min-h-11 rounded-full border border-border px-3 text-xs hover:border-foreground">{x}</button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("空白で区切ると、すべての言葉が同じ段落にある文を探します。", "Separate words with a space to find paragraphs that contain all of them.")}</p>

      <div className="mt-6 border-y border-border py-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("探す項目", "Sections to search")}>
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" aria-pressed={sections.has(s.id)} onClick={() => toggle(s.id)} className={cn("min-h-11 rounded-full border px-3 text-xs", sections.has(s.id) ? "border-navy bg-navy text-white" : "border-border hover:border-foreground")}>
              {t(s.ja, s.en)}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm">
          <span className="text-xs text-muted-foreground">{t("主な業界", "Main industry")}</span>
          <select value={industry ?? ""} onChange={(e) => { setIndustry(e.target.value || null); setShown(PAGE); }} className={cn(control, "mt-1 block w-full sm:w-72")}>
            <option value="">{t("すべて", "All")}</option>
            {industries.map((i) => <option key={i.id} value={i.id}>{label(i.name)}</option>)}
          </select>
        </label>
      </div>

      <div aria-live="polite" className="mt-5 text-sm">
        {state === "loading" && <p className="text-muted-foreground">{t("探しています…", "Searching…")}</p>}
        {state === "failed" && <p>{t("読み込めませんでした。通信状態を確かめて、もう一度お試しください。", "Could not load. Check your connection and try again.")}</p>}
        {state === "short" && <p>{t("2文字以上で、漢字・カタカナ・英数字を含む言葉を入れてください。", "Enter words of two or more characters that include kanji, katakana, letters or digits.")}</p>}
        {state === "idle" && hits && (
          <p>
            {hits.length === 0
              ? t("この言葉が同じ段落にある有報は、見つかりませんでした。", "No report has these words in one paragraph.")
              : t(`約${hits.length.toLocaleString("ja-JP")}社の有報に見つかりました。該当する段落が多い順です。`, `Found in the reports of about ${hits.length.toLocaleString("ja-JP")} companies, those with the most paragraphs first.`)}
          </p>
        )}
      </div>

      {state === "idle" && hits && found && (
        <>
          <ul className="mt-2 divide-y divide-border">
            {hits.slice(0, shown).map((hit) => (
              <li key={`${hit.company.id} ${found.terms.join(" ")}`} className="py-5">
                <Hit hit={hit} terms={found.terms} name={company(hit.company.id, hit.company.name)} period={f(formatDateJa(hit.company.periodEnd))} t={t} />
              </li>
            ))}
          </ul>
          {hits.length > shown && (
            <button type="button" onClick={() => setShown(shown + PAGE)} className="min-h-11 w-full rounded-full border border-border text-sm hover:border-foreground">
              {t(`さらに表示（残り約${(hits.length - shown).toLocaleString("ja-JP")}社）`, `Show more (about ${(hits.length - shown).toLocaleString("ja-JP")} left)`)}
            </button>
          )}
        </>
      )}
      <p className="mt-8 text-xs leading-6 text-muted-foreground">
        {t(
          `掲載企業${meta ? `${meta.companies.length.toLocaleString("ja-JP")}社` : ""}の有価証券報告書の本文が対象です（表の中の文字は含みません）。段落の数は書き方や報告書の長さで変わるため、影響の大きさや会社の良し悪しを表すものではありません。出典: EDINET閲覧（提出）サイトの有価証券報告書をもとに日本企業百科事典が作成（公共データ利用規約 第1.0版）。`,
          `Covers the prose of the annual securities reports of ${meta ? `${meta.companies.length.toLocaleString("en-US")} ` : ""}listed companies; text inside tables is not included. The number of paragraphs depends on how a report is written and how long it is; it says nothing about the size of an effect or the merit of a company. Source: prepared by 日本企業百科事典 from annual securities reports on EDINET (Public Data License 1.0).`,
        )}
      </p>
    </div>
  );
}

function Hit({ hit, terms, name, period, t }: { hit: FilingHit; terms: string[]; name: string; period: string; t: (ja: string, en: string) => string }) {
  const [text, setText] = useState<FilingText | "failed" | null>(null);
  const [all, setAll] = useState(false);
  const { id, pdf } = hit.company;
  useEffect(() => {
    let live = true;
    loadText(id).then((x) => live && setText(x), () => live && setText("failed"));
    return () => { live = false; };
  }, [id]);
  // The index finds paragraphs with every pair of characters; the text decides whether the words are there.
  const passages = text && text !== "failed"
    ? hit.paragraphs.flatMap((p) => {
        const pieces = excerpt(text[p.section][p.at] ?? "", terms);
        return pieces ? [{ ...p, pieces }] : [];
      })
    : [];
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Link href={`/companies/${id}`} className="font-medium underline-offset-2 hover:underline">{name}</Link>
        <a href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${pdf}.pdf`} target="_blank" rel="noopener noreferrer" className="link-ink inline-flex min-h-11 items-center text-xs">
          {t(`有価証券報告書（${period}期末、${pdf}）`, `Annual securities report (year ended ${period}, ${pdf})`)}
        </a>
      </div>
      {text === null && <p className="text-xs text-muted-foreground">{t("本文を読み込んでいます…", "Loading the text…")}</p>}
      {text === "failed" && <p className="text-xs">{t("本文を読み込めませんでした。", "The text could not be loaded.")}</p>}
      {text && text !== "failed" && passages.length === 0 && <p className="text-xs text-muted-foreground">{t("本文を確かめたところ、この言葉そのものはありませんでした。", "On checking the text, these exact words are not in it.")}</p>}
      <ul className="mt-1 space-y-3">
        {(all ? passages : passages.slice(0, EXCERPTS)).map((p) => {
          const section = SECTIONS.find((s) => s.id === p.section)!;
          return (
            <li key={`${p.section}${p.at}`} className="border-l-2 border-border pl-3">
              <p className="text-xs text-muted-foreground">{t(section.ja, section.en)}</p>
              <blockquote lang="ja" className="text-sm leading-7 break-words">
                {p.pieces.map((x, i) => (x.mark ? <mark key={i} className="bg-accent font-medium text-inherit">{x.text}</mark> : <span key={i}>{x.text}</span>))}
              </blockquote>
              <SaveToNotebook
                className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                label={["引用をノートに保存", "Save this passage"]}
                make={() => ({ kind: "quote", title: `${name}${t("：", ": ")}${t(section.ja, section.en)}`, detail: p.pieces.map((x) => x.text).join(""), href: `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${pdf}.pdf`, source: t(`有価証券報告書（${period}期末、${pdf}）「${section.ja}」`, `Annual securities report (year ended ${period}, ${pdf}), “${section.en}”`) })}
              />
            </li>
          );
        })}
      </ul>
      {passages.length > EXCERPTS && !all && (
        <button type="button" onClick={() => setAll(true)} className="mt-2 min-h-11 text-xs text-muted-foreground hover:text-foreground">
          {t(`この会社の残り${passages.length - EXCERPTS}段落を見る`, `Show ${passages.length - EXCERPTS} more from this company`)}
        </button>
      )}
    </div>
  );
}
