import Link from "next/link";
import { AdSlot } from "@/components/ads/ad-slot";
import type { Company, RelationshipKind } from "@/types/company";
import type { Revision } from "@/types/revision";
import { announcementRepository, brandCatalogRepository, businessDetailRepository, companyRepository, filingTablesRepository, gbizPatentSubsidyRepository, gbizRecordsRepository, largeHoldingsRepository, meetingVotesRepository, shareholderRepository, websiteRepository, workplaceFactsRepository } from "@/lib/repositories";
import { formatDateJa } from "@/lib/utils/format";
import { companyMetrics } from "@/lib/company-metrics";
import { financialDeepDive } from "@/lib/financial-deep-dive";
import { industryComparison } from "@/lib/industry-comparison";
import { buildValueChain } from "@/lib/value-chain";
import { SourceList } from "@/components/sources/source-list";
import { PredictionPanel } from "@/components/engagement/prediction-panel";
import { predictionDataFor } from "@/lib/predictions";
import { BusinessList, businessListAnnotations } from "./business-list";
import { BusinessModel, businessModelAnnotations } from "./business-model";
import { BusinessStructure, businessStructureAnnotations } from "./business-structure";
import { CompanyDetail, type DetailSectionDef } from "./company-detail/company-detail";
import { buildCompanyDetailData } from "./company-detail/detail-data";
import { CompanySnapshot } from "./company-snapshot";
import { ShareActions } from "./share-actions";
import { PushCompanyToggle } from "@/components/engagement/push-controls";
import { Columns3, ExternalLink, Flag } from "lucide-react";
import { SITE_NAME, siteUrl } from "@/lib/site";
import { CompanyIndustries } from "./company-industries";
import { CompanyMetrics, companyMetricsAnnotations } from "./company-metrics";
import { CompanySection } from "./company-section";
import { ConnectionMap, placeConnections } from "./connection-map";
import { ConnectionNetwork } from "./connection-network";
import { FinancialSection, financialSectionAnnotations } from "./financial-section";
import { LinkedIndicators } from "./linked-indicators";
import { CompanySensitivitySection } from "./company-sensitivity";
import { LongHistorySection, longHistoryAnnotations } from "./long-history-section";
import { FinancialSummaryRow, financialSummaryAnnotations } from "./financial-summary";
import { financialSummary } from "@/lib/financial-summary";
import { quarterlyView, trailingYear } from "@/lib/quarterly";
import { FinancialDeepDiveBlock, financialDeepDiveAnnotations } from "./financial-deep-dive";
import { IndustryComparisonBlock, industryComparisonAnnotations } from "./industry-comparison";
import { QuarterlySection, quarterlySectionAnnotations } from "./quarterly-section";
import { PremiumGate } from "./premium-gate";
import { RegistrationGate } from "./registration-gate";
import { WorkplaceSection } from "./workplace-section";
import { PatentSubsidySection } from "./patent-subsidy-section";
import { GovernmentRecordsSection } from "./government-records-section";
import { ShareholdersSection } from "./shareholders-section";
import { BankFiguresSection, BorrowingsSection, DividendsSection, FacilitiesSection, FacilityPlansSection, GovernanceSection, RegionalAssetsSection, HoldingsSection, MarketSection, OrdersSection, BuybacksSection, PlansSection, ShareCountSection, TradingSection } from "./filing-tables-section";
import { LargeHoldingsSection } from "./large-holdings-section";
import { MeetingVotesSection } from "./meeting-votes-section";
import { HistoryTimeline, historyTimelineAnnotations } from "./history-timeline";
import { BrandCatalog, brandCatalogAnnotations } from "./brand-catalog";
import { CompanyAnnouncements, companyAnnouncementsAnnotations } from "./company-announcements";
import { BusinessDetailCards, BusinessDetailNotice, businessDetailAnnotations } from "./business-detail";
import { PerspectivesSection, perspectivesAnnotations } from "./perspectives-section";
import { RelatedCompanies, relatedCompaniesAnnotations, RELATIONSHIP_LABEL, type ResolvedRelation } from "./related-companies";
import type { AnnotationGroup } from "@/components/annotations/page-annotations";
import { SourceIndex } from "./source-index";
import { ValueChainFlow } from "./value-chain-flow";
import { CompanyNotes } from "@/components/company/company-notes";
import { EditorialLinks } from "./editorial-links";
import { FirstCourseBand } from "./first-course-band";
import { ShindanContextBand } from "./shindan-context";
import { ReportCta } from "./report-cta";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { publicNotes } from "@/lib/release";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";

/**
 * The body of a company page — hero to footer — and nothing around it. One component, two callers: the public page
 * and the operator-only draft preview (/admin/drafts/<id>), so a draft is previewed with exactly the code that
 * will show it to readers. What the page wraps around it (structured data, "recently viewed" tracking, the
 * draft banner) stays with the caller.
 *
 * JCE-231 (2026-12-08): the redesigned detail page is the core — header photograph with the industry
 * position map, mode switch pinned at the top, 給与・人的資本 / 事業・収益構造 / 財務推移 /
 * 競合比較 / 企業間ネットワーク / 一次資料, detailed explanations behind tap-to-open disclosures, and
 * annotations consolidated at the very bottom. The previous page's sections are integrated below the
 * core as the detail layer, losing nothing: つながりの詳細 (map and full list), 学ぶ, 事業の詳細,
 * モノとお金, 戦略, 財務の詳細 (chart tabs, quarters, premium industry comparison and deep dive),
 * ブランド, 発表, 歴史, 業界, 出典と修正履歴. Every section appears only when the entry has its data,
 * so a thin entry is a short page, not a page of empty frames.
 */
