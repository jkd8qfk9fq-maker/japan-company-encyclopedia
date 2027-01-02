import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompanyView } from "@/components/company/company-view";
import { RecordView } from "@/components/company/record-view";
import { companyShareImages } from "@/lib/company-share-image";
import { isFiguresOnlyReleased } from "@/lib/release";
import { companyIdentifierRepository, companyRepository, revisionRepository } from "@/lib/repositories";
import { toPlainText } from "@/lib/rich-text";
import { OG_IMAGES, SITE_NAME, siteUrl } from "@/lib/site";

/*
 * Every published company is prerendered, and any other id is a real 404 —
 * not a 200 with "not found" text, which search engines index as a page.
 */
export const dynamicParams = false;

export async function generateStaticParams() {
  const companies = await companyRepository.list();
  return companies.map((c) => ({ "company-id": c.id }));
}

/**
 * What a search result or a link preview says about an entry with no description
 * yet. Deliberately about the page rather than about the company: nobody has
 * researched what this company does, and a plausible sentence here would be the
 * same fabrication the entry itself refuses to make.
 */
function metaFallback(company: { officialName: string; code: string }) {
  return `${company.officialName}（証券コード ${company.code}）の有価証券報告書にもとづく財務データ。解説は未作成です。`;
}

export async function generateMetadata({ params }: PageProps<"/companies/[company-id]">): Promise<Metadata> {
  const company = await companyRepository.get((await params)["company-id"]);
  if (!company) return {};
  const description = company.description ? toPlainText(company.description) : metaFallback(company);
  const path = `/companies/${company.id}`;
  const shareImages = companyShareImages(company);
  return {
    title: `${company.name}とは？`,
    description,
    // JCE-232: a figures-only page (JCE-211) has no written sections yet, so it stays live and linked
    // but out of the search index — the same judgement that keeps ads off it (JCE-054).
    ...(isFiguresOnlyReleased(company) ? { robots: { index: false, follow: true } } : {}),
    alternates: { canonical: path },
    openGraph: {
      images: shareImages ?? OG_IMAGES,
      title: `${company.name}とは？｜${SITE_NAME}`,
      description,
      url: path,
      type: "article",
    },
    twitter: {
      title: `${company.name}とは？｜${SITE_NAME}`,
      description,
      ...(shareImages ? { card: "summary_large_image", images: shareImages } : { card: "summary" }),
    },
  };
}

export default async function CompanyPage({ params }: PageProps<"/companies/[company-id]">) {
  const company = await companyRepository.get((await params)["company-id"]);
  if (!company) notFound();

  // JCE-201: the entry's correction record, shown with its sources — the same narrow read the
  // report page makes (listCorrectionsForTarget), never the full revision list.
  const corrections = await revisionRepository.listCorrectionsForTarget("company", company.id);

  const identifiers = await companyIdentifierRepository.get(company.id);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Corporation",
    name: company.officialName,
    alternateName: [company.name, company.nameEn, identifiers?.currentName, identifiers?.currentNameEn].filter(Boolean),
    description: company.description ? toPlainText(company.description) : metaFallback(company),
    tickerSymbol: company.code,
    ...(identifiers?.lei ? { leiCode: identifiers.lei } : {}),
    url: siteUrl(`/companies/${company.id}`),
  };

  return (
    <article>
      <script
        type="application/ld+json"
        // JSON.stringify output with "<" escaped so a string in the data cannot close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <RecordView companyId={company.id} />

      <CompanyView company={company} corrections={corrections} />
    </article>
  );
}
