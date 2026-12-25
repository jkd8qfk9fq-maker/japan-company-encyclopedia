import { companyRepository, disclosureRepository } from "@/lib/repositories";

/**
 * The next periodic report of every released company (JCE-399). The reader's browser picks out the companies it
 * follows; which ones those are never leaves it. Fetched only by a reader who follows a company.
 */
export const dynamic = "force-static";

export async function GET() {
  const names = new Map((await companyRepository.list()).map((c) => [c.id, c.name]));
  return Response.json((await disclosureRepository.upcoming()).flatMap(({ companyId, kind, periodEnd, deadline, lastYear }) => (names.has(companyId) ? [{ id: companyId, name: names.get(companyId), kind, periodEnd, deadline, lastYear }] : [])));
}
