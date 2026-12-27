import data from "@/data/gbiz-patent-subsidy.json";
import { gbizPatentSubsidySchema, parseContent } from "@/lib/content/schemas";

/** 特許・補助金 (JCE-446, gBizINFO). Read at build time only; never import it from a client component. */
export const gbizPatentSubsidy = parseContent(gbizPatentSubsidySchema, data, "src/data/gbiz-patent-subsidy.json");
