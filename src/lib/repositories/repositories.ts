import type { Article } from "@/types/article";
import type { Company, IndustryId, RelatedCompany } from "@/types/company";
import type { Feature } from "@/types/feature";
import type { Headquarters, HeadquartersData } from "@/types/headquarters";
import type { Industry } from "@/types/industry";
import type { Revision, RevisionTargetType } from "@/types/revision";
import type { Term } from "@/types/term";
import type { Website } from "@/types/website";
import type { CompanyIdentifiers } from "@/types/company-identifiers";
import type { Disclosure } from "@/types/disclosure";
import type { NextFiling } from "@/lib/next-filing";
import type { RecentDisclosure } from "@/lib/recent-disclosures";
import type { BrandCatalogItem } from "@/types/brand-catalog";
import type { CompanyAnnouncements } from "@/types/announcement";
import type { CompanyBusinessDetail } from "@/types/business-detail";
import type { CompanyShareholders } from "@/types/shareholders";
import type { CompanyFilingTables } from "@/lib/filing-tables-data";
import type { GbizPatentSubsidy, GbizRecords, WorkplaceFacts } from "@/lib/content/schemas";
import type { LargeHoldings, MeetingVotes } from "@/types/filing-tables";

/**
 * The only way the UI reads content.
 *
 * Every method is async even though today's implementation reads static
 * modules synchronously. That is the migration path: when content moves to a
 * database, a new implementation of these interfaces replaces the static one
 * and no page or component changes. Making them sync now would bake "content
 * is in memory" into every call site.
 */

export interface CompanyRepository {
  /** The public site's view: released companies only (`src/lib/release.ts`). */
  list(): Promise<Company[]>;
  get(id: string): Promise<Company | null>;
  getMany(ids: readonly string[]): Promise<Company[]>;
  listByIndustry(industryId: IndustryId): Promise<Company[]>;
  /**
   * Released companies whose own `relatedCompanies` name this company, with the entry as they wrote it. The claim
   * is theirs — sourced in their `sources` — so a caller showing it on this company's page cites the other company.
   */
  listRelatingTo(companyId: string): Promise<{ company: Company; relation: RelatedCompany }[]>;
  /** Every registered company, released or not — for the admin editor and nothing public. */
  listAll(): Promise<Company[]>;
  getAny(id: string): Promise<Company | null>;
}

export interface IndustryRepository {
  /** Only industries with a researched explanation. */
  list(): Promise<Industry[]>;
  get(id: string): Promise<Industry | null>;
}

export interface TermRepository {
  list(): Promise<Term[]>;
  get(id: string): Promise<Term | null>;
  getMany(ids: readonly string[]): Promise<Term[]>;
}

export interface FeatureRepository {
  /** Newest first. */
  list(): Promise<Feature[]>;
  get(id: string): Promise<Feature | null>;
  listByCompany(companyId: string): Promise<Feature[]>;
  listByIndustry(industryId: IndustryId): Promise<Feature[]>;
}

export interface ArticleRepository {
  /** Newest first. */
  list(): Promise<Article[]>;
  get(id: string): Promise<Article | null>;
}

export interface RevisionRepository {
  /** Newest first. */
  list(): Promise<Revision[]>;
  listForTarget(targetType: RevisionTargetType, targetId: string): Promise<Revision[]>;
  /**
   * The corrections recorded for one target, newest first. A page rendered once per company cannot afford
   * list()'s read of every revision file; the file names carry the id, which names the target and the
   * correction, so this reads only the candidates and verifies them by content.
   */
  listCorrectionsForTarget(targetType: RevisionTargetType, targetId: string): Promise<Revision[]>;
  get(id: string): Promise<Revision | null>;
}

/** JCE-359: the current registered name where it changed after the filing, and the LEI. */
export interface CompanyIdentifierRepository {
  get(companyId: string): Promise<CompanyIdentifiers | null>;
  /** The dates of the two lists the values were read from. */
  asOf(): Promise<{ names: string; lei: string }>;
}

export interface HeadquartersRepository {
  /** Where the prefectures and municipalities come from (the EDINET code list, and when it was downloaded). */
  source(): Promise<HeadquartersData["source"]>;
  /** The head office of a company, or null when it could not be placed. */
  get(companyId: string): Promise<Headquarters | null>;
  /** Every placed company id with its head office, in no particular order. */
  list(): Promise<[string, Headquarters][]>;
}

