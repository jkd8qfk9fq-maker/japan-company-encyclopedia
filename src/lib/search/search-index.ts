import { listIndustryPages } from "@/lib/industries";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { companyIdentifierRepository, companyRepository, featureRepository, industryRepository, termRepository } from "@/lib/repositories";
import { toPlainText } from "@/lib/rich-text";
import { normalizeForSearch } from "./normalize";
import type { SearchEntry } from "./search";

/**
 * Built on the server at build time and sent to /search as data, so typing
 * never waits on the network — including offline. Only titles, one-line
 * subtitles and match text are included, never whole entries.
 */
export async function buildSearchIndex(): Promise<SearchEntry[]> {
  const [companies, industryPages, industries, terms, features, registered] = await Promise.all([
    companyRepository.list(),
    listIndustryPages(),
    industryRepository.list(),
    termRepository.list(),
    featureRepository.list(),
    companyRepository.list().then(async (list) => new Map(await Promise.all(list.map(async (c) => [c.id, await companyIdentifierRepository.get(c.id)] as const)))),
  ]);
  const researched = new Map(industries.map((i) => [i.id, i]));
  // JCE-242: the industries and process/category names a company is placed in, for matching only — so
  // 「部品」 or 「完成車の製造」 finds the companies placed there without knowing a company name. Nothing
  // new is displayed; placements are the researched ones already shown on industry and company pages.
  const placedIn = new Map<string, string[]>();
  for (const industry of industries) {
    for (const category of industry.categories) {
      for (const companyId of category.companyIds) {
        const names = placedIn.get(companyId) ?? [];
        names.push(industry.name, category.name);
        placedIn.set(companyId, names);
      }
    }
  }

  return [
    ...companies.map((c): SearchEntry => ({
      kind: "company",
      id: c.id,
      title: c.name,
      subtitle: c.description ? toPlainText(c.description) : `${c.officialName}（証券コード${c.code}）`,
      meta: [c.code, INDUSTRY_LABELS[(c.industries.find((r) => r.primary) ?? c.industries[0])?.industryId]?.name].filter(Boolean).join("・"),
      href: `/companies/${c.id}`,
      sortKey: c.name,
      keys: [c.name, c.officialName, c.nameEn ?? "", c.shortNameEn ?? "", c.code, registered.get(c.id)?.currentName ?? ""].filter(Boolean).map(normalizeForSearch),
      haystack: normalizeForSearch(
        [
          c.name,
          c.officialName,
          // A reader may know the company by the name it had: 「マルハニチロ」 finds Umios.
          c.officialNameNote,
          c.nameEn,
          c.nameEnNote,
          c.shortNameEn,
          c.code,
          // The name on the register today, and the numbers other registers know the company by (JCE-359).
          registered.get(c.id)?.currentName,
          registered.get(c.id)?.currentNameEn,
          c.edinetCode,
          c.corporateNumber,
          ...c.industries.map((r) => INDUSTRY_LABELS[r.industryId]?.name ?? ""),
          ...(placedIn.get(c.id) ?? []),
          ...c.businesses.flatMap(function names(b): string[] {
            return [b.name, b.shortName ?? "", ...(b.products ?? []), ...(b.children ?? []).flatMap(names)];
          }),
        ]
          .filter(Boolean)
          .join(" "),
      ),
    })),
    ...industryPages.map((i): SearchEntry => {
      const detail = researched.get(i.id);
      return {
        kind: "industry",
        id: i.id,
        title: `${i.name}業界`,
        subtitle: detail ? toPlainText(detail.description) : `${i.companyCount}社を掲載`,
        href: `/industries/${i.id}`,
        sortKey: INDUSTRY_LABELS[i.id].reading,
        keys: [i.name, i.nameEn].map(normalizeForSearch),
        haystack: normalizeForSearch([i.name, i.nameEn, ...(detail?.categories.map((c) => c.name) ?? [])].join(" ")),
      };
    }),
    ...terms.map((t): SearchEntry => ({
      kind: "term",
      id: t.id,
      title: t.term,
      subtitle: t.description,
      href: `/terms#${t.id}`,
      sortKey: t.reading ?? t.term,
      keys: [t.term, t.reading ?? ""].filter(Boolean).map(normalizeForSearch),
      haystack: normalizeForSearch([t.term, t.reading ?? "", t.description].join(" ")),
    })),
    ...features.map((f): SearchEntry => ({
      kind: "feature",
      id: f.id,
      title: f.title,
      subtitle: f.subtitle ?? "",
      href: `/features/${f.id}`,
      sortKey: f.title,
      keys: [f.title].map(normalizeForSearch),
      haystack: normalizeForSearch([f.title, f.subtitle ?? ""].join(" ")),
    })),
  ];
}
