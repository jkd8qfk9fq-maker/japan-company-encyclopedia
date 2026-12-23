import { z } from "zod";
import companyLogosJson from "@/data/company-logos.json";
import { parseContent } from "@/lib/content/schemas";

/**
 * JCE-320: which companies have a logo image at /companies/<id>/logo.webp.
 *
 * The registry (src/data/company-logos.json) is written by the acquisition
 * pipeline (scripts/pipeline/company-logos.mjs) and keeps the provenance of
 * every logo — the official-site URL it came from and the day it was fetched —
 * so a removal request can be answered from the record, and removing a logo
 * is deleting its entry and its file. Only the id set is needed to render, and
 * it is resolved here, on the server: CompanyMark receives a boolean, so the
 * registry (a few hundred kB at full coverage) never enters a client bundle —
 * the company directory and the industry lists render cards in the browser.
 * The JSON import follows the house pattern (JCE-076): the module type is
 * `unknown`, and the shape is validated at load, not at compile time.
 */
const companyLogosSchema = z.object({
  generatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  logos: z.record(
    z.string(),
    z.object({
      sourceUrl: z.string().regex(/^https?:\/\//),
      fetchedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      kind: z.enum(["icon", "header", "og"]),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }),
  ),
});

const companyLogos = parseContent(companyLogosSchema, companyLogosJson, "src/data/company-logos.json");
const logoIds = new Set(Object.keys(companyLogos.logos));

/** Whether the company has a logo image to show beside its name (JCE-320). */
export function hasCompanyLogo(companyId: string): boolean {
  return logoIds.has(companyId);
}