export interface WebsiteRepository {
  /** Where the address was read: 【株式事務の概要】公告掲載方法. */
  locator(): Promise<string>;
  /** The company's own website, or null when its filing prints none of its own. */
  get(companyId: string): Promise<Website | null>;
}

export interface DisclosureRepository {
  /** The company's recent EDINET filings, newest first; empty when none fall in the generated window. */
  list(companyId: string): Promise<Disclosure[]>;
  /** YYYY-MM-DD the filing list was generated from EDINET. */
  generatedAt(): Promise<string>;
  /** The newest filings across every company, for the 直近の開示 entrance (JCE-244). */
  recent(limit?: number): Promise<RecentDisclosure[]>;
  /** The periodic report each company files next (JCE-358), earliest limit first; companies it cannot be read for are left out. */
  upcoming(): Promise<(NextFiling & { companyId: string })[]>;
}

export interface BrandCatalogRepository {
  /** The company's brand/service/product pages as its official site lists them; empty when none qualify. */
  list(companyId: string): Promise<BrandCatalogItem[]>;
  /** YYYY-MM-DD the catalog was generated from the official sites. */
  generatedAt(): Promise<string>;
}

export interface AnnouncementRepository {
  /** The company's own announcement headlines, newest first; null when none qualify. */
  get(companyId: string): Promise<CompanyAnnouncements | null>;
  /** YYYY-MM-DD the headlines were generated from the official sites. */
  generatedAt(): Promise<string>;
}

/** 株価の推移, 主要な顧客 and 特定投資株式 (JCE-342, JCE-369), with the companies whose filings name this one. */
export interface FilingTablesRepository {
  get(companyId: string): Promise<CompanyFilingTables>;
}

/** 株主総会の議決の結果 (JCE-419), newest meeting first; empty when none could be read. */
export interface MeetingVotesRepository {
  get(companyId: string): Promise<MeetingVotes[]>;
}

/** 大量保有報告書 (JCE-423) and the days they were filed between; null when none is on file. */
export interface WorkplaceFactsRepository {
  get(companyId: string): Promise<(WorkplaceFacts & { asOf: string }) | null>;
}

/** 特許・補助金 (JCE-446, gBizINFO); null when the layer has no record for the company (not 「なし」). */
export interface GbizPatentSubsidyRepository {
  get(companyId: string): Promise<(GbizPatentSubsidy & { asOf: string }) | null>;
}

/** 国の記録 (JCE-447, gBizINFO): 表彰・届出認定・国の調達; null when gBizINFO holds none (not 「なし」). */
export interface GbizRecordsRepository {
  get(companyId: string): Promise<(GbizRecords & { asOf: string }) | null>;
}

export interface LargeHoldingsRepository {
  get(companyId: string): Promise<(LargeHoldings & { since: string; until: string }) | null>;
}

/** 株主・グループ会社 as the 有報 prints them (JCE-326); read at build time only, never imported by the Worker. */
export interface ShareholderRepository {
  /** The company's block; null when the layer has none for it (not "no shareholders"). */
  get(companyId: string): Promise<CompanyShareholders | null>;
}

export interface BusinessDetailRepository {
  /** The company's business detail pages as its official site prints them; null when none qualify. */
  get(companyId: string): Promise<CompanyBusinessDetail | null>;
  /** Company ids that have a business detail page, for static generation. */
  listIds(): Promise<string[]>;
  /** YYYY-MM-DD the layer was generated from the official sites. */
  generatedAt(): Promise<string>;
}

/** Reference translations (JCE-128): only ones that match their entry's current text and pass the checks. */
export interface TranslationRepository {
  /** The translation of exactly this Japanese text, or null — the caller then shows the Japanese. */
  find(locale: "en", text: string): Promise<string | null>;
  /** The same lookup, synchronous, for summaries built while mapping a list (the table is in memory). */
  lookup(locale: "en", text: string): string | null;
  /** How many texts of an entry have a translation shown, out of how many it has. */
  coverage(kind: "company" | "industry" | "term" | "feature", id: string): Promise<{ translated: number; total: number }>;
}
