import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { companyRepository } from "@/lib/repositories";
import { buildPreviewData } from "@/components/company/redesign-preview/preview-data";
import { RedesignPreview } from "@/components/company/redesign-preview/redesign-preview";

/*
 * Company-detail redesign preview (operator spec 2026-12-07). A confirmation
 * page beside the public company page, built from the same registered data:
 * 横河電機 carries every section (segments, relations, workforce, filings),
 * トヨタ自動車 shows the omit-when-absent behaviour (no segment note, no
 * outgoing relations in its entry). Not indexed, not linked from the site,
 * and not merged to production before the operator's preview check.
 */
export const dynamicParams = false;

const PREVIEW_COMPANY_IDS = ["yokogawa-electric", "toyota"] as const;

export function generateStaticParams() {
  return PREVIEW_COMPANY_IDS.map((id) => ({ "company-id": id }));
}

export const metadata: Metadata = {
  title: "企業詳細ページ再設計プレビュー",
  robots: { index: false, follow: false },
};

export default async function CompanyDetailPreviewPage({
  params,
}: PageProps<"/preview/company-detail/[company-id]">) {
  const company = await companyRepository.get((await params)["company-id"]);
  if (!company) notFound();
  const data = await buildPreviewData(company);
  return <RedesignPreview data={data} />;
}
