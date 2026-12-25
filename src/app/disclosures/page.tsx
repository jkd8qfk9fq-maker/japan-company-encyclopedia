import type { Metadata } from "next";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { DOC_TYPE_LABEL } from "@/components/company/disclosure-timeline";
import { FollowedFilings } from "@/components/engagement/followed-filings";
import { ScopeLine } from "@/components/feature/scope-line";
import { F } from "@/components/i18n/figure";
import { T } from "@/components/i18n/t";
import { foldNameEn } from "@/lib/names-en-index";
import { predictionDataFor } from "@/lib/predictions";
import { groupByDate } from "@/lib/recent-disclosures";
import { companyRepository, disclosureRepository } from "@/lib/repositories";
import { formatDateJa } from "@/lib/utils/format";
import type { Company } from "@/types/company";

export const metadata: Metadata = {
  title: "直近の開示",
  description:
    "掲載企業がEDINETに出した新しい書類（有価証券報告書・半期報告書・臨時報告書と訂正）を、提出日の新しい順に。書類名はEDINETの表示のままで、会社名から企業ページへ、書類名から原文PDFへ。",
  alternates: { canonical: "/disclosures" },
};

const CompanyName = ({ company }: { company: Company }) => (company.nameEn ? <T m={{ ja: company.name, en: foldNameEn(company.nameEn) }} /> : company.name);

/**
 * 直近の開示 (JCE-244, roadmap 47): the earnings-season entrance. The newest EDINET filings
 * across every listed company, date-headed, each row one tap to the company page (the one
 * destination) and one tap to the original PDF. Titles verbatim, kinds labelled, no
 * summary and no judgement — what was filed and when, connected to the company page
 * where 意味の層 reads it. The list is the weekly-generated disclosure data (JCE-225/226),
 * so its freshness is the generated date shown in the scope line and the bottom note.
 */
