import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { RegistrationGate } from "@/components/company/registration-gate";
import { displayCompanyName } from "@/lib/company-name";
import { byOwner, listedOwners, unreadCount } from "@/lib/listed-parents";
import { foldNameEn } from "@/lib/names-en-index";
import type { Company } from "@/types/company";

export const metadata: Metadata = {
  title: "親会社も上場している会社（親子上場）の一覧",
  description: "有価証券報告書の「関係会社の状況」に、上場会社を「親会社」「その他の関係会社」と書いている会社の一覧。議決権の割合は印字のまま、もとの書類へたどれます。",
  alternates: { canonical: "/network/listed-parents" },
};

const Name = ({ company }: { company: Company }) => <T m={{ ja: displayCompanyName(company.name), en: company.nameEn ? foldNameEn(company.nameEn) : displayCompanyName(company.name) }} />;

const TIERS = [
  {
    relation: "parent",
    title: { ja: "親会社が上場している会社", en: "Companies whose parent is listed" },
    lead: { ja: "自社の有報で、上場会社を「親会社」と書いている会社です。議決権が半分以下でも、役員の派遣などで経営を実質的に支配していれば親会社になります。", en: "Companies whose own report names a listed company as their parent. A company can be a parent with half the votes or fewer when it controls management in substance." },
  },
  {
    relation: "other-affiliate",
    title: { ja: "上場会社が「その他の関係会社」になっている会社", en: "Companies with a listed “other affiliated company”" },
    lead: { ja: "自社の有報で、上場会社を「その他の関係会社」と書いている会社です。多くは議決権の20%以上を持たれ、相手の持分法の対象になっています。", en: "Companies whose own report names a listed company as an “other affiliated company”: usually one that holds 20% or more of the votes and accounts for it by the equity method." },
  },
] as const;

/** 親子上場 and the tier below it (JCE-409). Static; in securities-code order, with no order of size or merit. */
export default function ListedParentsPage() {
  const chained = new Set(listedOwners.filter((o) => o.relation === "parent").map((o) => o.company.id));
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8">
      <p className="text-sm"><Link href="/network" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"><T m={{ ja: "← 企業ネットワークへ", en: "← Company network" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "親会社も上場している会社", en: "Listed companies with a listed parent" }} /></h1>
      <p className="mt-3 text-sm leading-7"><T m={{ ja: "親会社と子会社の両方が上場していることを", en: "When a parent and its subsidiary are both listed, it is called a " }} /><Link href="/terms#parent-subsidiary-listing" className="link-ink"><T m={{ ja: "親子上場", en: "parent–subsidiary listing" }} /></Link><T m={{ ja: "といいます。各社の有価証券報告書の「関係会社の状況」に書かれている関係だけを並べました。", en: ". This list holds only the relations each company states in its annual securities report." }} /></p>
      <p className="mt-2 text-sm leading-7 text-muted-foreground"><T m={{ ja: "並びは証券コード順です。親子上場がよい・悪いという評価ではありません。", en: "In order of securities code. The list does not say whether such a listing is good or bad." }} /></p>
      <div className="mt-8">
        <RegistrationGate
          readOn={false}
          title={<T m={{ ja: "親会社・その他の関係会社と、議決権の割合の一覧", en: "Listed parents and other affiliated companies, with the share of votes" }} />}
          teaser={<T m={{ ja: TIERS.map((t) => `${t.title.ja} ${listedOwners.filter((o) => o.relation === t.relation).length}組`).join("、"), en: TIERS.map((t) => `${t.title.en}: ${listedOwners.filter((o) => o.relation === t.relation).length}`).join("; ") }} />}
        >
          {TIERS.map((tier) => {
            const groups = byOwner(tier.relation);
            const pairs = groups.reduce((n, g) => n + g.held.length, 0);
            return (
              <section key={tier.relation} id={tier.relation} className="mt-10 scroll-mt-20 first:mt-0">
                <h2 className="font-serif text-xl font-semibold"><T m={tier.title} /></h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground"><T m={tier.lead} /> <T m={{ ja: `${pairs}組（相手は${groups.length}社）。`, en: `${pairs} pairs, ${groups.length} owners.` }} /></p>
                <ul className="mt-4 border-t border-border">
                  {groups.map(({ owner, held }) => (
                    <li key={owner.id} className="grid gap-x-6 border-b border-border py-2 md:grid-cols-[15rem_minmax(0,1fr)]">
                      <p className="text-sm font-semibold">
                        <Link href={`/companies/${owner.id}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"><Name company={owner} /></Link>
                        {chained.has(owner.id) && tier.relation === "parent" && <span className="ml-2 text-xs font-normal text-muted-foreground"><T m={{ ja: "この会社にも上場する親会社がある", en: "itself has a listed parent" }} /></span>}
                      </p>
                      <ul>
                        {held.map((h) => (
                          <li key={h.company.id} className="flex items-center justify-between gap-4 text-sm">
                            <Link href={`/companies/${h.company.id}#shareholders`} className="inline-flex min-h-11 min-w-0 items-center underline-offset-4 hover:underline"><Name company={h.company} /></Link>
                            <a href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${h.docId}.pdf`} target="_blank" rel="noopener noreferrer" className="figures inline-flex min-h-11 items-center text-right underline decoration-border underline-offset-4 hover:decoration-foreground"><span className="sr-only"><T m={{ ja: "議決権の割合（有報を開く）", en: "Share of votes (opens the report): " }} /></span>{h.voting ?? <T m={{ ja: "有報で確認", en: "See report" }} />}</a>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <p className="mt-6 text-xs leading-6 text-muted-foreground"><T m={{ ja: "右の数字は、その会社が書いている「議決権の被所有割合」（％）を印字のまま写したものです。かっこの中は間接的に持たれている分などで、意味は会社の注記によります。数字を押すと、もとの有報が開きます。", en: "The figure on the right is the share of votes held in the company (%), exactly as it prints it. Figures in brackets are usually the part held indirectly; each report’s notes say what they mean. Press a figure to open the report." }} /></p>
        </RegistrationGate>
      </div>
      <p className="mt-10 border-t border-border pt-5 text-xs leading-6 text-muted-foreground"><T m={{ ja: `出典：各社の有価証券報告書（EDINET、金融庁）を加工して作成。会社の正式名が掲載企業と完全に一致した場合だけ結んでいます。「関係会社の状況」の表を読み取れていない${unreadCount.toLocaleString("ja-JP")}社は、この一覧に入っていません。`, en: `Source: each company’s annual securities report (EDINET, Financial Services Agency), processed. Companies are linked only where the full legal name matches. ${unreadCount.toLocaleString("en-US")} companies whose table of affiliated companies could not be read are not in this list.` }} /></p>
    </div>
  );
}
