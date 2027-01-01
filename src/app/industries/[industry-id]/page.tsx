import Image from "next/image";
import { OG_IMAGES } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdSlot } from "@/components/ads/ad-slot";
import { CompanySection } from "@/components/company/company-section";
import { PremiumGate } from "@/components/company/premium-gate";
import { SectionTabs, type SectionLink } from "@/components/navigation/section-tabs";
import { INDUSTRY_IMAGES } from "@/assets/industries";
import { IndustryCompanyList } from "@/components/industry/industry-company-list";
import { IndustryFiguresBlock } from "@/components/industry/industry-figures";
import { JobPath } from "@/components/industry/job-path";
import { IndustryNetwork } from "@/components/industry/industry-network";
import { ValueChain } from "@/components/industry/value-chain";
import { RichText } from "@/components/rich-text/rich-text";
import { SourceList } from "@/components/sources/source-list";
import { toIndustryCompanyItem } from "@/lib/industry-company-list";
import { toCompanySummary } from "@/lib/company-summary";
import { listIndustryPages } from "@/lib/industries";
import { buildIndustryFigures } from "@/lib/industry-figures";
import { indicatorIndex, indicatorsForIndustry } from "@/lib/indicators";
import { buildIndustryMap } from "@/lib/industry-map";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { companyRepository, featureRepository, industryRepository } from "@/lib/repositories";
import { toPlainText } from "@/lib/rich-text";
import { formatDateJa } from "@/lib/utils/format";
import type { IndustryId } from "@/types/company";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { ContentText } from "@/components/i18n/content-text";
import { PageAnnotations } from "@/components/annotations/page-annotations";
import { CompanyLogoNote } from "@/components/company/company-logo-note";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await listIndustryPages()).map((i) => ({ "industry-id": i.id }));
}

async function load(id: string) {
  const pages = await listIndustryPages();
  const listing = pages.find((p) => p.id === id);
  if (!listing) return null;
  const industryId = listing.id as IndustryId;
  const [industry, companies, features, all] = await Promise.all([
    industryRepository.get(industryId),
    companyRepository.listByIndustry(industryId),
    featureRepository.listByIndustry(industryId),
    companyRepository.list(),
  ]);
  const data = buildIndustryFigures(all);
  const figures = data.industries.find((i) => i.id === industryId) ?? null;
  const index = data.index.industries.find((i) => i.id === industryId) ?? null;
  const assetsIndex = data.indexes.totalAssets.industries.find((i) => i.id === industryId) ?? null;
  const employeesIndex = data.indexes.employees.industries.find((i) => i.id === industryId) ?? null;
  const beside = index
    ? indicatorsForIndustry(industryId).flatMap(({ indicator, note }) => {
        const series = indicatorIndex(indicator, index);
        return series ? [{ indicator, note, series }] : [];
      }).slice(0, MAX_BESIDE)
    : [];
  return { listing, industry, companies, features, map: buildIndustryMap(all), figures, reference: data.reference, index, indexAll: data.index.all, assetsIndex, employeesIndex, beside };
}

/** Two charts of three; every match is on the company pages and the indicators' own. */
const MAX_BESIDE = 6;

export async function generateMetadata({ params }: PageProps<"/industries/[industry-id]">): Promise<Metadata> {
  const data = await load((await params)["industry-id"]);
  if (!data) return {};
  const name = INDUSTRY_LABELS[data.listing.id].name;
  const description = data.industry
    ? toPlainText(data.industry.description).slice(0, 120)
    : `${name}業界に属する日本の上場企業。`;
  return {
    title: `${name}業界の仕組み`,
    description,
    alternates: { canonical: `/industries/${data.listing.id}` },
    openGraph: { images: OG_IMAGES, title: `${name}業界の仕組み`, description, url: `/industries/${data.listing.id}` },
  };
}

