import { companies } from "@/data/companies";
import { isReleased } from "@/lib/release";
import type { Company } from "@/types/company";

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
