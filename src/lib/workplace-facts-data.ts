import data from "@/data/workplace-facts.json";
import { parseContent, workplaceFactsSchema } from "@/lib/content/schemas";

/** しょくばらぼの登録 (JCE-425). Read at build time only; never import it from a client component. */
export const workplaceFacts = parseContent(workplaceFactsSchema, data, "src/data/workplace-facts.json");
