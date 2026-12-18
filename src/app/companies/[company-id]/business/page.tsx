import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BusinessDetailCards,
  BusinessDetailNotice,
  BusinessTiles,
} from "@/components/company/business-detail";
import { businessDetailRepository, companyRepository } from "@/lib/repositories";
import { SITE_NAME } from "@/lib/site";
import { T } from "@/components/i18n/t";
import { L } from "@/components/i18n/label";
import { RegistrationGate } from "@/components/company/registration-gate";

/*
 * 事業の詳細（公式サイト）(JCE-274): the business pages of the company's own
 * website, quoted verbatim. Prerendered only for companies the generated
 * layer holds pages for; any other id is a real 404. Not indexed and not in
 * the sitemap for now — the page is a quotation of the official site, and a
 * search result should land on the filing-verified entry itself. The only
 * way in is the official-site band on the company page.
 */
export const dynamicParams = false;

export async function generateStaticParams() {
  const [companies, ids] = await Promise.all([
    companyRepository.list(),
    businessDetailRepository.listIds(),
  ]);
  const released = new Set(companies.map((c) => c.id));
  return ids
    .filter((id) => released.has(id))
    .map((id) => ({ "company-id": id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/companies/[company-id]/business">): Promise<Metadata> {
  const company = await companyRepository.get((await params)["company-id"]);
  if (!company) return {};
  return {
    title: `${company.name}の事業の詳細（公式サイト）`,
    description: `${company.officialName}（証券コード ${company.code}）の公式サイトに記載された事業内容の引用。日本企業百科事典による検証は行っていません。`,
    alternates: { canonical: `/companies/${company.id}/business` },
    robots: { index: false, follow: true },
    openGraph: {
      title: `${company.name}の事業の詳細（公式サイト）｜${SITE_NAME}`,
      type: "article",
    },
  };
}

export default async function CompanyBusinessPage({
  params,
}: PageProps<"/companies/[company-id]/business">) {
  const id = (await params)["company-id"];
  const [company, detail] = await Promise.all([
    companyRepository.get(id),
    businessDetailRepository.get(id),
  ]);
  if (!company || !detail) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 py-6 sm:px-6 md:py-10">
      <nav aria-label="パンくずリスト" className="text-xs text-muted-foreground">
        <Link href="/" className="link-ink inline-flex min-h-11 items-center">
          <T m={{ ja: "日本企業百科事典", en: "Japan Company Encyclopedia" }} />
        </Link>
        <span aria-hidden> ＞ </span>
        <Link
          href={`/companies/${company.id}`}
          className="link-ink inline-flex min-h-11 items-center"
        >
          <L s={company.name} />
        </Link>
        <span aria-hidden> ＞ </span>
        <span aria-current="page">
          <T m={{ ja: "事業の詳細", en: "Businesses in detail" }} />
        </span>
      </nav>

      <h1 className="font-serif text-[1.75rem] font-semibold leading-snug">
        <L s={company.name} />
        <span className="figures ml-2 align-middle text-sm font-normal text-muted-foreground">
          {company.code}
        </span>
      </h1>
      <h2 className="mt-3 border-l-4 border-navy pl-3 font-serif text-xl font-semibold leading-snug">
        <T
          m={{
            ja: "事業の詳細（公式サイト）",
            en: "Businesses in detail (official website)",
          }}
        />
      </h2>

      <div className="mt-4">
        <BusinessDetailNotice companyName={company.name} />
      </div>

      <RegistrationGate title={<T m={{ ja: "事業の詳細（公式サイト）", en: "Businesses in detail (official website)" }} />}>
      <h3 className="mt-7 border-b-2 border-navy pb-1.5 text-[0.9375rem] font-bold">
        <T m={{ ja: "事業の全体像", en: "The businesses at a glance" }} />
      </h3>
      <div className="mt-3">
        <BusinessTiles detail={detail} />
      </div>

      <h3 className="mt-8 border-b-2 border-navy pb-1.5 text-[0.9375rem] font-bold">
        <span data-l="ja">事業ごとの詳細（{detail.pages.length}件）</span>
        <span data-l="en">Each business in detail ({detail.pages.length})</span>
      </h3>
      <div className="mt-4">
        <BusinessDetailCards detail={detail} />
      </div>

      </RegistrationGate>

      <p className="mt-6 text-sm">
        <Link
          href={`/companies/${company.id}`}
          className="link-ink inline-flex min-h-11 items-center font-bold"
        >
          <span data-l="ja">← {company.name}の企業ページに戻る</span>
          <span data-l="en">← Back to {company.name}&apos;s company page</span>
        </Link>
      </p>
      <p className="text-xs leading-5 text-muted-foreground">
        <T
          m={{
            ja: "検証済みの財務・給与・開示情報は企業ページにあります。",
            en: "Verified financial, pay and disclosure information is on the company page.",
          }}
        />
      </p>
    </article>
  );
}
