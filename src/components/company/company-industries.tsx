import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RichText } from "@/components/rich-text/rich-text";
import { companyRepository, industryRepository } from "@/lib/repositories";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import type { Company } from "@/types/company";
import { T } from "@/components/i18n/t";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { orderPeersByPlacement } from "@/lib/industry-categories";
import { L } from "@/components/i18n/label";

/**
 * "業界" — where the company sits. For an industry whose structure has been
 * researched, the reader sees the stage the company occupies; for one that has
 * not, only the label and its other companies. Either way the section links
 * into the industry, closing the Company → Industry → Company loop.
 */
export async function CompanyIndustries({ company }: { company: Company }) {
  const entries = await Promise.all(
    company.industries.map(async (ref) => {
      const industry = await industryRepository.get(ref.industryId);
      const peers = (await companyRepository.listByIndustry(ref.industryId)).filter((c) => c.id !== company.id);
      const placements = industry?.categories.filter((c) => c.companyIds.includes(company.id)) ?? [];
      // JCE-240: companies placed in the same category first — placement is the only reason.
      const sameCategory = new Set(placements.flatMap((c) => c.companyIds));
      return { ref, industry, peers: orderPeersByPlacement(peers, sameCategory), placements };
    }),
  );

  return (
    <ul className="grid gap-6 md:grid-cols-2">
      {entries.map(({ ref, industry, peers, placements }) => (
        <li key={ref.industryId} className="flex flex-col rounded-md border border-border p-6 md:p-8">
          <p className="eyebrow" aria-hidden>
            {INDUSTRY_LABELS[ref.industryId].nameEn}
          </p>
          <h3 className="mt-2 font-serif text-2xl font-semibold">
            <T m={{ ja: INDUSTRY_LABELS[ref.industryId].name, en: INDUSTRY_LABELS[ref.industryId].nameEn }} />
            {ref.primary && <span className="ml-3 align-middle text-xs font-normal text-muted-foreground"><T m={{ ja: "主な業界", en: "Main industries" }} /></span>}
          </h3>

          {placements.length > 0 && industry && (
            <div className="mt-5">
              <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground"><T m={{ ja: "業界の中での位置", en: "Position within the industry" }} /></p>
              <ol className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                {[
                  ...industry.categories.filter((c) => c.role !== "input"),
                  ...industry.categories.filter((c) => c.role === "input"),
                ].map((category, i, all) => {
                  const firstInput = category.role === "input" && all[i - 1]?.role !== "input";
                  const here = placements.some((p) => p.id === category.id);
                  return (
                    <li key={category.id} className="flex items-center gap-2">
                      {i > 0 && industry.structure === "chain" && category.role !== "input" && (
                        <ArrowRight aria-hidden className="arrow-icon size-3 text-muted-foreground" />
                      )}
                      {firstInput && <span className="ml-2 text-xs text-muted-foreground"><T m={{ ja: "支える産業：", en: "Industries it supports:" }} /></span>}
                      <TrackedLink
                        external={false}
                        event="company_to_industry"
                        href={`/industries/${ref.industryId}#stage-${category.id}`}
                        className={
                          here
                            ? "inline-flex min-h-8 items-center rounded-full bg-foreground px-3 py-1 text-background"
                            : "inline-flex min-h-8 items-center rounded-full border border-border px-3 py-1 text-muted-foreground hover:border-foreground hover:text-foreground"
                        }
                      >
                        <L s={category.name} />
                        {here && <span className="sr-only"><span data-l="ja">（<L s={company.name} />はここ）</span><span data-l="en">(<L s={company.name} /> is here)</span></span>}
                      </TrackedLink>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {industry && (
            <p className="mt-5 line-clamp-3 text-[0.9375rem] leading-7 text-muted-foreground">
              <RichText text={industry.description} />
            </p>
          )}

          {peers.length > 0 && (
            <div className="mt-5">
              <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground"><T m={{ ja: "同じ業界の企業", en: "Companies in the same industry" }} />{placements.length > 0 && <span className="ml-2 font-normal tracking-normal"><T m={{ ja: "（同じ分類の企業を先に表示）", en: "(same category first)" }} /></span>}</p>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {peers.slice(0, 6).map((peer) => (
                  <li key={peer.id}>
                    <Link href={`/companies/${peer.id}`} className="link-ink">
                      <L s={peer.name} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {industry?.links && industry.links.length > 0 && (
            <div className="mt-5">
              <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground"><T m={{ ja: "つながる業界", en: "Connected industries" }} /></p>
              <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
                {industry.links.map((link) => (
                  <li key={`${link.direction}-${link.industryId}`}>
                    <TrackedLink
                      external={false}
                      event="company_to_industry"
                      href={`/industries/${link.industryId}`}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border px-3 py-1 hover:border-foreground"
                    >
                      <span className="text-xs text-muted-foreground">
                        <T m={link.direction === "from" ? { ja: "仕入れる元", en: "Buys from" } : { ja: "売る先", en: "Sells to" }} />
                      </span>
                      <T m={{ ja: INDUSTRY_LABELS[link.industryId].name, en: INDUSTRY_LABELS[link.industryId].nameEn }} />
                    </TrackedLink>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <TrackedLink
            external={false}
            event="company_to_industry"
            href={`/industries/${ref.industryId}`}
            className="mt-auto inline-flex min-h-11 items-center gap-1.5 pt-6 text-sm font-medium"
          >
            <span data-l="ja"><T m={{ ja: INDUSTRY_LABELS[ref.industryId].name, en: INDUSTRY_LABELS[ref.industryId].nameEn }} />業界を見る
            <ArrowRight className="arrow-icon size-4" aria-hidden /></span><span data-l="en"><T m={{ ja: INDUSTRY_LABELS[ref.industryId].name, en: INDUSTRY_LABELS[ref.industryId].nameEn }} />View the industry<ArrowRight className="arrow-icon size-4" aria-hidden /></span>
          </TrackedLink>
        </li>
      ))}
    </ul>
  );
}
