import shard0Json from "@/data/filing-tables-0.json";
import shard1Json from "@/data/filing-tables-1.json";
import shard2Json from "@/data/filing-tables-2.json";
import shard3Json from "@/data/filing-tables-3.json";
import { companies } from "@/data/companies";
import { filingTablesSchema, parseContent } from "@/lib/content/schemas";
import { isReleased } from "@/lib/release";
import type { Company } from "@/types/company";
import type { FilingHolding, FilingTables, FilingTablesData } from "@/types/filing-tables";

/** Read at build time by the company page only; never import it from a client component (5MB). */
const shards = [shard0Json, shard1Json, shard2Json, shard3Json] as unknown as FilingTablesData[];

const registered = parseContent(
  filingTablesSchema,
  { companies: Object.assign({}, ...shards.map((s) => s.companies)) },
  "src/data/filing-tables-<n>.json",
).companies;

/** A correction applied since the tables were read replaces the filing the entry cites; tables of the old one are not shown. */
export const filingTables: Record<string, FilingTables> = Object.fromEntries(
  companies.flatMap((c) => {
    const tables = registered[c.id];
    return tables && c.sources.some((s) => (s.docId ?? s.url ?? "").includes(tables.docId)) ? [[c.id, tables]] : [];
  }),
);
export const registeredTableCount = Object.keys(registered).length;

/**
 * A legal name for comparison: spelling variants of the same characters only. Where 株式会社 stands is kept, because
 * 株式会社東名 and 東名株式会社 are two companies.
 */
export const legalNameKey = (name: string): string =>
  name.normalize("NFKC").replace(/\s+/g, "").replace(/\(株\)/g, "株式会社").replace(/[‐‑–―−ー-]/g, "ー").toLowerCase();

const byLegalName = new Map<string, Company | null>();
for (const company of companies) {
  if (!company.officialName || !/株式会社/.test(company.officialName)) continue;
  const key = legalNameKey(company.officialName);
  // Two entries of one name: neither is linked.
  byLegalName.set(key, byLegalName.has(key) ? null : company);
}

/** The released entry a printed name is, only when the whole legal name is the same. */
export function entryNamed(printed: string): Company | null {
  const company = byLegalName.get(legalNameKey(printed)) ?? null;
  return company && isReleased(company) ? company : null;
}

export type NamedBy = { company: Company; periodEnd: string; docId: string };
const namedAsCustomer = new Map<string, (NamedBy & { amount: number })[]>();
const heldBy = new Map<string, (NamedBy & { holding: FilingHolding })[]>();
for (const company of companies.filter(isReleased)) {
  const tables = filingTables[company.id];
  if (!tables) continue;
  const by = { company, periodEnd: tables.periodEnd, docId: tables.docId };
  for (const { name, amount } of tables.customers ?? []) {
    const id = entryNamed(name)?.id;
    if (id && id !== company.id) namedAsCustomer.set(id, [...(namedAsCustomer.get(id) ?? []), { ...by, amount }]);
  }
  for (const holding of tables.holdings ?? []) {
    const id = entryNamed(holding.name)?.id;
    if (id && id !== company.id && holding.amount !== null) heldBy.set(id, [...(heldBy.get(id) ?? []), { ...by, holding }]);
  }
}

/**
 * The PDFs that print the tables. A correction's PDF often prints only what it corrected, while its data carries the
 * whole report, so the original filing stands beside it (JCE-368); null when no original is on file.
 */
export type PrintedIn = { original: string | null; correction: string | null };

export type CompanyFilingTables = {
  own: (FilingTables & { printedIn: PrintedIn }) | null;
  /** Companies whose filings name this one as a main customer, and those that hold its shares: largest amount first. */
  sellers: (NamedBy & { amount: number })[];
  holders: (NamedBy & { holding: FilingHolding })[];
};

function printedIn(companyId: string, docId: string): PrintedIn {
  const sources = companies.find((c) => c.id === companyId)?.sources ?? [];
  const cited = sources.find((s) => (s.docId ?? s.url ?? "").includes(docId));
  if (!cited?.title.startsWith("訂正")) return { original: docId, correction: null };
  return { original: sources.find((s) => s.id === `${cited.id}-original`)?.docId ?? null, correction: docId };
}

export function filingTablesOf(companyId: string): CompanyFilingTables {
  const own = filingTables[companyId];
  return {
    own: own ? { ...own, printedIn: printedIn(companyId, own.docId) } : null,
    sellers: [...(namedAsCustomer.get(companyId) ?? [])].sort((a, b) => b.amount - a.amount),
    holders: [...(heldBy.get(companyId) ?? [])].sort((a, b) => (b.holding.amount ?? 0) - (a.holding.amount ?? 0)),
  };
}
