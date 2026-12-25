import type { Metadata } from "next";
import Link from "next/link";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { displayCompanyName } from "@/lib/company-name";
import { foldNameEn } from "@/lib/names-en-index";
import { getIndicator } from "@/lib/indicators";
import { filingTopics, TOPIC_EN, topicSearch, topicShares } from "@/lib/filing-topics";
import { companyRepository } from "@/lib/repositories";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";

export const metadata: Metadata = {
  title: "経済の動きと業界：有報のリスクに書いている会社",
  description: "為替・原材料・原油・金利・人件費・関税などを、有価証券報告書の「事業等のリスク」に書いている会社の割合を業界ごとに集計。言葉から業界へ、業界から会社の原文へたどれます。",
  alternates: { canonical: "/indicators/industries" },
};

const percent = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;

/** 経済の動き → 業界 → 会社 (JCE-397). Static: every share is a count of filings, and every row opens the filings counted. */
export default async function TopicsPage() {
  const byId = new Map((await companyRepository.list()).map((c) => [c.id, c]));
  /** JCE-401: who began or stopped writing the word, against the report a year earlier. */
  const changed = (ids: string[], what: { ja: string; en: string }) => {
    const companies = ids.flatMap((id) => byId.get(id) ?? []);
    if (companies.length === 0) return null;
    return (
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-4"><T m={{ ja: `${what.ja} ${companies.length}社`, en: `${what.en}: ${companies.length}` }} /></summary>
        <ul className="grid grid-cols-2 gap-x-6 pb-3">
          {companies.map((c) => <li key={c.id}><Link href={`/companies/${c.id}`} className="inline-flex min-h-11 items-center text-sm underline-offset-4 hover:underline"><T m={{ ja: displayCompanyName(c.name), en: c.nameEn ? foldNameEn(c.nameEn) : displayCompanyName(c.name) }} /></Link></li>)}
        </ul>
      </details>
    );
  };
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8">
      <p className="text-sm"><Link href="/indicators" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"><T m={{ ja: "← 経済指標の一覧へ", en: "← All economic indicators" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "経済の動きに触れている業界と会社", en: "Industries and companies that write about the economy" }} /></h1>
      <p className="mt-3 text-sm leading-7"><T m={{ ja: `有価証券報告書の「事業等のリスク」に、その言葉が出てくる会社の割合を業界ごとに数えました（${filingTopics.companies.toLocaleString("ja-JP")}社、各社の最新の有価証券報告書）。業界を選ぶと、該当する会社と原文が開きます。`, en: `For each industry, the share of companies whose “Business risks” section contains the word (${filingTopics.companies.toLocaleString("en-US")} companies, each company’s latest annual securities report). Choose an industry to open those companies and the original text, in Japanese.` }} /></p>
      <p className="mt-2 text-sm leading-7 text-muted-foreground"><T m={{ ja: "書いている割合が高いことは、業績への影響が大きいという意味ではありません。書いていない会社に影響がないという意味でもありません。円安のように、同じ動きが会社によって追い風にも逆風にもなります。どちらに働くかは、原文と会社ごとの数値で確かめてください。", en: "A high share does not mean a large effect on results, and a company that does not write about it is not necessarily unaffected. The same move, such as a weaker yen, can help one company and hurt another. Check which way it works in the original text and in each company’s figures." }} /></p>

      <nav aria-label="言葉から選ぶ / Choose a word" className="mt-6 flex flex-wrap gap-2">
        {filingTopics.topics.map((topic) => <a key={topic.id} href={`#${topic.id}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm hover:border-foreground"><T m={{ ja: topic.term, en: TOPIC_EN[topic.id]! }} /></a>)}
      </nav>

      {filingTopics.topics.map((topic) => {
        const shares = topicShares(topic.id);
        const total = shares.reduce((a, s) => a + s.mentions, 0);
        const [first, rest] = [shares.slice(0, 5), shares.slice(5)];
        const row = (s: (typeof shares)[number]) => {
          const label = INDUSTRY_LABELS[s.industryId];
          const inside = (
            <>
              <span className="min-w-0"><T m={{ ja: label.name, en: label.nameEn }} /></span>
              <span className="block h-2.5 rounded-sm bg-muted" aria-hidden><span className="block h-full rounded-sm bg-navy" style={{ width: percent(s.mentions, s.companies) }} /></span>
              <span className="figures text-right">{percent(s.mentions, s.companies)} <span className="block text-xs text-muted-foreground sm:inline"><T m={{ ja: `${s.mentions}/${s.companies}社`, en: `${s.mentions}/${s.companies}` }} /></span></span>
            </>
          );
          const grid = "grid min-h-11 grid-cols-[8.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 border-b border-border/70 py-1.5 text-sm sm:grid-cols-[11rem_minmax(0,1fr)_7.5rem]";
          return <li key={s.industryId}>{s.mentions > 0 ? <Link href={topicSearch(topic.term, s.industryId)} className={`${grid} hover:bg-muted/50`}>{inside}</Link> : <span className={grid}>{inside}</span>}</li>;
        };
        return (
          <section key={topic.id} id={topic.id} className="mt-10 scroll-mt-20">
            <h2 className="font-serif text-xl font-semibold"><T m={{ ja: `「${topic.term}」`, en: `${TOPIC_EN[topic.id]!} (${topic.term})` }} /></h2>
            <p className="mt-1 text-sm text-muted-foreground"><T m={{ ja: `全体では${total.toLocaleString("ja-JP")}社、${percent(total, filingTopics.companies)}`, en: `${total.toLocaleString("en-US")} companies overall, ${percent(total, filingTopics.companies)}` }} /></p>
            <ul className="mt-2">{first.map(row)}</ul>
            <details><summary className="flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-4"><T m={{ ja: `ほかの${rest.length}業界`, en: `${rest.length} more industries` }} /></summary><ul>{rest.map(row)}</ul></details>
            {changed(topic.added, { ja: "前年の有報にはなく、今回書いた会社", en: "Companies that wrote it this time but not the year before" })}
            {changed(topic.dropped, { ja: "前年の有報にはあり、今回は書いていない会社", en: "Companies that wrote it the year before but not this time" })}
            {topic.indicators.length > 0 && (
              <p className="mt-2 text-sm leading-6"><T m={{ ja: "数値で見る：", en: "In figures: " }} />{topic.indicators.map((id, i) => <span key={id}>{i > 0 && <T m={{ ja: "、", en: ", " }} />}<Link href={`/indicators/${id}`} className="link-ink"><L s={getIndicator(id)!.name} /></Link></span>)}</p>
            )}
          </section>
        );
      })}
      <p className="mt-10 border-t border-border pt-5 text-xs leading-6 text-muted-foreground"><T m={{ ja: `出典：各社の有価証券報告書（EDINET、金融庁）。表の中の文字は数えていません。前年との比べは、1年前の有報も読めた${filingTopics.compared.toLocaleString("ja-JP")}社が対象です。書き方を変えただけのこともあり、リスクが生まれた・なくなったという意味ではありません。文字が同じものを数えるため、「中国」には「中国地方」なども入ります。業界は、このサイトの主たる業界の分類です。`, en: `Source: annual securities reports (EDINET, Financial Services Agency of Japan). Words inside tables are not counted. The comparison covers the ${filingTopics.compared.toLocaleString("en-US")} companies whose report of the year before could also be read; a change may be one of wording only and does not mean a risk appeared or went away. The same characters are counted wherever they appear, so 中国 (China) also catches the Chugoku region of Japan. Industries are this site’s primary classification.` }} /></p>
    </div>
  );
}
