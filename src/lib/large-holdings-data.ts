import shard0Json from "@/data/large-holdings-0.json";
import shard1Json from "@/data/large-holdings-1.json";
import { largeHoldingsSchema, parseContent } from "@/lib/content/schemas";
import type { LargeHoldings } from "@/types/filing-tables";

const shards = [shard0Json, shard1Json] as unknown as { since: string; until: string; companies: Record<string, LargeHoldings> }[];

/** Read at build time by the company page only; never import it from a client component. */
export const largeHoldings: Record<string, LargeHoldings> = parseContent(largeHoldingsSchema, Object.assign({}, ...shards.map((s) => s.companies)), "src/data/large-holdings-<n>.json");
/** The reports were filed between these days. */
export const largeHoldingsPeriod = { since: shards[0].since, until: shards[0].until };