export default async function IndustryPage({ params }: PageProps<"/industries/[industry-id]">) {
  const data = await load((await params)["industry-id"]);
  if (!data) notFound();
  const { listing, industry, companies, features, map, figures, reference, index, indexAll, assetsIndex, employeesIndex, beside } = data;
  const sells = map.flows.filter((f) => f.from === listing.id);
  const buys = map.flows.filter((f) => f.to === listing.id && f.from !== listing.id);
  const name = (id: string) => map.industries.find((i) => i.id === id)?.name ?? id;
  const links = industry?.links ?? [];
  const hasConnections = sells.length + buys.length + links.length > 0;

  // Tabs, at every width (operator request, 2026-10-20): what the industry is, who is in it, who it trades with.
  // JCE-238: the tab order follows the panels' order in the document.
  const sections: SectionLink[] = [
    { id: "about", label: <T m={{ ja: "仕組み", en: "How it works" }} /> },
    { id: "companies", label: `企業 ${companies.length}` },
    ...(figures ? [{ id: "figures", label: <T m={{ ja: "数字", en: "Numbers" }} /> }] : []),
    ...(hasConnections ? [{ id: "connections", label: <T m={{ ja: "つながり", en: "Connections" }} /> }] : []),
    ...(features.length > 0 ? [{ id: "features", label: <T m={{ ja: "特集", en: "Features" }} /> }] : []),
  ];

  const topFiscalYear = figures?.fiscalYears[0] ?? null;

  return (
    <article data-industry={listing.id}>
      {/* 2026-11-23 (JCE-099): the industry's photograph is the header's ground — one image, not a band in the
          first tab — so the tabs and the explanation start within a phone's first screen. */}
      <header className="industry-hero relative overflow-hidden border-b border-border">
        <Image src={INDUSTRY_IMAGES[listing.id]} alt="" fill priority placeholder="blur" sizes="100vw" className="object-cover opacity-40" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-background/30 via-background/70 to-background" />
        <div className="relative mx-auto max-w-6xl px-5 pt-2 pb-2 md:px-8 md:pt-10 md:pb-8">
          {/* JCE-295: the English wordmark rides the breadcrumb line's right end instead of
              its own row, and the "see all companies" link is gone (the 企業 tab carries it),
              so the explanation starts inside a phone's first screen. */}
          <p className="flex items-baseline justify-between gap-4 text-xs tracking-[0.18em] text-muted-foreground">
            <span className="rounded-full glass-button px-3 py-1">
              <Link href="/industries" className="hover:text-foreground hover:underline">
                <T m={{ ja: "業界", en: "Industry" }} />
              </Link>{" "}
              ／ <L s={listing.name} />
            </span>
            <span className="wordmark text-right break-words" aria-hidden>
              {listing.nameEn}
            </span>
          </p>
          <h1 className="mt-1 font-serif text-2xl leading-tight font-semibold md:text-[2.25rem]"><span data-l="ja"><L s={listing.name} />業界</span><span data-l="en"><L s={listing.name} /> industry</span></h1>
          {/* JCE-249: the scope line (period, coverage, source) left the first screen at the
              operator's request (2026-12-09) and sits in the annotations at the very bottom
              instead. The industry's make-up is hidden behind a tap-to-open disclosure, so
              the first screen is the name and a company to look at. */}
          {industry && industry.categories.length > 0 && (
            <details className="group mt-0 max-w-3xl md:mt-1">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-xs font-semibold tracking-[0.12em] text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                <T m={{ ja: "業界の構成", en: "How the industry is made up" }} />
                <span className="font-normal tracking-normal group-open:hidden"><T m={{ ja: "を見る ＋", en: " — show +" }} /></span>
                <span className="hidden font-normal tracking-normal group-open:inline"><T m={{ ja: "を閉じる －", en: " — hide −" }} /></span>
              </summary>
              <p className="mt-1 text-sm leading-6">
                {industry.categories.map((category, i) => (
                  <span key={category.id}>
                    {i > 0 && <span aria-hidden className="mx-1 text-muted-foreground">{industry.structure === "chain" ? "→" : "・"}</span>}
                    <ContentText text={category.name} />
                  </span>
                ))}
              </p>
            </details>
          )}
        </div>
      </header>

      <SectionTabs sections={sections} containerId="industry-tabs" tabbed="always" compact />

      <div id="industry-tabs">
        {/* JCE-296: the first panel is compacted so the production-stage cards start in the first screen. JCE-080: the first panel under the tabs gives up the section's full top padding — the tabs already separate it from the header. */}
        <CompanySection id="about" title={industry?.structure === "chain" ? "業界の流れ" : "業界の仕組み"} className="pt-3.5 md:pt-12" contentClassName="mt-2.5 md:mt-9">
          {industry ? (
            <div>
              {/* 2026-11-25 (operator): the full explanation pushed the flow diagram below the first screen. It is
                  shown as three lines in a smaller size and opens in place, so the diagram is what the reader meets. */}
              <details className="group max-w-3xl">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <p className="line-clamp-2 text-sm leading-[1.7] group-open:line-clamp-none md:line-clamp-3 md:text-base md:leading-[1.85]">
                    <RichText text={industry.description} />
                  </p>
                  <span className="inline-flex min-h-11 items-center md:mt-1 md:min-h-8 gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                    <span className="group-open:hidden"><T m={{ ja: "続きを読む ＋", en: "Read more +" }} /></span>
                    <span className="hidden group-open:inline"><T m={{ ja: "閉じる －", en: "Close −" }} /></span>
                  </span>
                </summary>
              </details>
              {industry.categories.length > 0 && (
                <div className="mt-0.5 md:mt-6">
                  <ValueChain industry={industry} companies={companies} annotations="collected" />
                </div>
              )}
            </div>
          ) : (
            <p className="mt-6 max-w-3xl text-[0.9375rem] leading-7 text-muted-foreground">
              <T m={{ ja: "この業界の工程の解説は、出典を確認したうえで準備中です。下の図は、掲載企業の有価証券報告書に書かれた取引の関係から描いています。", en: "An explanation of this industry's processes is in preparation, pending source verification. The diagram below is drawn from the business relationships described in the annual securities reports of the companies listed." }} />
            </p>
          )}

          <div className="mt-14">
            <h3 className="seal-mark font-serif text-xl font-semibold"><T m={{ ja: "企業と、つながる業界", en: "Companies and connected industries" }} /></h3>
            <div className="mt-6">
              <IndustryNetwork industryId={listing.id} data={map} />
            </div>
          </div>
          {companies.length > 0 && <JobPath industryName={listing.name} industryId={listing.id as IndustryId} companies={companies} />}
          {industry && <p className="figures mt-10 text-xs text-muted-foreground"><span data-l="ja">最終更新 <F s={formatDateJa(industry.updatedAt)} /></span><span data-l="en">Last updated <F s={formatDateJa(industry.updatedAt)} /></span></p>}
        </CompanySection>

        <CompanySection id="companies" eyebrow="Companies" title={`${listing.name}業界の企業`}>
          <p className="mb-4"><a href={`/industries/compare/#c=${listing.id}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-medium hover:border-foreground"><T m={{ ja: "この業界の会社を数字で比べる", en: "Compare this industry’s companies by figures" }} /></a></p>
          {/* `companies` is listByIndustry: every company related to this industry, including ones whose
              primary industry is another (the figures block below counts primary industry only). */}
          <p className="mb-4 text-xs leading-5 text-muted-foreground">
            <T m={{ ja: "この業界に関係する企業を表示しています（主たる業界が他の業界の企業を含みます）。", en: "This list shows every company related to this industry, including companies whose primary industry is another one." }} />
          </p>
          {companies.length > 0 ? (
            <IndustryCompanyList items={companies.map((company) => toIndustryCompanyItem(company, toCompanySummary(company)))} />
          ) : (
            <p className="text-muted-foreground"><T m={{ ja: "この業界の企業はまだ掲載していません。", en: "No companies in this industry have been listed yet." }} /></p>
          )}
        </CompanySection>

        {/* The industry's figures (JCE-041): sums and ratios of the members' printed figures, computed at build time. */}
        {figures && (
          <CompanySection
            id="figures"
            eyebrow="Figures"
            title={`${listing.name}業界の数字`}
            lead={`主たる業界がこの業界の掲載企業${figures.companies}社の有価証券報告書の数値を足し合わせたものです。推定はしていません。`}
            tone="paper"
          >
            {/* Premium since JCE-051 (operator, 2026-11-15). */}
            <PremiumGate
              title={`${figures.name}業界の数字`}
              returnAnchor="figures"
              teaser={`${figures.name}業界の掲載企業${figures.companies}社について、売上高・純利益・総資産・従業員数の合計と、純利益率・自己資本比率・1人あたり売上高などの全業界との比較、会社ごと・規模別・国内外の構成（円グラフ）、5期の推移（指数）、売上高・従業員数・総資産の大きい順を読めます。`}
            >
              <IndustryFiguresBlock figures={figures} reference={reference} index={index} all={indexAll} assetsIndex={assetsIndex} employeesIndex={employeesIndex} beside={beside} />
            </PremiumGate>
          </CompanySection>
        )}

        {hasConnections && (
          <CompanySection
            id="connections"
            eyebrow="Connections"
            title={<T m={{ ja: "どの業界と取引している？", en: "Which industries does it trade with?" }} />}
            lead={<T m={{ ja: "業界として何を仕入れ、どこへ売るかと、掲載企業の有価証券報告書に「仕入先」「顧客」として書かれた企業どうしの関係。", en: "What the industry buys and where it sells, and the relationships between companies described as \"suppliers\" and \"customers\" in the annual securities reports of listed companies." }} />}
          >
            {industry && links.length > 0 && (
              <div className="mb-10 grid gap-8 md:grid-cols-2">
                {[
                  { title: <T m={{ ja: "仕入れる元の業界", en: "Industries it buys from" }} />, direction: "from" as const },
                  { title: <T m={{ ja: "売る先の業界", en: "Industries it sells to" }} />, direction: "to" as const },
                ].map((side) => {
                  const rows = links.filter((l) => l.direction === side.direction);
                  return rows.length > 0 ? (
                    <div key={side.direction}>
                      <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">{side.title}</h3>
                      <ul className="mt-3 divide-y divide-border border-y border-border">
                        {rows.map((link) => (
                          <li key={link.industryId} className="py-3">
                            <Link href={`/industries/${link.industryId}`} className="font-serif font-semibold hover:underline">
                              <T m={{ ja: INDUSTRY_LABELS[link.industryId].name, en: INDUSTRY_LABELS[link.industryId].nameEn }} />
                            </Link>
                            <p className="mt-1 text-sm leading-6">
                              <RichText text={link.description} />
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null;
                })}
              </div>
            )}
            <div className="grid gap-8 md:grid-cols-2">
              {[
                { title: <T m={{ ja: "この業界から売る先", en: "Where this industry sells" }} />, flows: sells, other: (f: (typeof sells)[number]) => f.to },
                { title: <T m={{ ja: "この業界が仕入れる元", en: "Where this industry buys" }} />, flows: buys, other: (f: (typeof sells)[number]) => f.from },
              ].map((side, sideIndex) =>
                side.flows.length > 0 ? (
                  <div key={sideIndex}>
                    <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">{side.title}</h3>
                    <ul className="mt-3 divide-y divide-border border-y border-border">
                      {side.flows.map((flow) => (
                        <li key={`${flow.from}>${flow.to}`} className="py-3">
                          <p className="flex items-baseline justify-between gap-3">
                            <Link href={`/industries/${side.other(flow)}`} className="font-serif font-semibold hover:underline">
                              {name(side.other(flow))}
                            </Link>
                            <span className="figures text-xs text-muted-foreground"><span data-l="ja">{flow.pairs.length}組</span><span data-l="en">{`${flow.pairs.length} pairs`}</span></span>
                          </p>
                          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                            {flow.pairs.map((pair) => (
                              <li key={`${pair.sellerId}>${pair.buyerId}`}>
                                <Link href={`/companies/${pair.sellerId}`} className="link-ink">
                                  {pair.sellerName}
                                </Link>
                                {" → "}
                                <Link href={`/companies/${pair.buyerId}`} className="link-ink">
                                  {pair.buyerName}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
            </div>
            <Link href="/industries#map" className="mt-6 inline-flex min-h-11 items-center text-sm link-ink">
              <T m={{ ja: "産業マップで全体を見る", en: "See the whole picture on the industry map" }} />
            </Link>
          </CompanySection>
        )}

        {features.length > 0 && (
          <CompanySection id="features" eyebrow="Feature" title={<T m={{ ja: "特集", en: "Features" }} />}>
            <ul className="border-t border-foreground">
              {features.map((feature) => (
                <li key={feature.id} className="border-b border-border">
                  <Link href={`/features/${feature.id}`} className="block py-6 font-serif text-xl font-semibold hover:underline">
                    <L s={feature.title} />
                  </Link>
                </li>
              ))}
            </ul>
          </CompanySection>
        )}
      </div>

      <AdSlot placement="industry-inline" />

      {/* JCE-249: period, coverage and source, moved from the first screen to the
          annotations at the very bottom (the 2026-12-08 aggregation policy). */}
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <PageAnnotations
          title={<T m={{ ja: "注釈・出典", en: "Notes and sources" }} />}
          groups={[
            ...(industry
              ? [
                  {
                    id: "annotations-industry-about",
                    title: <T m={{ ja: "業界の仕組み・分類", en: "How this industry works and its categories" }} />,
                    notes: [
                      <span key="about">
                        <T m={{ ja: "業界の解説：", en: "Industry explanation: " }} />
                        <SourceList sources={industry.sources} sourceIds={industry.sourceIds} />
                      </span>,
                      ...industry.categories
                        .filter((category) => category.sourceIds && category.sourceIds.length > 0)
                        .map((category) => (
                          <span key={category.id}>
                            <ContentText text={category.name} />
                            <T m={{ ja: "：", en: ": " }} />
                            <SourceList sources={industry.sources} sourceIds={category.sourceIds} />
                          </span>
                        )),
                    ],
                  },
                  ...(links.length > 0
                    ? [
                        {
                          id: "annotations-industry-links",
                          title: <T m={{ ja: "つながる業界", en: "Connected industries" }} />,
                          notes: links
                            .filter((link) => link.sourceIds && link.sourceIds.length > 0)
                            .map((link) => (
                              <span key={`${link.direction}-${link.industryId}`}>
                                <T m={{ ja: INDUSTRY_LABELS[link.industryId].name, en: INDUSTRY_LABELS[link.industryId].nameEn }} />
                                <T m={{ ja: "：", en: ": " }} />
                                <SourceList sources={industry.sources} sourceIds={link.sourceIds} />
                              </span>
                            )),
                        },
                      ]
                    : []),
                ]
              : []),
            {
              id: "annotations-industry-scope",
              title: <T m={{ ja: "対象期・対象・出典", en: "Period, coverage and source" }} />,
              notes: [
                ...(topFiscalYear
                  ? [
                      <T
                        key="period"
                        m={{
                          ja: `対象期：主たる業界の各社の最新期（決算期は会社により異なり、最多は${topFiscalYear.fiscalYear}・${topFiscalYear.companies.toLocaleString("ja-JP")}社）`,
                          en: `Period: latest period of each company whose primary industry this is (fiscal year-ends vary; most common: ${topFiscalYear.fiscalYear}, ${topFiscalYear.companies.toLocaleString("en-US")} companies)`,
                        }}
                      />,
                    ]
                  : []),
                <T
                  key="coverage"
                  m={{
                    ja: figures
                      ? `対象：この業界に関係する掲載企業${companies.length.toLocaleString("ja-JP")}社（主たる業界がこの業界の企業${figures.companies.toLocaleString("ja-JP")}社）`
                      : `対象：この業界に関係する掲載企業${companies.length.toLocaleString("ja-JP")}社`,
                    en: figures
                      ? `Coverage: ${companies.length.toLocaleString("en-US")} listed companies related to this industry (${figures.companies.toLocaleString("en-US")} whose primary industry this is)`
                      : `Coverage: ${companies.length.toLocaleString("en-US")} listed companies related to this industry`,
                  }}
                />,
                <T key="source" m={{ ja: "出典：有価証券報告書（EDINET）", en: "Source: annual securities reports (EDINET)" }} />,
                <CompanyLogoNote key="company-logos" />,
                <T
                  key="company-list-sort"
                  m={{
                    ja: "企業一覧の並び替え：各社最新期の有価証券報告書の印字値による降順で、対象期は会社ごとに異なります。売上高・純利益・総資産の見出しは各社の印字ラベル（売上収益など）をそのまま使い、従業員数は連結、平均年間給与と平均年齢は提出会社の印字値です。値のない会社は末尾に置きます。順位はこの業界の中での位置で、優劣を示すものではありません。",
                    en: "Company list sorting: descending by each company's latest printed figure in its annual securities report; periods differ by company. Revenue, net income and total assets keep each filer's printed label, employees are consolidated, and average salary and age are the filing company's printed figures. Companies without a figure sit at the end. Rank is a position within this industry, not a judgment.",
                  }}
                />,
              ],
            },
          ]}
        />
      </div>
    </article>
  );
}
