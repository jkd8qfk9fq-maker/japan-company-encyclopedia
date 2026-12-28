import data from "@/data/gbiz-records.json";
import { gbizRecordsSchema, parseContent } from "@/lib/content/schemas";

/** 国の記録 (JCE-447, gBizINFO). Read at build time only; never import it from a client component. */
export const gbizRecords = parseContent(gbizRecordsSchema, data, "src/data/gbiz-records.json");
