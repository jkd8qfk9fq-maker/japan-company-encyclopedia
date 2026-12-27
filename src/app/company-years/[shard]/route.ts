import { companyYearRows } from "@/lib/company-year-rows";
import { COMPANY_YEAR_SHARDS, companyYearShardOf } from "@/lib/company-years";
import { companyRepository } from "@/lib/repositories";

/** The printed years of the companies whose id hashes here (JCE-442), read by 「会社の業績と並べる」 one shard at a time. */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  // The .json suffix must be in the parameter, or the export writes files without one (JCE-149).
  return Array.from({ length: COMPANY_YEAR_SHARDS }, (_, shard) => ({ shard: `${shard}.json` }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ shard: string }> }) {
  const shard = Number((await params).shard.replace(/\.json$/, ""));
  const companies = (await companyRepository.list()).filter((c) => companyYearShardOf(c.id) === shard);
  return Response.json(companyYearRows(companies));
}
