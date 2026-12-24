import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";
import type { NamesEn } from "@/lib/names-en";
import type { Company } from "@/types/company";

/**
 * SERVER ONLY (build time): the English of every name the browser tools print (JCE-355) — the companies' own English
 * names, the industries', and the filings' line labels and prefectures from the reviewed dictionary. A label the
 * dictionary does not hold is left out, and the tool shows it as filed.
 */
export function buildNamesEn(companies: Company[], industries: { id: string; name: string; nameEn: string }[], prefectures: readonly string[]): NamesEn {
  const labels: Record<string, string> = {};
  const add = (ja: string | null | undefined) => {
    if (ja && UI_DICTIONARY_EN[ja]) labels[ja] = UI_DICTIONARY_EN[ja];
  };
  for (const c of companies) {
    const latest = c.financials.reduce<Company["financials"][number] | null>((a, b) => (a && a.periodEnd >= b.periodEnd ? a : b), null);
    add(latest?.revenueLabel);
    add(latest?.netIncomeLabel);
    add(c.financialStatements?.find((s) => s.periodEnd === latest?.periodEnd)?.incomeStatement?.find((l) => l.role === "operating-income")?.label);
  }
  for (const i of industries) labels[i.name] = i.nameEn;
  for (const p of prefectures) add(p);
  return {
    companies: Object.fromEntries(companies.flatMap((c) => (c.nameEn ? [[c.id, c.nameEn]] : []))),
    labels,
  };
}
