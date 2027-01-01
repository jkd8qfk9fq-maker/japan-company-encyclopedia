import { createHash } from "node:crypto";
import { METRIC_CHANGES, REPORT_CHANGES } from "@/lib/metric-changes";

const changes = [...METRIC_CHANGES, ...REPORT_CHANGES];
/** The day a definition last changed, and how many changes there have been: tests/metric-changes.test.ts makes every change leave one. */
export const CALCULATION_VERSION = `${changes.map((c) => c.on).sort().at(-1)}-${changes.length}`;

/**
 * The number printed on a report (JCE-469): the same entry, the same computed results and the same definitions give the same
 * number, and any one of them changing gives another. The results are in it, not only the entry, because a position in the
 * industry also moves when another company files. Nothing is stored: a printed report is checked by computing it again.
 * SERVER ONLY.
 */
export function resultId(...inputs: unknown[]): string {
  const hex = createHash("sha256").update(JSON.stringify([CALCULATION_VERSION, ...inputs])).digest("hex").slice(0, 12).toUpperCase();
  return hex.match(/.{4}/g)!.join("-");
}
