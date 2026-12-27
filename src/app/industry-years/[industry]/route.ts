import { companyYearRows } from "@/lib/company-year-rows";
import { companyRepository } from "@/lib/repositories";
import { INDUSTRY_IDS } from "@/types/company";

/** The printed years of one industry's companies (JCE-443), by their primary industry. */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  // The .json suffix must be in the parameter, or the export writes files without one (JCE-149).
  return INDUSTRY_IDS.map((id) => ({ industry: `${id}.json` }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ industry: string }> }) {
  const id = (await params).industry.replace(/\.json$/, "");
  return Response.json(companyYearRows(await companyRepository.list()).filter((c) => c.industry === id));
}
