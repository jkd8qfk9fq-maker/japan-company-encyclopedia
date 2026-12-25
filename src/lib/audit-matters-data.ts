import { companies } from "@/data/companies";
import { displayCompanyName } from "@/lib/company-name";
import { filingTables } from "@/lib/filing-tables-data";
import { isReleased } from "@/lib/release";
import type { AuditMattersData } from "./audit-matters";

const read = companies.filter((c) => isReleased(c) && filingTables[c.id]?.auditMatters);

export const auditMatters: AuditMattersData = {
  companies: read
    .map((c) => ({ c, tables: filingTables[c.id] }))
    .filter(({ tables }) => tables.auditMatters!.length > 0)
    .sort((a, b) => (a.c.code ?? "~").localeCompare(b.c.code ?? "~"))
    .map(({ c, tables }) => ({ id: c.id, name: displayCompanyName(c.name), industry: c.industries[0]?.industryId ?? null, periodEnd: tables.periodEnd, titles: tables.auditMatters! })),
};
export const auditMattersRead = read.length;
