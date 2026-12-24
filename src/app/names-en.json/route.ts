import { buildNamesEn } from "@/lib/names-en-index";
import { PREFECTURES } from "@/lib/prefectures";
import { companyRepository, industryRepository } from "@/lib/repositories";

/** English names for the browser tools (JCE-355), downloaded only by a reader who chose English. */
export const dynamic = "force-static";

export async function GET() {
  const [companies, industries] = await Promise.all([companyRepository.list(), industryRepository.list()]);
  return Response.json(buildNamesEn(companies, industries, PREFECTURES.map((p) => p.name)));
}