export default async function DisclosuresPage() {
  const [filings, generatedAt, companies, upcoming] = await Promise.all([
    disclosureRepository.recent(200),
    disclosureRepository.generatedAt(),
    companyRepository.list(),
    disclosureRepository.upcoming(),
  ]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const shown = filings.filter((f) => byId.has(f.companyId));
  const groups = groupByDate(shown);
  // Annual reports whose year has ended by the list's date: the ones that can arrive now, one group per limit.
  const due = new Map<string, typeof upcoming>();
  for (const next of upcoming) {
    if (next.deadline && next.periodEnd <= generatedAt && byId.has(next.companyId)) due.set(next.deadline, [...(due.get(next.deadline) ?? []), next]);
  }
  const companyCount = new Set(shown.map((f) => f.companyId)).size;
  // JCE-246 (roadmap 52): the disclosure leg of predict → disclosure → check. A row whose company
  // page carries the prediction panel gets one more tap — straight to that panel (#prediction),
  // where a recorded reading is checked against the filing that just arrived, or a new one is
  // placed. Companies without a year to predict from get no such link: no dead anchor.
  const hasPrediction = new Set(
    [...new Set(shown.map((f) => f.companyId))].filter((id) => {
      const company = byId.get(id);
      return company !== undefined && predictionDataFor(company).records.length > 0;
    }),
  );

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">RECENT FILINGS</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">
        <T m={{ ja: "直近の開示", en: "Recent filings" }} />
      </h1>
      <ScopeLine
        period={{
          ja: `${formatDateJa(generatedAt)}取得の提出書類一覧から新しい順に${shown.length}件`,
          en: `${shown.length} newest filings from the list retrieved ${formatDateJa(generatedAt)}`,
        }}
        coverage={{
          ja: `掲載企業${companyCount.toLocaleString("ja-JP")}社分`,
          en: `${companyCount.toLocaleString("en-US")} listed companies`,
        }}
        source={{ ja: "EDINET（金融庁）提出書類一覧", en: "EDINET (Financial Services Agency) filing list" }}
        className="mt-1.5"
      />
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T
          m={{
            ja: "決算の書類が出た会社から読む入口です。会社名を開くと、その会社が何で儲かっているか・何に力を入れているかを企業ページで読めます。書類名を開くとEDINETの原文PDFが開きます。予測を置いた会社は、各行の「予測と照合」から答え合わせへ1手で開けます。",
            en: "An entrance for reading from the companies that just filed. A company name opens its page — what earns, what it invests in; a filing title opens the original PDF on EDINET. For a company you predicted, each row's Predict & check opens the answer check in one tap.",
          }}
        />
      </p>

      {/* JCE-250 (roadmap 61): the earnings-night pattern, fixed as three steps on the
          entrance itself — pick a filing, read what earns on the company page, check a
          prediction. One destination per step; no summary of the filing is added. */}
      <ol className="mt-5 grid gap-3 border-y border-border py-4 text-sm leading-6 sm:grid-cols-3">
        <li>
          <span className="font-serif font-semibold"><T m={{ ja: "1. 出た会社を選ぶ", en: "1. Pick a company that filed" }} /></span>
          <span className="block text-muted-foreground"><T m={{ ja: "下の一覧で、気になる会社の名前を開きます。", en: "Open a company name in the list below." }} /></span>
        </li>
        <li>
          <span className="font-serif font-semibold"><T m={{ ja: "2. 何が儲かっているか読む", en: "2. Read what earns" }} /></span>
          <span className="block text-muted-foreground"><T m={{ ja: "企業ページの冒頭で、事業と数字の意味を3分で読みます。", en: "The company page head reads the business and figures in about three minutes." }} /></span>
        </li>
        <li>
          <span className="font-serif font-semibold"><T m={{ ja: "3. 予測と照合する", en: "3. Check your prediction" }} /></span>
          <span className="block text-muted-foreground"><T m={{ ja: "予測を置いた会社は、各行の「予測と照合」から答え合わせへ。", en: "For a predicted company, Predict & check on its row opens the answer check." }} /></span>
        </li>
      </ol>

      <div className="mt-8"><FollowedFilings /></div>

      {due.size > 0 && (
        <section className="mt-8">
          <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "これから出る有価証券報告書", en: "Annual securities reports still to come" }} /></h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
            <T
              m={{
                ja: "事業年度が終わり、まだ提出されていない会社です。提出期限は計算値（事業年度の終わりから3か月。休日なら次の開庁日）で、会社が発表した予定日ではありません。",
                en: "Companies whose fiscal year has ended and whose report is not in yet. The due date is computed (three months after the fiscal year; the next working day if a holiday), not a date announced by the company.",
              }}
            />
          </p>
          {[...due].map(([deadline, items]) => (
            <details key={deadline} className="mt-2 border-y border-border">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                <span data-l="ja">期限 <F s={formatDateJa(deadline)} /></span>
                <span data-l="en">Due <F s={formatDateJa(deadline)} /></span>
                <span className="figures text-xs font-normal text-muted-foreground"><T m={{ ja: `${items.length}社`, en: `${items.length} companies` }} /></span>
              </summary>
              <ul className="grid gap-x-6 pb-3 sm:grid-cols-2">
                {items.map((item) => (
                  <li key={item.companyId} className="flex items-baseline justify-between gap-3 text-sm">
                    <TrackedLink external={false} event="disclosures_to_company" href={`/companies/${item.companyId}`} className="inline-flex min-h-11 min-w-0 items-center underline-offset-4 hover:underline">
                      <CompanyName company={byId.get(item.companyId)!} />
                    </TrackedLink>
                    {item.lastYear && (
                      <span className="figures shrink-0 text-xs text-muted-foreground">
                        <span data-l="ja">前年 <F s={formatDateJa(item.lastYear)} /></span>
                        <span data-l="en">Last year <F s={formatDateJa(item.lastYear)} /></span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      )}

      {groups.map((group) => (
        <section key={group.date} className="mt-8">
          <h2 className="figures font-serif text-lg font-semibold">
            <F s={formatDateJa(group.date)} />
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              <T m={{ ja: `${group.filings.length}件`, en: `${group.filings.length} filings` }} />
            </span>
          </h2>
          <ol className="mt-2 divide-y divide-border border-y border-border">
            {group.filings.map((filing) => {
              const company = byId.get(filing.companyId);
              if (!company) return null;
              return (
                <li key={filing.docId} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
                  <span className="min-w-0 shrink-0">
                    <TrackedLink
                      external={false}
                      event="disclosures_to_company"
                      href={`/companies/${company.id}`}
                      className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline"
                    >
                      <CompanyName company={company} />
                    </TrackedLink>
                    <span className="figures ml-2 text-xs text-muted-foreground">{company.code}</span>
                  </span>
                  <span className="order-last min-w-0 basis-full text-sm leading-6 sm:order-none sm:flex-1 sm:basis-0">
                    <a
                      href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${filing.docId}.pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="link-ink break-words"
                    >
                      {filing.title}
                    </a>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    <T m={DOC_TYPE_LABEL[filing.docTypeCode] ?? { ja: "開示書類", en: "Filing" }} />
                  </span>
                  {hasPrediction.has(company.id) && (
                    <TrackedLink
                      external={false}
                      event="disclosures_to_prediction"
                      href={`/companies/${company.id}#prediction`}
                      className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium underline-offset-4 hover:underline"
                    >
                      <T m={{ ja: "予測と照合", en: "Predict & check" }} />
                    </TrackedLink>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      {/* JCE-250 (roadmap 61): for a reader with no company in mind yet, the one
          destination after the list is the diagnosis (the selling entrance). */}
      <p className="mt-10 text-sm leading-6">
        <T m={{ ja: "気になる会社がまだ決まっていない方は、", en: "No company in mind yet? " }} />
        <TrackedLink
          external
          event="disclosures_to_diagnosis"
          href="https://shindan.kigyo-hyakka.com/?utm_source=encyclopedia&utm_medium=referral&utm_campaign=disclosures-night"
          className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
        >
          <T m={{ ja: "企業タイプ診断で近い会社から", en: "start from companies close to you, via the diagnosis" }} />
        </TrackedLink>
        <T m={{ ja: "読めます。", en: "." }} />
      </p>

      <p className="mt-6 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">
          注釈・出典: 出典はEDINET（金融庁）提出書類一覧（<F s={formatDateJa(generatedAt)} />
          取得、週次で更新）。書類名はEDINETの表示のままで、要約や判定は付けていません。掲載企業の書類だけを示し、提出の速さや書類の種類で会社の優劣は示しません。
        </span>
        <span data-l="en">
          Notes and sources: EDINET (Financial Services Agency) filing list, retrieved{" "}
          <F s={formatDateJa(generatedAt)} /> and updated weekly. Titles are shown as EDINET lists them, with no
          summary or judgement added. Only listed companies&apos; filings appear; filing speed or kind says
          nothing about a company&apos;s quality.
        </span>
      </p>
    </div>
  );
}
