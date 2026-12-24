import { buildConnectionAmounts, buildConnections } from "@/lib/engagement-data";
import { companyRepository } from "@/lib/repositories";

/** Amounts for the connections of /network (JCE-373), apart from the graph: only a reader who opens a map loads them. */
export const dynamic = "force-static";

export async function GET() {
  const companies = await companyRepository.list();
  return Response.json(buildConnectionAmounts(companies, buildConnections(companies).edges));
}
