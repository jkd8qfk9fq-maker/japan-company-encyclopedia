import type { Metadata } from "next";
import { T } from "@/components/i18n/t";
import { FilingSearch } from "@/components/search/filing-search";
import { industryRepository } from "@/lib/repositories";

export const metadata: Metadata = {
  title: "有報の本文を検索",
  description: "掲載企業の有価証券報告書の本文（事業の内容・経営方針と課題・リスク・経営成績の分析・研究開発）から、言葉で該当する文を探せます。",
  alternates: { canonical: "/filing-search" },
  robots: { index: false, follow: true },
};

/** Full-text search of the 有価証券報告書 (JCE-372): the page is static; the search runs in the browser on /filing-text/. */
export default async function FilingSearchPage() {
  const industries = (await industryRepository.list()).map(({ id, name }) => ({ id, name }));
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">FILING SEARCH</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "有報の本文を検索", en: "Search the text of filings" }} /></h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "各社が有価証券報告書に書いた文を、言葉で探せます。検索はこの端末の中で行い、入力した言葉は送信しません。", en: "Find what companies wrote in their annual securities reports. The search runs on this device; the words you type are not sent. The reports are in Japanese, so search in Japanese." }} /></p>
      <div className="mt-8">
        <FilingSearch industries={industries} />
      </div>
    </div>
  );
}
