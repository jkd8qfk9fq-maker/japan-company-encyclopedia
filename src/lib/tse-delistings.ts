import { z } from "zod";
import { parseContent } from "@/lib/content/schemas";
import json from "@/data/tse-delistings.json";

/** Delisting dates as JPX's list prints them (JCE-381), written by scripts/pipeline/sync-delistings.mjs. */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.strictObject({ source: z.url(), asOf: isoDate, companies: z.array(z.strictObject({ id: z.string(), on: isoDate })) });
const data = parseContent(schema, json, "src/data/tse-delistings.json");
const byId = new Map(data.companies.map((c) => [c.id, c.on]));

/** `past` is judged at the day the list was read, not the day of the build: the page says no more than the list did. */
export function tseDelistingOf(companyId: string): { on: string; past: boolean; asOf: string } | null {
  const on = byId.get(companyId);
  return on ? { on, past: on <= data.asOf, asOf: data.asOf } : null;
}
