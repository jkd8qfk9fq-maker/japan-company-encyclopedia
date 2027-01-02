import { TrackedLink } from "@/components/analytics/tracked-link";
import { CompanyOneQuestion } from "./company-one-question";
import { companyOneQuestion } from "@/lib/company-one-question";
import { features } from "@/data/features";
import { T } from "@/components/i18n/t";
import { L } from "@/components/i18n/label";
import { labelEn } from "@/lib/label-en";
import type { Company } from "@/types/company";

/**
 * The way from a company page into the editorial layer (JCE-232): the features that read the same
 * figures this page prints, chosen mechanically from what the entry actually carries — salary and
 * tenure when the workforce block is printed, the overseas ratio when regional revenue is, and so
 * on — plus the learn course and the articles. Server-rendered on every company page, so the
 * editorial layer is reachable from the encyclopedia's main body, not only from the footer.
 */
export function EditorialLinks({ company, hasPrediction = false }: { company: Company; hasPrediction?: boolean }) {
  const wanted: string[] = [];
  if (company.workforce?.averageAnnualSalary != null) wanted.push("salary-and-tenure-by-industry", "average-salary-by-industry");
  if (company.regionalRevenue) wanted.push("overseas-sales-geography");
  if (company.segmentRevenue) wanted.push("segment-concentration");
  if (company.shareFacts) wanted.push("how-many-companies-pay-dividends");
  if (company.history.some((h) => h.title.includes("設立"))) wanted.push("founding-decades");
  wanted.push("revenue-scale-distribution", "industry-company-counts", "headquarters-concentration");

  // JCE-245 (roadmap 51): one question from this company's own printed figures, answerable in one
  // tap at the foot of the page, before the learn card below. Null when the figures cannot carry it.
  const oneQuestion = companyOneQuestion(company);

  const byId = new Map(features.map((f) => [f.id, f]));
  const picked = [...new Set(wanted)]
    .map((id) => byId.get(id))
    .filter((f): f is NonNullable<typeof f> => f !== undefined)
    .slice(0, 4);

  return (
    <section aria-label="関連する特集と読み物" className="mx-auto max-w-6xl px-5 py-10 md:px-8">
      <h2 className="font-serif text-xl font-semibold">
        <T m={{ ja: "この会社を、全体の中で読む", en: "Read this company in context" }} />
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
        <T
          m={{
            ja: "このページの数字を、掲載企業全体や業界の分布の中に置いて読むための特集と読み物です。集計はすべて有価証券報告書の印字値に基づく計算値です。",
            en: "Features and readings that place this page's figures within the whole encyclopedia and its industry. Every aggregate is computed from printed filing figures.",
          }}
        />
      </p>
      {oneQuestion ? <div data-learning><CompanyOneQuestion question={oneQuestion} labelsEn={{ revenue: labelEn(oneQuestion.revenueLabel) ?? oneQuestion.revenueLabel, netIncome: labelEn(oneQuestion.netIncomeLabel) ?? oneQuestion.netIncomeLabel }} hasPrediction={hasPrediction} /></div> : null}
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {picked.map((feature) => (
          <li key={feature.id}>
            <TrackedLink
              external={false}
              event="company_to_feature"
              href={`/features/${feature.id}`}
              className="block h-full rounded-lg border border-border p-4 transition-colors hover:border-foreground"
            >
              <span className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                <T m={{ ja: "特集", en: "Feature" }} />
                {feature.topic ? (
                  <>
                    {" ／ "}
                    <L s={feature.topic} />
                  </>
                ) : null}
              </span>
              <span className="mt-1 block font-serif text-base font-semibold leading-snug">
                <L s={feature.title} />
              </span>
              {feature.subtitle && (
                <span className="mt-1 block text-sm leading-6 text-muted-foreground">
                  <L s={feature.subtitle} />
                </span>
              )}
            </TrackedLink>
          </li>
        ))}
        <li data-learning>
          <TrackedLink external={false} event="company_to_learn" href="/learn" className="block h-full rounded-lg border border-border p-4 transition-colors hover:border-foreground">
            <span className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
              <T m={{ ja: "学習", en: "Learn" }} />
            </span>
            <span className="mt-1 block font-serif text-base font-semibold leading-snug">
              <T m={{ ja: "有報の読み方入門", en: "Reading securities reports: an introduction" }} />
            </span>
            <span className="mt-1 block text-sm leading-6 text-muted-foreground">
              <T
                m={{
                  ja: "実在の上場企業の表を使って、決算書の読み方を順に確かめるレッスンです。",
                  en: "Lessons that walk through real listed companies' statements, step by step.",
                }}
              />
            </span>
          </TrackedLink>
        </li>
        <li>
          <TrackedLink external={false} event="company_to_feature" href="/articles" className="block h-full rounded-lg border border-border p-4 transition-colors hover:border-foreground">
            <span className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
              <T m={{ ja: "記事", en: "Articles" }} />
            </span>
            <span className="mt-1 block font-serif text-base font-semibold leading-snug">
              <T m={{ ja: "決算と経済指標の記事", en: "Articles on earnings and indicators" }} />
            </span>
            <span className="mt-1 block text-sm leading-6 text-muted-foreground">
              <T
                m={{
                  ja: "今週の開示と経済指標の公表値を、出典とあわせて読む記事です。",
                  en: "This week's filings and indicator releases, read with their sources.",
                }}
              />
            </span>
          </TrackedLink>
        </li>
      </ul>
    </section>
  );
}