export async function CompanyView({ company, corrections = [] }: { company: Company; corrections?: Revision[] }) {
  // Only released companies: a tie to an unreleased entry has no page to link to, and would be a dead box.
  const outgoingCompanies = new Map(
    (await companyRepository.getMany(company.relatedCompanies.map((r) => r.companyId))).map((c) => [c.id, c]),
  );
  const relations: ResolvedRelation[] = company.relatedCompanies.flatMap((relation) => {
    const related = outgoingCompanies.get(relation.companyId);
    return related ? [{ company: related, relation }] : [];
  });
  const inbound: ResolvedRelation[] = (await companyRepository.listRelatingTo(company.id)).filter(
    ({ company: other }) => other.id !== company.id,
  );
  const lanes = placeConnections(
    relations.map((r) => ({ company: r.company, kind: r.relation.relationship })),
    inbound.map((r) => ({ company: r.company, kind: r.relation.relationship })),
  );
  const hasConnections = relations.length > 0 || inbound.length > 0;
  const chain = buildValueChain(company);
  const metrics = companyMetrics(company);
  // The latest year first: the reader's first question in 財務 is "how big, and which way" (JCE-047).
  const summary = financialSummary(company.financials);
  // Free since JCE-049: the year in progress, quarter by quarter (Q1/Q3 from EDINET DB, the half from EDINET).
  const quarterly = quarterlyView(company);
  const trailing = trailingYear(company);
  // 業界比較 (JCE-043): the company among the released companies of its industry, computed at build time.
  const released = await companyRepository.list();
  const comparison = industryComparison(company, released);
  // 財務の深掘り (JCE-044): the five-year structure beside the industry's year-by-year median.
  const deepDive = financialDeepDive(company, released);
  // 半期の動き (JCE-045): the newest 半期報告書, when one has been read for the company.
  const chainSourceIds = [
    ...new Set([
      ...company.businesses.flatMap((b) => b.sourceIds),
      ...(company.businessModel?.sourceIds ?? []),
      ...(company.segmentRevenue?.sourceIds ?? []),
    ]),
  ];
  // The reader's own prediction and its check (JCE-083), drawn for every entry that has a year to predict from.
  const prediction = predictionDataFor(company, { explain: true });
  const detailData = await buildCompanyDetailData(company);
  const website = await websiteRepository.get(company.id);
  const yuho = website ? company.sources.find((src) => src.id === website.sourceId) : undefined;
  // 事業・ブランド (JCE-227): pages from the company's own site; empty when none qualify.
  const brandCatalog = await brandCatalogRepository.list(company.id);
  // 企業の発表 (JCE-227 stage 3): headlines from the company's own site; null when none qualify.
  const announcements = await announcementRepository.get(company.id);
  const brandCatalogGeneratedAt = brandCatalog.length > 0 ? await brandCatalogRepository.generatedAt() : "";
  const announcementsGeneratedAt = announcements ? await announcementRepository.generatedAt() : "";
  // 事業の詳細 (JCE-274): business pages quoted from the company's own site; null when none qualify.
  const businessDetail = await businessDetailRepository.get(company.id);
  // 株主とグループ会社 (JCE-326): the filing's printed tables; null when the layer has none for the company.
  const shareholders = await shareholderRepository.get(company.id);
  // 主要な顧客・政策保有株・株価の高安 (JCE-342, JCE-369), as the newest 有報 prints them.
  const tables = await filingTablesRepository.get(company.id);
  const largeHoldings = await largeHoldingsRepository.get(company.id);
  const workplace = await workplaceFactsRepository.get(company.id);
  const patentSubsidy = await gbizPatentSubsidyRepository.get(company.id);
  const governmentRecords = await gbizRecordsRepository.get(company.id);
  const meetings = await meetingVotesRepository.get(company.id);
  const hasOfficialSite = brandCatalog.length > 0 || announcements !== null;
  // The L1 head of the つながり section: how many ties this entry carries, by kind (its own filing's words only —
  // ties written elsewhere are counted apart, as they are in the list itself).
  const tieKindCounts = new Map<RelationshipKind, number>();
  for (const { relation } of relations) {
    tieKindCounts.set(relation.relationship, (tieKindCounts.get(relation.relationship) ?? 0) + 1);
  }

  const extraSectionDefs: DetailSectionDef[] = [
    ...(workplace ? [{ id: "workplace", label: <T m={{ ja: "職場の実態", en: "The workplace" }} /> }] : []),
    ...(patentSubsidy ? [{ id: "patent-subsidy", label: <T m={{ ja: "特許と補助金", en: "Patents & subsidies" }} /> }] : []),
    ...(governmentRecords ? [{ id: "government-records", label: <T m={{ ja: "表彰・認定・国の調達", en: "Awards & government contracts" }} /> }] : []),
    ...(hasConnections ? [{ id: "connections", label: <T m={{ ja: "つながりの詳細", en: "Connections in detail" }} /> }] : []),
    ...(tables.own?.customers || tables.sellers.length > 0 ? [{ id: "trading", label: <T m={{ ja: "主要な顧客", en: "Main customers" }} /> }] : []),
    ...(tables.own?.holdings || tables.holders.length > 0 ? [{ id: "holdings", label: <T m={{ ja: "政策保有株", en: "Strategic shareholdings" }} /> }] : []),
    ...(shareholders ? [{ id: "shareholders", label: <T m={{ ja: "株主・グループ会社", en: "Shareholders" }} /> }] : []),
    ...(largeHoldings ? [{ id: "large-holdings", label: <T m={{ ja: "5%を超える保有", en: "Holdings over 5%" }} /> }] : []),
    ...(meetings.length > 0 ? [{ id: "meeting-votes", label: <T m={{ ja: "株主総会の結果", en: "Shareholders’ votes" }} /> }] : []),
    ...(tables.own?.governance || tables.own?.auditMatters ? [{ id: "governance", label: <T m={{ ja: "役員と監査", en: "Officers and audit" }} /> }] : []),
    ...(prediction.records.length > 0 ? [{ id: "training", label: <T m={{ ja: "学ぶ", en: "Learn" }} /> }] : []),
    ...(company.businesses.length > 0 || businessDetail ? [{ id: "business", label: <T m={{ ja: "事業の詳細", en: "Business in detail" }} /> }] : []),
    ...(chain || company.businessModel ? [{ id: "value-chain", label: <T m={{ ja: "モノとお金", en: "Goods and money" }} /> }] : []),
    ...(company.perspectives ? [{ id: "perspectives", label: <T m={{ ja: "戦略と強み", en: "Strategy and strengths" }} /> }] : []),
    { id: "financials", label: <T m={{ ja: "財務の詳細", en: "Financials in detail" }} /> },
    ...(company.history.length > 0 ? [{ id: "history", label: <T m={{ ja: "歴史", en: "History" }} /> }] : []),
    ...(company.industries.length > 0 ? [{ id: "industry", label: <T m={{ ja: "業界", en: "Industry" }} /> }] : []),
    ...(tables.own?.orders ? [{ id: "orders", label: <T m={{ ja: "受注", en: "Orders" }} /> }] : []),
    ...(tables.own?.regionalAssets ? [{ id: "regional-assets", label: <T m={{ ja: "設備がある地域", en: "Where assets stand" }} /> }] : []),
    ...(tables.own?.capitalRatio || tables.own?.loanClasses ? [{ id: "bank-figures", label: <T m={{ ja: "銀行の数字", en: "Bank figures" }} /> }] : []),
    ...(tables.own?.facilities ? [{ id: "facilities", label: <T m={{ ja: "主な設備と拠点", en: "Main sites" }} /> }] : []),
    ...(tables.own?.facilityPlans ? [{ id: "facility-plans", label: <T m={{ ja: "設備の計画", en: "Planned investment" }} /> }] : []),
    ...(tables.own?.borrowings ? [{ id: "borrowings", label: <T m={{ ja: "借入と返済", en: "Borrowings" }} /> }] : []),
    ...(tables.own?.dividends || tables.own?.payout ? [{ id: "dividends", label: <T m={{ ja: "配当", en: "Dividends" }} /> }] : []),
    ...(tables.own?.shareHistory ? [{ id: "share-count", label: <T m={{ ja: "株式の数", en: "Share count" }} /> }] : []),
    ...(tables.own?.buybacks ? [{ id: "buybacks", label: <T m={{ ja: "自社株買い", en: "Share buybacks" }} /> }] : []),
    ...(tables.own?.plans ? [{ id: "plans", label: <T m={{ ja: "目標と実績", en: "Targets" }} /> }] : []),
    ...(tables.own?.price ? [{ id: "market", label: <T m={{ ja: "市場", en: "Market" }} /> }] : []),
    ...(company.sources.length > 0 ? [{ id: "sources", label: <T m={{ ja: "出典", en: "Sources" }} /> }] : []),
    ...(hasOfficialSite ? [{ id: "official-site", label: <T m={{ ja: "公式サイト", en: "Official site" }} /> }] : []),
    { id: "report", label: <T m={{ ja: "分析・レポート", en: "Analysis & report" }} /> },
  ];

  const actions = (
    <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pt-4 pb-1 [scrollbar-width:none] md:flex-wrap md:px-8 [&>*]:shrink-0">
      {/* JCE-055: the company's own site, at the address its 有報 prints for its electronic notices. */}
      {website && (
        <a
          href={website.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${yuho?.title ?? "有価証券報告書"}【株式事務の概要】公告掲載方法に記載のアドレス`}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-4 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          <span data-l="ja">公式サイト
          <span className="figures text-xs text-white/75">{new URL(website.url).hostname}</span>
          <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only"><T m={{ ja: "（新しいタブで開きます）", en: "(opens in a new tab)" }} /></span></span><span data-l="en">Official website<span className="figures text-xs text-white/75">{new URL(website.url).hostname}</span><ExternalLink className="size-3.5" aria-hidden /><span className="sr-only"><T m={{ ja: "（新しいタブで開きます）", en: "(opens in a new tab)" }} /></span></span>
        </a>
      )}
      <PushCompanyToggle companyId={company.id} companyName={company.name} />
      <Link
        href={`/compare?ids=${company.id}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-full glass-button px-4 text-sm transition-colors hover:border-foreground"
      >
        <span data-l="ja"><Columns3 className="size-4" aria-hidden />
        見比べる
      </span><span data-l="en"><Columns3 className="size-4" aria-hidden />Compare</span></Link>
      <ShareActions url={siteUrl(`/companies/${company.id}`)} text={`${company.name}とは？｜${SITE_NAME}`} />
      <Link
        href={`/contact?company=${company.id}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <span data-l="ja"><Flag className="size-4" aria-hidden />
        誤りを報告
      </span><span data-l="en"><Flag className="size-4" aria-hidden />Report an error</span></Link>
    </div>
  );

  // 注釈の最下部集約 (operator instruction 2026-12-08, extended to the detail
  // layer): every source reference, formula note and attribution line of the
  // sections below is collected here, grouped under its section, and rendered
  // once at the very bottom by PageAnnotations (through CompanyDetail's
  // extraAnnotations). The sections render with annotations="collected", so
  // the same notes do not also sit inside them. Periods beside figures,
  // section leads, legends and the EDINET DB attribution stay in the body.
  const extraAnnotations: AnnotationGroup[] = [
    ...(hasConnections
      ? [{
          id: "annotations-connections-detail",
          title: <T m={{ ja: "つながりの詳細", en: "Connections in detail" }} />,
          notes: relatedCompaniesAnnotations(relations, inbound, company.sources),
        }]
      : []),
    ...(company.businesses.length > 0
      ? [{
          id: "annotations-business-detail",
          title: <T m={{ ja: "事業の詳細", en: "Business in detail" }} />,
          notes: [
            ...businessStructureAnnotations(company),
            ...businessListAnnotations(company.businesses, company.sources),
          ],
        }]
      : []),
    ...(chain || company.businessModel
      ? [{
          id: "annotations-value-chain",
          title: <T m={{ ja: "モノとお金", en: "Goods and money" }} />,
          notes: [
            ...(chain
              ? [
                  <span key="chain-sources">
                    <T m={{ ja: "モノとお金の流れ：", en: "Flow of goods and money: " }} />
                    <SourceList sources={company.sources} sourceIds={chainSourceIds} variant="refs" />
                  </span>,
                ]
              : []),
            ...(company.businessModel
              ? businessModelAnnotations(company.businessModel, company.sources)
              : []),
          ],
        }]
      : []),
    ...(company.perspectives
      ? [{
          id: "annotations-perspectives",
          title: <T m={{ ja: "戦略と強み", en: "Strategy and strengths" }} />,
          notes: await perspectivesAnnotations(company),
        }]
      : []),
    {
      id: "annotations-financials-detail",
      title: <T m={{ ja: "財務の詳細", en: "Financials in detail" }} />,
      notes: [
        ...(summary ? financialSummaryAnnotations(summary) : []),
        ...financialSectionAnnotations(company),
        ...longHistoryAnnotations(company),
        ...(quarterly ? quarterlySectionAnnotations(quarterly, company.sources, trailing) : []),
        ...(comparison ? industryComparisonAnnotations() : []),
        ...(comparison && deepDive ? financialDeepDiveAnnotations(deepDive) : []),
        ...(metrics ? companyMetricsAnnotations(metrics, company.sources) : []),
      ],
    },
    ...(company.history.length > 0
      ? [{
          id: "annotations-history",
          title: <T m={{ ja: "歴史", en: "History" }} />,
          notes: historyTimelineAnnotations(company.history, company.sources),
        }]
      : []),
    ...(businessDetail
      ? [{
          id: "annotations-business-detail-official",
          title: <T m={{ ja: "事業の詳細（公式サイト）", en: "Businesses in detail (official site)" }} />,
          notes: businessDetailAnnotations(businessDetail),
        }]
      : []),
    ...(brandCatalog.length > 0
      ? [{
          id: "annotations-brand-catalog",
          title: <T m={{ ja: "ブランド", en: "Brands" }} />,
          notes: brandCatalogAnnotations(brandCatalogGeneratedAt),
        }]
      : []),
    ...(announcements
      ? [{
          id: "annotations-announcements",
          title: <T m={{ ja: "発表", en: "Announcements" }} />,
          notes: companyAnnouncementsAnnotations(announcements, announcementsGeneratedAt),
        }]
      : []),
  ];

  // 財務の詳細 sits inside the 業績 tab between 財務推移 and 競合比較
  // (JCE-338 panel order), so it is handed to CompanyDetail as its own
  // slot instead of travelling with extraSections after 競合比較.
  const financialsSection = (
    <CompanySection
      id="financials"
      eyebrow="Financials"
      title={<T m={{ ja: "売上と利益の推移", en: "Revenue and profit trends" }} />}
      lead={<T m={{ ja: "最新期の数字と前期比、5期のグラフ（数字を選んで切り替え）、売上の内訳の順に並べています。四半期の動きと比較は、開いて見る形に畳んでいます。規模の違う数字は同じ目盛りに載せず、別々のグラフにしています。", en: "Arranged in this order: latest fiscal year figures with year on year change, a 5-year chart (select a figure to switch), and the revenue breakdown. Quarterly movements and comparisons are collapsed so you can open them. Figures of different scales are not placed on the same axis but shown in separate charts." }} />}
    >
      {/* JCE-094: the old fifth section held everything at once — the latest figures, the quarters, the
          yardsticks, the industry comparison, the deep dive, the table and the CSV. It is taken apart into
          the layers: the latest year and the five-year charts stay open (L2); the quarters fold into the
          trend; the yardsticks (比較の目安) fold into the industry comparison they belong with; the table
          and CSV were already folded inside FinancialSection (L3). The prediction panel moved out to its
          own 学ぶ section. */}
        <RegistrationGate title={<T m={{ ja: "財務の詳細", en: "Financials in detail" }} />}>
      {summary && <FinancialSummaryRow summary={summary} annotations="collected" />}
      <FinancialSection company={company} annotations="collected" />
      {/* JCE-283: years older than the five-year table, as their own block.
          Renders nothing until older years are registered for the company. */}
      <LongHistorySection company={company} />
      {quarterly && (
        <details className="group mb-14">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span data-l="ja"><span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
            四半期の動きを見る
          </span><span data-l="en">View <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span> quarters of movement</span></summary>
          <div className="mt-4">
            <QuarterlySection view={quarterly} trailing={trailing} sources={company.sources} annotations="collected" />
          </div>
        </details>
      )}
      {comparison ? (
        <div className="mb-14">
          <PremiumGate
            title={<T m={{ ja: "業界比較", en: "Industry comparison" }} />}
            teaser={`${comparison.industryName}業界の掲載企業${comparison.members}社の中での位置（売上高・純利益率・5期の伸び・海外売上高比率・平均年間給与の順位と中央値との差）に加え、5期の利益率・自己資本比率・従業員1人あたりの売上と利益・資産と人員の推移を、業界の中央値と重ねて読めます。`}
          >
            <IndustryComparisonBlock comparison={comparison} annotations="collected" />
            {deepDive && <FinancialDeepDiveBlock deepDive={deepDive} annotations="collected" />}
            {metrics && (
              <div className="mt-14">
                <CompanyMetrics metrics={metrics} sources={company.sources} annotations="collected" />
              </div>
            )}
          </PremiumGate>
        </div>
      ) : (
        metrics && <CompanyMetrics metrics={metrics} sources={company.sources} annotations="collected" />
      )}
      {/* JCE-126: the premium report's card that sat here (JCE-073) is removed — its entrance is now the
          band directly under the hero (ReportCta), and one page does not carry the same door twice. */}

        </RegistrationGate>
        <LinkedIndicators company={company} />
        <CompanySensitivitySection company={company} />
    </CompanySection>
  );

  const extraSections = (
    <div id="company-sections">

      {hasConnections && (
        <CompanySection
          id="connections"
          eyebrow="Connections"
          title={<T m={{ ja: "産業の中の位置と、つながり", en: "Position in the industry and connections" }} />}
          lead={<T m={{ ja: "線は、有価証券報告書に書かれた関係だけです。線の種類で関係の性質を区別します。", en: "Lines show only relationships stated in the annual securities report. The line type distinguishes the nature of each relationship." }} />}
          tone="paper"
        >
          {/* JCE-094, L1: the ties at a glance — how many, of what kinds, and the first three as doors to the
              companies themselves. The map and the full list below are the same ties in full (L2). */}
          <div className="mb-8">
            <p className="text-[0.9375rem] leading-7">
              <span data-l="ja">この会社につながる会社は全{relations.length + inbound.length}件
              {relations.length > 0 && (
                <>
                  （
                  {[...tieKindCounts.entries()].map(([kind, count]) => `${RELATIONSHIP_LABEL[kind]} ${count}件`).join("・")}
                  {inbound.length > 0 && <><span data-l="ja">／ほかの会社の項目に書かれた関係 {inbound.length}件</span><span data-l="en">/ {inbound.length} relationships described in other companies&apos; entries</span></>}）
                </>
              )}
              {relations.length === 0 && inbound.length > 0 && <><T m={{ ja: "（ほかの会社の項目に書かれた関係）", en: "(relationships written in other companies' entries)" }} /></>}
              です。
            </span><span data-l="en">{`${relations.length + inbound.length} companies are connected to this company`}{relations.length > 0 && (
                <>
                  （
                  {[...tieKindCounts.entries()].map(([kind, count]) => `${RELATIONSHIP_LABEL[kind]} ${count}件`).join("・")}
                  {inbound.length > 0 && <><span data-l="ja">／ほかの会社の項目に書かれた関係 {inbound.length}件</span><span data-l="en">/ {inbound.length} relationships described in other companies&apos; entries</span></>}）
                </>
              )}{relations.length === 0 && inbound.length > 0 && <><T m={{ ja: "（ほかの会社の項目に書かれた関係）", en: "(relationships written in other companies' entries)" }} /></>}.</span></p>
            {relations.length > 0 && (
              <ul aria-label="主なつながり" className="mt-3 flex flex-wrap items-center gap-2">
                {relations.slice(0, 3).map(({ company: tied, relation }) => (
                  <li key={`${relation.relationship}-${tied.id}`}>
                    <Link
                      href={`/companies/${tied.id}`}
                      className="inline-flex min-h-9 items-center gap-2 rounded-full glass-button px-3.5 text-[0.8125rem] transition-colors hover:border-foreground"
                    >
                      <L s={tied.name} />
                      <span className="text-xs text-muted-foreground">{RELATIONSHIP_LABEL[relation.relationship]}</span>
                    </Link>
                  </li>
                ))}
                {relations.length > 3 && <li className="text-xs text-muted-foreground"><span data-l="ja">ほか{relations.length - 3}件は下の一覧に</span><span data-l="en">{`${relations.length - 3} more in the list below`}</span></li>}
              </ul>
            )}
          </div>
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div>
              <div className="hidden rounded-2xl glass-card p-4 md:block">
                <ConnectionNetwork company={company} lanes={lanes} />
              </div>
              <ul aria-label="線の種類" className="mt-3 hidden flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground md:flex">
                <li className="flex items-center gap-2"><span data-l="ja"><span aria-hidden className="h-0 w-8 border-t-[1.5px] border-foreground" />資本関係</span><span data-l="en"><span aria-hidden className="h-0 w-8 border-t-[1.5px] border-foreground" /> Capital relationship</span></li>
                <li className="flex items-center gap-2"><span data-l="ja"><span aria-hidden className="h-0 w-8 border-t-[2.5px] border-ink" />取引（仕入先・顧客）</span><span data-l="en"><span aria-hidden className="h-0 w-8 border-t-[2.5px] border-ink" /> Transaction (supplier/customer)</span></li>
                <li className="flex items-center gap-2"><span data-l="ja"><span aria-hidden className="h-0 w-8 border-t-[1.5px] border-dashed border-muted-foreground" />向きの書かれていない関係</span><span data-l="en"><span aria-hidden className="h-0 w-8 border-t-[1.5px] border-dashed border-muted-foreground" /> Relationship with no stated direction</span></li>
              </ul>
              <div className="md:hidden">
                <ConnectionMap company={company} lanes={lanes} />
              </div>
            </div>
            <div id="related-companies-list" className="scroll-mt-40">
              {/* JCE-053: the same relations as a 3D map centred on this company. */}
              <Link
                href={`/network?from=${company.id}`}
                className="mb-3 flex items-center justify-between gap-3 rounded-md bg-[#161616] px-4 py-3 text-sm text-[#f6f4ef] hover:bg-black"
              >
                <span>
                  <span className="block font-medium"><T m={{ ja: "立体のネットワークで見る", en: "View as a 3D network" }} /></span>
                  <span className="block text-xs text-white/60"><T m={{ ja: "この会社を真ん中に、取引先・資本・競合のつながりを回して眺める", en: "Place this company at the center and rotate to view its trading partner, capital, and competitor connections" }} /></span>
                </span>
                <span aria-hidden className="arrow-icon">→</span>
              </Link>
              {/* JCE-052: from the map to the walk — the same relations, one company at a time. */}
              <Link
                href={`/explore?from=${company.id}`}
                className="mb-6 flex items-center justify-between gap-3 rounded-2xl glass-card px-4 py-3 text-sm hover:border-foreground"
              >
                <span>
                  <span className="block font-medium"><T m={{ ja: "つながりをたどる", en: "Follow the connections" }} /></span>
                  <span className="block text-xs text-muted-foreground"><T m={{ ja: "取引先・競合・親子会社を1社ずつ移りながら、知らない会社に出会う", en: "Move from one trading partner, competitor, or parent/subsidiary to the next and discover companies you don't know" }} /></span>
                </span>
                <span aria-hidden className="arrow-icon">→</span>
              </Link>
              <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "関係の一覧", en: "List of relationships" }} /></h3>
              <div className="mt-3">
                <RelatedCompanies relations={relations} inbound={inbound} sources={company.sources} annotations="collected" />
              </div>
            </div>
          </div>
        </CompanySection>
      )}

      {workplace && <WorkplaceSection data={workplace} filing={company.workforce ?? null} />}
      {patentSubsidy && <PatentSubsidySection data={patentSubsidy} />}
      {governmentRecords && <GovernmentRecordsSection data={governmentRecords} />}
      <TradingSection tables={tables} />
      <HoldingsSection tables={tables} />
      {shareholders && <ShareholdersSection data={shareholders} />}
      {largeHoldings && <LargeHoldingsSection data={largeHoldings} />}
      <MeetingVotesSection meetings={meetings} />
      <GovernanceSection tables={tables} />

      {prediction.records.length > 0 && (
        <div data-learning>
        <CompanySection
          id="training"
          eyebrow="Training"
          title={<T m={{ ja: "この会社で学ぶ", en: "Learn from this company" }} />}
          lead={<T m={{ ja: "次の決算でこの会社の売上と純利益がどう動くか、数字が出る前に自分の読みを記録し、開示後に印字値と照合します。企業ページそのものが訓練の入口です（JCE-094）。", en: "Record your own forecast of how this company's revenue and net income will move in the next earnings release before the figures are out, then check it against the printed values after disclosure. The company page itself is the entry point for the training (JCE-094)." }} />}
        >
          {/* JCE-083: STEP 1/3 of the training cycle — the reader's own prediction of the next filing, and its
              check when the filing arrives. User-local state only. JCE-094: its own section, straight after
              the ties, instead of the tail of 財務 where it sat as an afterthought. */}
          <PredictionPanel companyId={company.id} data={prediction} />
        </CompanySection>
        </div>
      )}

      {(company.businesses.length > 0 || businessDetail) && (
        <CompanySection
          id="business"
          eyebrow="Business Structure"
          title={<T m={{ ja: "何でできている会社か", en: "What the company is made of" }} />}
          lead={
            businessDetail ? (
              <T m={{ ja: "図は事業の全体像、下のカードはそれぞれの事業です。区分は同社の開示に基づきます。事業名をタップすると、公式サイトの事業詳細へ進みます。", en: "The diagram shows the business as a whole, and the cards below show each business. The divisions are based on the company's disclosures. Tap a business name to open its detail on the official website." }} />
            ) : (
              <T m={{ ja: "図は事業の全体像、下のカードはそれぞれの事業です。区分は同社の開示に基づきます。", en: "The diagram shows the business as a whole, and the cards below show each business. The divisions are based on the company's disclosures." }} />
            )
          }
          tone="paper"
        >
          <RegistrationGate title={<T m={{ ja: "事業の詳細", en: "Business in detail" }} />}>
          {company.businesses.length > 0 && (
            <>
              <BusinessStructure company={company} annotations="collected" businessDetail={businessDetail} />
              <div className="mt-14">
                <BusinessList businesses={company.businesses} sources={company.sources} annotations="collected" />
              </div>
            </>
          )}
          {businessDetail && (
            <div id="business-detail-official" data-nosnippet className="mt-14">
              <h3 className="font-serif text-lg font-semibold">
                <T m={{ ja: "公式サイトが語る事業", en: "The businesses as the official site tells them" }} />
              </h3>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
                <T m={{ ja: "上の区分は開示に基づく事業の分け方です。以下は公式サイトの事業ページの引用で、セグメントの区分とは一致しない場合があります。", en: "The divisions above follow the company's disclosures. Below is quoted from the business pages of its official website, and may not line up with the segment divisions." }} />
              </p>
              <div className="mt-4">
                <BusinessDetailNotice companyName={company.name} />
              </div>
              <div className="mt-5">
                <BusinessDetailCards detail={businessDetail} />
              </div>
            </div>
          )}
          </RegistrationGate>
        </CompanySection>
      )}

      {(chain || company.businessModel) && (
        <CompanySection
          id="value-chain"
          eyebrow="Value Chain"
          title={<T m={{ ja: "モノとお金の流れ", en: "Flow of goods and money" }} />}
          lead={<T m={{ ja: "調達から事業、顧客までのモノの流れと、その逆に流れるお金を描いています。カードを選ぶと、つながりと詳しい説明が下に出ます。線の太さは取引の大きさを表しません（有価証券報告書に金額がないため）。", en: "Shows the flow of goods from procurement through the business to customers, and the money flowing in the opposite direction. Select a card to see its connections and a detailed explanation below. Line thickness does not indicate transaction size (the annual securities report gives no amounts)." }} />}
        >
          <RegistrationGate title={<T m={{ ja: "モノとお金の流れ", en: "Flow of goods and money" }} />}>
          {/* JCE-094: the flow and the five steps to revenue were two sections saying the same thing twice
              (the third telling of the business, after the structure cards). One section now: the flow, then
              the steps under their own subhead, each keeping its own sources. */}
          {chain && (
            <>
              <ValueChainFlow chain={chain} companyName={company.name} />
            </>
          )}
          {company.businessModel && (
            <div className={chain ? "mt-14" : undefined}>
              <h3 className="font-serif text-lg font-semibold"><T m={{ ja: "つくって、届けて、売上になるまで", en: "From making and delivering to revenue" }} /></h3>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
                <T m={{ ja: "会社から利益まで、事業の流れを順に並べています。有価証券報告書で確かめられた段階だけを描いています。", en: "Lays out the business flow in order, from the company to profit. Only stages confirmed in the annual securities report are shown." }} />
              </p>
              <div className="mt-6">
                <BusinessModel model={company.businessModel} sources={company.sources} annotations="collected" />
              </div>
            </div>
          )}
          </RegistrationGate>
        </CompanySection>
      )}

      {company.perspectives && (
        <CompanySection
          id="perspectives"
          eyebrow="Strategy & Strengths"
          title={<T m={{ ja: "どうやって成長し、なぜ勝てるのか", en: "How it grows and why it wins" }} />}
          lead={<T m={{ ja: "文は会社が有価証券報告書に書いた言葉のまま。目標の数字・売上の構図・業界の中の位置は、データから自動で描いています。", en: "The text is in the company's own words from its annual securities report. Target figures, the revenue structure, and position within the industry are drawn automatically from the data." }} />}
        >
          <PerspectivesSection company={company} annotations="collected" />
        </CompanySection>
      )}

      {company.history.length > 0 && (
        <CompanySection
          id="history"
          eyebrow="History"
          title={<T m={{ ja: "いまの形になるまで", en: "How it became what it is today" }} />}
          lead={<T m={{ ja: "すべての出来事ではなく、現在の事業につながる転換点だけを選んでいます。", en: "Not every event, only the turning points that lead to the current business." }} />}
          tone="paper"
        >
          <HistoryTimeline events={company.history} sources={company.sources} annotations="collected" />
        </CompanySection>
      )}

      {company.industries.length > 0 && (
        <CompanySection id="industry" eyebrow="Industry" title={<T m={{ ja: "業界のどこにいる？", en: "Where does it stand in the industry?" }} />}>
          <CompanyIndustries company={company} />
        </CompanySection>
      )}

      <BankFiguresSection tables={tables} />
      <OrdersSection tables={tables} />
      <RegionalAssetsSection tables={tables} />
      <FacilitiesSection tables={tables} />
      <FacilityPlansSection tables={tables} />
      <BorrowingsSection tables={tables} bonds={company.interestBearingDebt?.bonds} />
      <DividendsSection tables={tables} />
      <ShareCountSection tables={tables} />
      <BuybacksSection tables={tables} />
      <PlansSection tables={tables} />
      <MarketSection tables={tables} />

      {company.sources.length > 0 && (
        <CompanySection id="sources" eyebrow="Sources" title={<T m={{ ja: "出典", en: "Sources" }} />} className="border-t border-foreground">
          <SourceIndex company={company} hasInbound={inbound.length > 0} />
          {/* JCE-201: the correction record and the way to report an error sit with the sources they are about —
              the same corrections the report's provenance block shows (JCE-083), read by the caller through
              listCorrectionsForTarget. No corrections on record, nothing is drawn; the history is never
              written for show. The report link goes to /contact?company=…, the route the hero uses: /report
              is the server build's form and does not exist on the static production site (JCE-054). */}
          {corrections.length > 0 && (
            <div className="mt-10">
              <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "修正履歴", en: "Revision history" }} /></h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-6">
                {corrections.map((r) => (
                  <li key={r.id} className="figures">
                    <F s={formatDateJa(r.changedAt.slice(0, 10))} />：<L s={r.summary} />
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs leading-5 text-muted-foreground"><T m={{ ja: "掲載内容を訂正したときの記録です。訂正は上書きで消さず、事実と内容をここに残します。", en: "A record of corrections made to published content. Corrections are not overwritten; the facts and details are kept here." }} /></p>
            </div>
          )}
          <p className="mt-8 text-sm leading-6">
            <span data-l="ja">出典や掲載内容に誤りを見つけたら、<Link href={`/contact?company=${company.id}`} className="link-ink">誤りを報告</Link>からお知らせください。</span>
            <span data-l="en">If you find an error in these sources or in the content above, let us know via <Link href={`/contact?company=${company.id}`} className="link-ink">Report an error</Link>.</span>
          </p>
        </CompanySection>
      )}

      {hasOfficialSite && (
        <section
          id="official-site"
          data-tab-panel="official-site"
          aria-labelledby="official-site-heading"
          className="scroll-mt-28 py-10 md:py-16"
        >
          <div className="mx-auto max-w-6xl px-5 md:px-8">
            {/* JCE-274: everything from the company's own website — business
                detail, brands, announcements — in one band after the verified
                sections and before 注釈・出典, set apart by its background and
                left rule so the source class is visible before it is read. */}
            <div className="rounded-xl border border-border border-l-4 border-l-ink bg-paper p-4 sm:p-6 md:p-8">
              <p className="text-[0.6875rem] font-bold tracking-[0.1em] text-ink">
                <T m={{ ja: "公式サイトに記載された内容", en: "As printed on the official website" }} />
              </p>
              <h2
                id="official-site-heading"
                className="mt-1.5 font-serif text-[1.25rem] font-semibold leading-snug md:text-[1.625rem]"
              >
                <T m={{ ja: "事業・ブランドと企業の発表", en: "Businesses, brands and announcements" }} />
              </h2>

              <RegistrationGate title={<T m={{ ja: "事業詳細（公式サイト）", en: "Business detail (official site)" }} />}>
              {brandCatalog.length > 0 && (
                <div id="brand-catalog" className="mt-10">
                  <h3 className="font-serif text-lg font-semibold">
                    <T m={{ ja: "事業・ブランド（公式サイト）", en: "Business and brands (official site)" }} />
                  </h3>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
                    <T m={{ ja: "公式サイトが事業・ブランド・サービスとして載せているページです。ページ名と説明文は公式サイトの表示のままで、選ぶと公式サイトの各ページが開きます。", en: "Pages the official website lists under its business, brands and services. Names and descriptions are shown as the site prints them; select one to open that page." }} />
                  </p>
                  <div className="mt-5">
                    <BrandCatalog items={brandCatalog} generatedAt={brandCatalogGeneratedAt} annotations="collected" />
                  </div>
                </div>
              )}

              {announcements && (
                <div id="announcements" className="mt-10">
                  <h3 className="font-serif text-lg font-semibold">
                    <T m={{ ja: "企業の発表（公式サイト）", en: "Company announcements (official site)" }} />
                  </h3>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
                    <T m={{ ja: "公式サイトに載った発表の見出しを新しい順に並べています。見出しは公式サイトの表示のままで、選ぶと公式サイトの各発表が開きます。", en: "Headlines of announcements on the official website, newest first. Headlines are shown as the site prints them; select one to open that announcement." }} />
                  </p>
                  <div className="mt-5">
                    <CompanyAnnouncements announcements={announcements} generatedAt={announcementsGeneratedAt} annotations="collected" />
                  </div>
                </div>
              )}
              </RegistrationGate>
            </div>
          </div>
        </section>
      )}

    </div>
  );

  // F 産業色 (JCE-340): the primary industry colours the accent and hero tint
  // on palette A; screens mixing industries carry no data-industry.
  const primaryIndustryId = (company.industries.find((ref) => ref.primary) ?? company.industries[0])?.industryId;
  return (
    <div data-industry={primaryIndustryId}>
      {/* JCE-188: the first course's wayfinding band — renders only in the browser of a reader who is
          on the course (from the diagnosis site, or carrying its marker); the server draws nothing. */}
      <FirstCourseBand companyId={company.id} />
      {/* JCE-307: the diagnosis context band — only in the browser of a reader who arrived with
          a result in the address fragment (or earlier in this visit); the server draws nothing. */}
      <div data-learning><ShindanContextBand companyId={company.id} /></div>
      <CompanyDetail
        data={detailData}
        actions={actions}
        reportCta={
          <>
            {/* JCE-259: the premium report entrance moved from the very top of
                the page (JCE-235) to one thin line directly under the hero
                image, so the company name leads the page (operator
                instruction 2026-12-09). The gate is unchanged: ReportCta
                routes by the reader's real plan (JCE-171). */}
            <div id="report" className="scroll-mt-28">
              <ReportCta companyId={company.id} />
            </div>
            {/* JCE-236: verification near the entrance — one line and one link,
                moved under the hero with the report line (JCE-259), without
                disturbing the annotation consolidation at the page bottom
                (JCE-231). */}
            <p className="pt-1.5 text-xs leading-5 text-muted-foreground">
              <T m={{ ja: "数字の出典は有価証券報告書（EDINET）です。", en: "Figures come from securities reports filed on EDINET. " }} />
              <TrackedLink external={false} event="verification_click" href="/about#verification-heading" className="underline underline-offset-4 hover:text-foreground">
                <T m={{ ja: "検証のしかた", en: "How we verify" }} />
              </TrackedLink>
            </p>
          </>
        }
        snapshot={
          <div className="mx-auto max-w-6xl px-4 md:px-8">
            <CompanySnapshot company={company} related={relations.map((r) => ({ id: r.company.id, name: r.company.name }))} />
          </div>
        }
        extraSections={extraSections}
        financialsSection={financialsSection}
        extraSectionDefs={extraSectionDefs}
        extraAnnotations={extraAnnotations}
      />
      <CompanyNotes notes={publicNotes(company)} />
      {/* JCE-232: the way into the editorial layer (features, learn, articles) from every company page. */}
      <EditorialLinks company={company} hasPrediction={prediction.records.length > 0} />

      {/* No ad on a figures-only entry (JCE-054): Google's publisher policies forbid ads on screens with little
          publisher content, and such a page is figures without an explanation yet. */}
      {company.status.state !== "figures-only" && <AdSlot placement="company-bottom" />}

      <footer className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="border-t border-border pt-8 text-xs leading-6 text-muted-foreground">
          <p className="figures"><span data-l="ja">最終更新 <F s={formatDateJa(company.updatedAt)} /></span><span data-l="en">Last updated <F s={formatDateJa(company.updatedAt)} /></span></p>
          <p>
            <T m={{ ja: "この項目は公開資料に基づいて作成されています。誤りを見つけた場合は、ページ上部の「誤りを報告」からお知らせください。", en: "This entry is based on publicly available materials. If you find an error, please let us know via \"Report an error\" at the top of the page." }} />
          </p>
        </div>
      </footer>
    </div>
  );
}
