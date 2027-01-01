import { z } from "zod";
import { INDUSTRY_IDS, RELATIONSHIP_KINDS, STATEMENT_ROLES, type Company, type HumanCapitalData } from "@/types/company";
import { PREFECTURE_NAMES } from "@/lib/prefectures";
import type { Feature } from "@/types/feature";
import type { CompanyIdentifiersData } from "@/types/company-identifiers";
import type { HeadquartersData } from "@/types/headquarters";
import type { Industry } from "@/types/industry";
import type { Revision } from "@/types/revision";
import type { Source } from "@/types/source";
import type { Term } from "@/types/term";
import type { WebsiteData } from "@/types/website";
import type { DisclosureData } from "@/types/disclosure";
import type { BrandCatalogData } from "@/types/brand-catalog";
import type { AnnouncementData } from "@/types/announcement";
import type { BusinessDetailData } from "@/types/business-detail";
import type { ShareholdersData } from "@/types/shareholders";
import type { FilingTablesData } from "@/types/filing-tables";
import { OFFICER_CATEGORY_IDS, SHARE_CHANGE_REASONS } from "@/types/filing-tables";
import type { Indicator, IndustryIndicators } from "@/types/indicator";
import { STATEMENT_ITEM_ROLES, type StatementItemsData } from "@/types/statement-items";

/**
 * Runtime schemas for repository content.
 *
 * Content is JSON (so the local admin editor can rewrite it safely), and JSON
 * is not checked by the TypeScript compiler. Every file is parsed through
 * these schemas when it is loaded — a malformed file fails the build instead
 * of rendering — and every editor save is parsed before it is written.
 *
 * Objects are strict: an unknown key is an error, so a typo in a hand edit
 * ("sourceId" for "sourceIds") cannot pass silently. The type assertions at
 * the bottom stop these schemas and the hand-written types in src/types/ from
 * drifting apart.
 */

const kebab = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "kebab-case の id である必要があります");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 形式である必要があります");
const text = z.string().trim().min(1, "空にできません");

export const sourceSchema = z.strictObject({
  id: kebab,
  title: text,
  publisher: text,
  url: z.string().regex(/^https:\/\//, "https:// で始まる URL である必要があります"),
  publishedAt: isoDate.optional(),
  accessedAt: isoDate,
  docId: z.string().regex(/^S[0-9A-Z]{7}$/, "EDINET の書類 ID（S100XXXX）である必要があります").optional(),
  asOf: isoDate.optional(),
});

const sourced = { sourceIds: z.array(kebab), locator: text.optional() };

const perspectiveSchema = z.strictObject({
  disclosed: z.strictObject({ text, asOf: isoDate, ...sourced }).optional(),
  analysis: z.strictObject({ text, basis: text, asOf: isoDate, ...sourced }).optional(),
});

const contentStatusSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("published") }),
  z.strictObject({ state: z.literal("needs-attention"), notes: z.array(text).min(1) }),
  // Figures and sources only, with the writing not yet done. See ContentStatus.
  z.strictObject({ state: z.literal("figures-only") }),
]);

type BusinessShape = {
  id: string;
  name: string;
  shortName?: string;
  description: string;
  products?: string[];
  customers?: string[];
  children?: BusinessShape[];
  sourceIds: string[];
  locator?: string;
};

export const businessSchema: z.ZodType<BusinessShape> = z.lazy(() =>
  z.strictObject({
    id: kebab,
    name: text,
    shortName: text.optional(),
    description: text,
    products: z.array(text).optional(),
    customers: z.array(text).optional(),
    children: z.array(businessSchema).optional(),
    ...sourced,
  }),
);

export const companySchema = z.strictObject({
  id: kebab,
  code: z.string().regex(/^[0-9][0-9A-Z]{3}$/, "証券コードは4桁です"),
  // JCE-093: the filer's stable identities, copied from the official EDINET code list by
  // scripts/pipeline/assign-identity-codes.mjs. Optional because a filer the list does not
  // carry as listed (delisted, or not yet in the list) has neither — never inferred.
  edinetCode: z.string().regex(/^E[0-9]{5}$/, "EDINETコードは E と5桁の数字です").optional(),
  corporateNumber: z.string().regex(/^[0-9]{13}$/, "法人番号は13桁の数字です").optional(),
  name: text,
  officialName: text,
  // JCE-350: what the cover prints after the name in the same cell (「（旧会社名　…）」), verbatim — never part of the name.
  officialNameNote: text.optional(),
  nameEn: text.optional(),
  nameEnNote: text.optional(),
  shortNameEn: text.optional(),
  // Nullable and possibly empty only for a figures-only entry; checkCompany is
  // what ties these three to that status, because the shape alone cannot say
  // whether an empty entry is deliberate or unfinished.
  description: text.nullable(),
  listings: z
    .array(z.strictObject({ exchange: z.enum(["tse", "nse", "fse", "sse"]), market: text.optional() }))
    .min(1),
  industries: z.array(z.strictObject({ industryId: z.enum(INDUSTRY_IDS), primary: z.boolean().optional() })),
  businesses: z.array(businessSchema),
  businessModel: z
    .strictObject({
      description: text,
      products: z.array(text),
      customers: z.array(text),
      revenueSources: z.array(text),
      flow: z.array(
        z.strictObject({
          kind: z.enum(["company", "offering", "customer", "revenue", "profit"]),
          title: text,
          description: text,
        }),
      ),
      suppliers: z
        .array(z.strictObject({ name: text, description: text, businessIds: z.array(kebab).min(1).optional() }))
        .optional(),
      ...sourced,
    })
    .optional(),
  perspectives: z
    .strictObject({
      strategy: perspectiveSchema.optional(),
      competitiveAdvantage: perspectiveSchema.optional(),
      industryPosition: perspectiveSchema.optional(),
    })
    .optional(),
  financials: z.array(
    z.strictObject({
      fiscalYear: text,
      periodEnd: isoDate,
      revenue: z.number().int().nullable(),
      revenueLabel: text,
      profit: z.number().int().nullable(),
      profitLabel: text.nullable(),
      netIncome: z.number().int().nullable(),
      netIncomeLabel: text,
      totalAssets: z.number().int().nullable(),
      totalAssetsLabel: text.nullable(),
      netAssets: z.number().int().nullable(),
      netAssetsLabel: text.nullable(),
      employees: z.number().int().nonnegative().nullable(),
      currency: z.literal("JPY"),
      accountingStandard: z.enum(["ifrs", "jgaap", "usgaap"]),
      consolidated: z.boolean().optional(),
      revenueBasis: text.optional(),
      netIncomeBasis: text.optional(),
      note: text.optional(),
      // JCE-322: further rows of the same 主要な経営指標等の推移, as printed. Absent when the filing prints none
      // or the row could not be checked against a second filing (on a period registered before JCE-322, also when
      // the filing that period cites was not read). Shown in the long history's table and CSV, blank where absent.
      operatingCashFlow: z.number().int().nullable().optional(),
      investingCashFlow: z.number().int().nullable().optional(),
      financingCashFlow: z.number().int().nullable().optional(),
      cashAndEquivalentsEnd: z.number().int().nullable().optional(),
      dividendPerShare: z.number().nonnegative().nullable().optional(),
      ...sourced,
    }),
  ),
  // JCE-092: the full statements behind the learning layer's Phase B exercises — printed rows only,
  // cross-checked against `financials` (tests/data-integrity.test.ts), never a computed figure.
  financialStatements: z
    .array(
      z.strictObject({
        fiscalYear: text,
        periodEnd: isoDate,
        accountingStandard: z.enum(["ifrs", "jgaap", "usgaap"]),
        docId: z
          .string()
          .regex(/^S[0-9A-Z]{7}$/, "EDINET の書類 ID（S100XXXX）である必要があります")
          .optional(),
        consolidated: z.literal(false).optional(),
        incomeStatement: z
          .array(z.strictObject({ role: z.enum(STATEMENT_ROLES), label: text, amount: z.number().int() }))
          .min(1),
        balanceSheet: z
          .array(z.strictObject({ role: z.enum(STATEMENT_ROLES), label: text, amount: z.number().int() }))
          .min(1),
        cashFlowStatement: z
          .array(z.strictObject({ role: z.enum(STATEMENT_ROLES), label: text, amount: z.number().int() }))
          .min(1)
          .optional(),
        ...sourced,
      }),
    )
    .optional(),
  interimFinancials: z
    .array(
      z.strictObject({
        fiscalYear: text,
        period: z.literal("H1"),
        periodStart: isoDate,
        periodEnd: isoDate,
        revenue: z.number().int().nullable(),
        revenueLabel: text,
        profit: z.number().int().nullable(),
        profitLabel: text.nullable(),
        netIncome: z.number().int().nullable(),
        netIncomeLabel: text,
        currency: z.literal("JPY"),
        accountingStandard: z.enum(["ifrs", "jgaap", "usgaap"]),
        note: text.optional(),
        ...sourced,
      }),
    )
    .optional(),
  quarterlyEarnings: z
    .array(
      z.strictObject({
        fiscalYearEnd: isoDate,
        fiscalYear: text,
        quarter: z.union([z.literal(1), z.literal(3)]),
        revenue: z.number().int().nullable(),
        operatingIncome: z.number().int().nullable(),
        netIncome: z.number().int().nullable(),
        accountingStandard: z.enum(["ifrs", "jgaap", "usgaap"]),
        consolidated: z.boolean(),
        disclosedAt: isoDate,
        ...sourced,
      }),
    )
    .optional(),
  segmentRevenue: z
    .strictObject({
      fiscalYear: text,
      periodEnd: isoDate,
      label: text,
      items: z.array(z.strictObject({ businessId: kebab, amount: z.number().int().nonnegative() })).min(1),
      previous: z
        .strictObject({
          fiscalYear: text,
          periodEnd: isoDate,
          items: z.array(z.strictObject({ businessId: kebab, amount: z.number().int().nonnegative() })).min(1),
        })
        .optional(),
      profit: z
        .strictObject({
          label: text,
          items: z.array(z.strictObject({ businessId: kebab, profit: z.number().int(), sales: z.number().int().positive() })).min(1),
        })
        .optional(),
      capex: z
        .strictObject({
          label: text,
          items: z.array(z.strictObject({ businessId: kebab, amount: z.number().int().nonnegative() })).min(1),
        })
        .optional(),
      ...sourced,
    })
    .optional(),
  researchAndDevelopment: z
    .strictObject({
      fiscalYear: text,
      periodEnd: isoDate,
      label: text,
      amount: z.number().int().positive(),
      ...sourced,
    })
    .optional(),
  interestBearingDebt: z
    .strictObject({
      fiscalYear: text,
      periodEnd: isoDate,
      borrowings: z.strictObject({ opening: z.number().int().nonnegative(), closing: z.number().int().nonnegative() }),
      bonds: z.strictObject({ opening: z.number().int().nonnegative(), closing: z.number().int().nonnegative() }),
      ...sourced,
    })
    .optional(),
  regionalRevenue: z
    .strictObject({
      fiscalYear: text,
      periodEnd: isoDate,
      label: text,
      items: z
        .array(z.strictObject({ region: text, domestic: z.boolean(), amount: z.number().int().nonnegative() }))
        .min(1),
      ...sourced,
    })
    .optional(),
  regionalRevenueAbsence: z
    .strictObject({ fiscalYear: text, periodEnd: isoDate, reason: z.enum(["mostly-home", "home-only", "other-note"]), ...sourced })
    .optional(),
  workforce: z
    .strictObject({
      fiscalYear: text,
      asOf: isoDate,
      employees: z.number().int().nonnegative().nullable(),
      averageAnnualSalary: z.number().int().positive().nullable(),
      averageTenureYears: z.number().nonnegative().nullable(),
      averageTenureMonths: z.number().int().min(0).max(11).nullable(),
      // JCE-261: 平均年齢・人的資本開示の各比率（提出会社、印字どおりの割合）。無い会社は項目自体を出さない。
      averageAgeYears: z.number().min(15).max(80).nullable().optional(),
      averageAgeMonths: z.number().int().min(0).max(11).nullable().optional(),
      femaleManagerRatio: z.number().min(0).max(1).nullable().optional(),
      maleChildcareLeaveRatio: z.number().min(0).max(5).nullable().optional(),
      maleChildcareLeaveMethod: z.enum(["childcare-leave", "childcare-leave-etc", "womens-act"]).nullable().optional(),
      genderWageGapRatio: z.number().min(0).max(2).nullable().optional(),
      ...sourced,
    })
    .optional(),
  // JCE-066: 1株当たり配当額 (円) and 発行済株式総数 of the 提出会社 as printed — never a price, a yield or a market value.
  shareFacts: z
    .strictObject({
      fiscalYear: text,
      asOf: isoDate,
      dividendPerShare: z.number().nonnegative().nullable(),
      issuedShares: z.number().int().positive().nullable(),
      ...sourced,
    })
    .optional(),
  history: z.array(
    z.strictObject({
      // 1500: some 沿革 begin before 1600 (住友金属鉱山 dates its founding to 1590)
      year: z.number().int().min(1500).max(2100),
      title: text,
      description: text,
      significance: text,
      ...sourced,
    }),
  ),
  relatedCompanies: z.array(
    z.strictObject({
      companyId: kebab,
      relationship: z.enum(RELATIONSHIP_KINDS),
      description: text,
      ...sourced,
    }),
  ),
  sources: z.array(sourceSchema).min(1),
  status: contentStatusSchema,
  updatedAt: isoDate,
});

export const industrySchema = z.strictObject({
  id: z.enum(INDUSTRY_IDS),
  name: text,
  nameEn: text,
  description: text,
  structure: z.enum(["chain", "segments"]),
  categories: z.array(
    z.strictObject({
      id: kebab,
      name: text,
      role: z.enum(["stage", "input"]).optional(),
      description: text,
      companyIds: z.array(kebab),
      ...sourced,
    }),
  ),
  links: z
    .array(
      z.strictObject({
        industryId: z.enum(INDUSTRY_IDS),
        direction: z.enum(["from", "to"]),
        description: text,
        ...sourced,
      }),
    )
    .optional(),
  sources: z.array(sourceSchema).min(1),
  status: contentStatusSchema,
  updatedAt: isoDate,
  ...sourced,
});

export const termSchema = z.strictObject({
  id: kebab,
  term: text,
  reading: text.optional(),
  description: text,
  aliases: z.array(text).optional(),
  relatedTermIds: z.array(kebab).optional(),
  sources: z.array(sourceSchema).min(1),
  updatedAt: isoDate,
});

const featureBlockSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("paragraph"), text, sourceIds: z.array(kebab).optional() }),
  z.strictObject({ type: z.literal("heading"), text }),
  z.strictObject({ type: z.literal("quote"), text, attribution: text, sourceIds: z.array(kebab) }),
  z.strictObject({ type: z.literal("company-callout"), companyId: kebab, text }),
  z.strictObject({
    type: z.literal("data-table"),
    title: text.optional(),
    columns: z.array(text),
    rows: z.array(z.strictObject({ label: text, href: z.string().optional(), values: z.array(text), bar: z.number().optional() })),
    note: text,
  }),
]);

export const featureSchema = z.strictObject({
  id: kebab,
  title: text,
  subtitle: text.optional(),
  heroImage: z.string().optional(),
  heroImageAlt: z.string().optional(),
  body: z.array(featureBlockSchema),
  topic: text.optional(),
  keyFigures: z.array(z.strictObject({ value: text, label: text })).optional(),
  takeaways: z.array(text).optional(),
  scope: z.strictObject({
    period: z.strictObject({ ja: text, en: text }).optional(),
    coverage: z.strictObject({ ja: text, en: text }),
    source: z.strictObject({ ja: text, en: text }).optional(),
  }),
  relatedCompanies: z.array(kebab),
  relatedIndustries: z.array(z.enum(INDUSTRY_IDS)),
  relatedTerms: z.array(kebab),
  sources: z.array(sourceSchema),
  status: contentStatusSchema,
  publishedAt: isoDate,
  updatedAt: isoDate,
});

/** An economic-indicator snapshot (JCE-078 §4): the publisher's values only, never a site-made figure. */
export const indicatorSchema = z.strictObject({
  id: kebab,
  name: text,
  source: z.strictObject({
    name: text,
    url: z.string().regex(/^https:\/\//, "https:// で始まる URL である必要があります"),
  }),
  unit: text,
  frequency: z.enum(["monthly", "quarterly"]),
  observations: z
    .array(z.strictObject({ date: isoDate, value: z.number().finite() }))
    .min(1, "観測値が1件以上必要です"),
  updatedAt: isoDate,
});

/** The industry → indicator mapping (JCE-078 §4): an editorial table, versioned like other content. */
const indicatorBasisSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("filing-risk"), topic: kebab }),
  z.strictObject({ kind: z.literal("public-statistic"), covers: text }),
  z.strictObject({ kind: z.literal("editorial") }),
]);

export const industryIndicatorsSchema = z.strictObject({
  links: z.array(z.strictObject({ industryId: z.enum(INDUSTRY_IDS), indicatorId: kebab, note: text, noteEn: text.optional(), basis: indicatorBasisSchema })),
});

const approverSchema = z.strictObject({ id: kebab, name: text, kind: z.enum(["operator", "person", "agent"]) });

/** A formal approval is a person's; an agent's is a proxy and must say on whose authority, and on what basis. */
export const approvalSchema = z
  .strictObject({
    approver: approverSchema,
    approvedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/, "ISO 8601 の日時である必要があります"),
    reviewHash: z.string().regex(/^[0-9a-f]{8,64}$/).optional(),
    fields: z.array(text).optional(),
    onBehalfOf: approverSchema.optional(),
    basis: text.optional(),
  })
  .refine((a) => (a.approver.kind === "agent" ? a.onBehalfOf !== undefined && a.onBehalfOf.kind !== "agent" && a.basis !== undefined : a.onBehalfOf === undefined), {
    message: "AI の代理承認には onBehalfOf（人）と basis が要る。人の承認には onBehalfOf を付けない",
  });

export const revisionSchema = z.strictObject({
  id: kebab,
  targetType: z.enum(["company", "industry", "term", "feature"]),
  targetId: kebab,
  changedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/, "ISO 8601 の日時である必要があります"),
  reason: text.optional(),
  summary: text,
  before: z.unknown().optional(),
  after: z.unknown().optional(),
  approval: approvalSchema.optional(),
  corrects: kebab.optional(),
});

export const headquartersSchema = z.strictObject({
  source: z.strictObject({ title: text, publisher: text, url: z.string().regex(/^https:\/\//), downloadedAt: isoDate }),
  companies: z.record(kebab, z.strictObject({ prefecture: z.enum(PREFECTURE_NAMES), municipality: text })),
});

/** JCE-359: names taken since the filing (EDINET code list) and LEIs (GLEIF, CC0), generated by company-identifiers.mjs. */
const registerSource = z.strictObject({ source: text, asOf: isoDate });
export const companyIdentifiersSchema = z.strictObject({
  names: registerSource,
  lei: registerSource,
  companies: z.record(kebab, z.strictObject({ currentName: text.optional(), currentNameEn: text.optional(), lei: z.string().regex(/^[0-9A-Z]{18}\d{2}$/).optional() })),
});

/** JCE-261: 平均年齢・人的資本開示の機械読み取り層。各社の workforce が引用する有報そのものから読む。 */
export const humanCapitalSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  companies: z.record(
    kebab,
    z.strictObject({
      fiscalYear: text,
      asOf: isoDate,
      docId: z.string().regex(/^S[0-9A-Z]{7}$/),
      averageAgeYears: z.number().min(15).max(80).nullable(),
      averageAgeMonths: z.number().int().min(0).max(11).nullable(),
      femaleManagerRatio: z.number().min(0).max(1).nullable(),
      maleChildcareLeaveRatio: z.number().min(0).max(5).nullable(),
      maleChildcareLeaveMethod: z.enum(["childcare-leave", "childcare-leave-etc", "womens-act"]).nullable(),
      genderWageGapRatio: z.number().min(0).max(2).nullable(),
    }),
  ),
});

export const websitesSchema = z.strictObject({
  locator: text,
  readAt: isoDate,
  companies: z.record(kebab, z.strictObject({ url: z.string().regex(/^https?:\/\/[a-z0-9.-]+\/$/), sourceId: kebab })),
});

/** JCE-225: recent EDINET filings per company, generated from the documents list; titles verbatim. */
export const disclosuresSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  windowDays: z.number().int().positive(),
  companies: z.record(
    kebab,
    z.array(
      z.strictObject({
        docId: z.string().regex(/^S[0-9A-Z]{7}$/, "EDINET の書類 ID（S100XXXX）である必要があります"),
        submittedAt: isoDate,
        docTypeCode: z.enum(["120", "130", "140", "150", "160", "170", "180", "190"]),
        title: text,
      }),
    ),
  ),
});

/** JCE-227: brand/service/product pages from each company's own site (sitemap + OGP), verbatim. */
export const brandCatalogSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  companies: z.record(
    kebab,
    z.array(
      z.strictObject({
        url: z.string().regex(/^https?:\/\//),
        kind: z.enum(["brand", "products", "service", "business"]),
        title: text,
        description: text.optional(),
      }),
    ),
  ),
});

/** JCE-227 stage 3: announcement headlines from each company's own site (feed or IR page), verbatim. */
export const announcementsSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  companies: z.record(
    kebab,
    z.strictObject({
      source: z.enum(["rss", "ir-page"]),
      items: z.array(
        z.strictObject({
          date: isoDate,
          title: text,
          url: z.string().regex(/^https?:\/\//),
        }),
      ),
    }),
  ),
});

/** JCE-274: business detail pages from each company's own site, headings and paragraphs verbatim. */
export const businessDetailSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  companies: z.record(
    kebab,
    z.strictObject({
      fetchedAt: isoDate,
      pages: z
        .array(
          z.strictObject({
            url: z.string().regex(/^https?:\/\//),
            title: text,
            headings: z.array(text).max(6),
            paragraphs: z.array(text).min(1).max(4),
          }),
        )
        .min(1)
        .max(6),
    }),
  ),
});

const sharesAndYen = z.strictObject({ shares: z.number().int().nonnegative(), yen: z.number().int().nonnegative() });
const countOrDash = z.number().int().nonnegative().nullable();
/** 株価の推移, 主要な顧客 and 特定投資株式 of the newest 有報 (src/types/filing-tables.ts). */
export const filingTablesSchema = z.strictObject({
  companies: z.record(
    z.string(),
    z.strictObject({
      docId: z.string().regex(/^S[0-9A-Z]{7}$/),
      periodEnd: isoDate,
      price: z.array(z.strictObject({ period: z.string().regex(/^\d{4}-\d{2}$/), high: text, low: text })).min(1).optional(),
      customers: z.array(z.strictObject({ name: text, amount: z.number().int().positive(), segment: text.optional() })).optional(),
      holdings: z
        .array(z.strictObject({ name: text, shares: countOrDash, amount: countOrDash, priorShares: countOrDash, priorAmount: countOrDash, mutual: z.boolean().nullable() }))
        .min(1)
        .optional(),
      orders: z
        .strictObject({
          work: z.enum(["company", "whole"]).optional(),
          segments: z.array(z.strictObject({ name: text, orders: z.number().int().nullable(), backlog: countOrDash })),
          total: z.strictObject({ orders: z.number().int().nullable(), backlog: countOrDash }).nullable(),
        })
        .nullable()
        .optional(),
      plans: z
        .array(z.strictObject({ lead: z.array(text), rows: z.array(z.array(z.string()).min(3).max(7)).min(2), omitted: z.number().int().positive().optional() }).refine((p) => p.rows.every((r) => r.length === p.rows[0].length), "行の列数が違う"))
        .min(1)
        .max(6)
        .optional(),
      borrowings: z
        .strictObject({
          items: z.array(z.strictObject({ name: text, opening: countOrDash, closing: countOrDash, rate: text.nullable(), due: text.nullable() })).min(1),
          total: z.strictObject({ opening: countOrDash, closing: countOrDash }),
          repayments: z.array(z.strictObject({ name: text, amounts: z.array(countOrDash).length(4) })).min(1).optional(),
        })
        .optional(),
      regionalAssets: z
        .discriminatedUnion("state", [
          z.strictObject({ state: z.literal("listed"), items: z.array(z.strictObject({ name: text, amount: z.number().int().nonnegative() })).min(2), total: z.number().int().nonnegative() }),
          z.strictObject({ state: z.literal("mostly-japan") }),
          z.strictObject({ state: z.literal("none-abroad") }),
        ])
        .optional(),
      auditMatters: z.array(text.max(160)).max(12).optional(),
      dividends: z.array(z.strictObject({ kind: text.nullable(), record: isoDate, effective: isoDate, total: z.number().int().nonnegative(), perShare: z.string().regex(/^\d[\d,]*(\.\d+)?$/) })).min(1).optional(),
      payout: z.array(z.strictObject({ period: isoDate, ratio: z.string().regex(/^-?\d+(\.\d+)?$/).nullable() })).min(1).max(5).optional(),
      shareHistory: z
        .strictObject({
          items: z.array(z.strictObject({ when: text, change: z.number().int(), total: z.number().int().positive(), reasons: z.array(z.enum(SHARE_CHANGE_REASONS)).min(1).optional() })),
          total: z.number().int().positive(),
        })
        .optional(),
      buybacks: z
        .array(z.strictObject({ by: z.enum(["board", "meeting"]), decided: isoDate, from: isoDate, to: isoDate, limit: sharesAndYen, before: sharesAndYen, year: sharesAndYen }))
        .min(1)
        .optional(),
      facilities: z
        .strictObject({
          items: z.array(z.strictObject({ company: text.nullable(), where: text, what: text.nullable(), book: z.number().int().positive(), employees: countOrDash })).min(1),
          count: z.number().int().positive(),
        })
        .optional(),
      capitalRatio: z
        .strictObject({
          scope: z.enum(["連結", "単体"]),
          basis: z.enum(["国内基準", "国際統一基準"]),
          periods: z.array(z.strictObject({ date: isoDate, ratio: z.string().regex(/^\d{1,3}\.\d+$/), tier1: z.string().regex(/^\d{1,3}\.\d+$/).optional(), cet1: z.string().regex(/^\d{1,3}\.\d+$/).optional() })).min(1),
        })
        .optional(),
      loanClasses: z
        .array(
          z.strictObject({
            bank: text.optional(),
            periods: z.array(z.strictObject({ date: isoDate, bankrupt: z.number().nonnegative(), doubtful: z.number().nonnegative(), special: z.number().nonnegative(), normal: z.number().nonnegative() })).min(1),
          }),
        )
        .min(1)
        .optional(),
      facilityPlans: z
        .array(z.strictObject({ where: text.nullable(), what: text.nullable(), total: countOrDash, paid: countOrDash, start: text.nullable(), end: text.nullable() }))
        .min(1)
        .optional(),
      governance: z
        .strictObject({
          officers: z.strictObject({ men: z.number().int().nonnegative(), women: z.number().int().nonnegative() }).optional(),
          pay: z.array(z.strictObject({ category: z.enum(OFFICER_CATEGORY_IDS), people: countOrDash, amount: countOrDash })).min(1).optional(),
          audit: z.strictObject({ audit: countOrDash, other: countOrDash, previous: z.strictObject({ audit: countOrDash, other: countOrDash }).optional() }).optional(),
        })
        .optional(),
    }),
  ),
});

/**
 * JCE-326: shareholder and group-company data as the 有価証券報告書 prints it, registered into
 * src/data/shareholders-<n>.json shards (released companies only, scripts/pipeline/shareholders/).
 * Mirrors scripts/pipeline/shareholders/schema.mjs — the extractor's shape — plus the per-company
 * source class. Printed values only: a filed number is the XBRL text, a ratio keeps the tagged value
 * beside its percent form, 「－」 is null, and major shareholders carry no address key (strict objects
 * refuse one). Read at build time by the company page (shareholders-section.tsx), inside the registration gate.
 */
const printedText = text.refine((s) => !s.includes("\uFFFD"), "U+FFFD（文字化け）を含む");
const filedNumber = z.string().regex(/^\d+(\.\d+)?$/, "XBRLの数値表記ではない");
const printedRatio = z.strictObject({
  filed: filedNumber,
  percent: z.string().regex(/^\d+(\.\d+)?$/),
});
const shareholderInstant = z.enum(["CurrentYearInstant", "RecordDateInstant"]);

export const shareholdersSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  companies: z.record(
    kebab,
    z
      .strictObject({
        source: z.strictObject({
          docId: z.string().regex(/^S100[0-9A-Z]{4}$/, "EDINET書類管理番号ではない"),
          periodEnd: isoDate,
          filedAt: isoDate.optional(),
          amendsDocId: z
            .string()
            .regex(/^S100[0-9A-Z]{4}$/, "EDINET書類管理番号ではない")
            .nullable()
            .optional(),
          documentTypes: z.array(z.enum(["csv", "ixbrl"])).min(1),
          sourceClass: z.literal("edinet-filing"),
        }),
        majorShareholders: z
          .strictObject({
            instant: shareholderInstant,
            rows: z
              .array(
                z.strictObject({
                  rank: z.number().int().min(1),
                  name: printedText,
                  shares: filedNumber,
                  ratio: printedRatio,
                }),
              )
              .min(1),
            total: z.strictObject({ shares: filedNumber, ratio: printedRatio }).nullable(),
            /** The filed counts and 発行済株式総数 differ by a unit (JCE-382): kept as filed, never shown. */
            sharesConflict: z.literal(true).optional(),
          })
          .nullable(),
        ownership: z
          .array(
            z.strictObject({
              instant: shareholderInstant,
              shareClass: printedText,
              rows: z
                .array(
                  z.strictObject({
                    category: z.enum([
                      "government",
                      "financial-institutions",
                      "securities-firms",
                      "other-corporations",
                      "foreign-corporations",
                      "foreign-individuals",
                      "individuals",
                      "total",
                    ]),
                    label: printedText,
                    shareholders: filedNumber.nullable(),
                    units: filedNumber.nullable(),
                    ratio: printedRatio.nullable(),
                  }),
                )
                .min(1),
            }),
          )
          .nullable(),
        affiliates: z
          .array(
            z.strictObject({
              name: printedText,
              address: printedText.nullable(),
              capital: printedText.nullable(),
              capitalHeader: printedText,
              business: printedText.nullable(),
              voting: z.array(z.strictObject({ header: printedText, printed: printedText })).min(1),
              relation: z.enum(["parent", "subsidiary", "associate", "other-affiliate"]).nullable(),
              relationLabel: printedText.nullable(),
            }),
          )
          .nullable(),
        previous: z
          .strictObject({
            docId: z.string().regex(/^S100[0-9A-Z]{4}$/, "EDINET書類管理番号ではない"),
            periodEnd: isoDate,
            rows: z.array(z.strictObject({ name: printedText, percent: z.string().regex(/^\d+(\.\d+)?$/) })).min(1),
          })
          .optional(),
      })
      .refine((f) => f.majorShareholders || f.ownership || f.affiliates, "何も抽出していない会社は登録しない"),
  ),
});

/**
 * JCE-327: statement items — the printed income-statement lines (with the 研究開発費 note), the
 * printed debt / working-capital components, the printed balance-sheet totals and the printed cash-flow lines
 * (signed as filed), converted from the extraction dataset by
 * scripts/research/register-statement-items.mjs (released companies only). The role enum is the type
 * layer's STATEMENT_ITEM_ROLES itself. Printed values only: a line the filing does not print has no row
 * (absence is not zero), no total or difference is stored, and each period carries the document it was read from, its 連結/単体
 * perimeter, and the overlap gate it passed. Not yet in src/data; no display reads this layer.
 */
export const statementItemsSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  companies: z.record(
    kebab,
    z.strictObject({
      periods: z
        .array(
          z.strictObject({
            fiscalYear: text,
            periodEnd: isoDate,
            accountingStandard: z.enum(["ifrs", "jgaap", "usgaap"]),
            consolidated: z.boolean(),
            basisSource: z.literal("overlap-identity"),
            docId: z.string().regex(/^S[0-9A-Z]{7}$/, "EDINET の書類 ID（S100XXXX）である必要があります"),
            docTypeCode: z.enum(["120", "130"]).optional(),
            submittedAt: isoDate,
            column: z.enum(["Current", "Prior1", "Prior2", "Prior3", "Prior4"]),
            sourceKind: z.enum(["statement", "summary"]),
            sourceClass: z.literal("edinet-filing"),
            overlap: z.enum(["pass", "pass-rounding"]),
            overlapFields: z
              .array(z.enum(["revenue", "profit", "netIncome", "totalAssets", "netAssets"]))
              .min(2)
              .refine(
                (fields) => fields.includes("revenue") || fields.includes("totalAssets"),
                "照合項目に売上か総資産を含む必要があります",
              ),
            items: z
              .array(
                z.strictObject({
                  role: z.enum(STATEMENT_ITEM_ROLES),
                  // Null only for a filer-extension element with no 項目名 in the CSV; never invented.
                  label: text.nullable(),
                  element: z
                    .string()
                    .regex(/^[A-Za-z0-9_-]+:[A-Za-z0-9]+$/, "XBRL要素ID（接頭辞:要素名）である必要があります"),
                  amount: z.number().int(),
                }),
              )
              .min(1)
              .refine(
                (items) => new Set(items.map((i) => `${i.role}|${i.element}`)).size === items.length,
                "同一role・同一要素の項目が重複しています",
              ),
          }),
        )
        .min(1)
        .refine(
          (periods) =>
            periods.every((p, i) => i === 0 || periods[i - 1].periodEnd < p.periodEnd),
          "期は periodEnd の昇順で重複なく並ぶ必要があります",
        ),
    }),
  ),
});

/** JCE-057: the needs-attention entries released with their notes shown — an explicit, reviewed list. */
export const releasedWithNotesSchema = z.strictObject({
  decision: text,
  decidedAt: isoDate,
  rule: text,
  companies: z.array(kebab),
});

/**
 * JCE-212: the needs-attention entries released although their five-year table has blanks — every blank is the
 * filing's own printed "－" (no revenue booked yet, a first consolidated year that prints the balance sheet
 * only, a year with no business), never an extraction gap, and the notes state the reason as a fact.
 * Same list shape as JCE-057.
 */
export const releasedWithPrintedBlanksSchema = releasedWithNotesSchema;

/**
 * JCE-211: the figures-only entries released as figures-only pages — identity, listings, figures and sources,
 * with no written sections. Each entry carries the delisting date when a primary source (JPX's list of delisted
 * stocks) confirms one; the public note is composed in src/lib/release.ts, not stored per company.
 */
export const releasedFiguresOnlySchema = z.strictObject({
  decision: text,
  decidedAt: isoDate,
  rule: text,
  companies: z.array(z.strictObject({ id: kebab, delistedOn: isoDate.optional() })),
});

/** Parse or throw an error that names the file and the exact field. */
export function parseContent<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => `  ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
  throw new Error(`Invalid content in ${label}:\n${issues}`);
}

// ---------------------------------------------------------------------------
// Schema ⇄ type agreement. If a field is added to a type but not a schema (or
// the reverse), one of these lines stops compiling.

/**
 * A file of reference translations for one entry (JCE-128): src/data/translations/<locale>/{companies,industries,terms}/<id>.json. Each
 * key is hashText() of the exact Japanese it translates (src/lib/translation-check.ts), so editing the Japanese
 * orphans the old translation instead of leaving it beside text it no longer matches.
 */
export const translationFileSchema = z.strictObject({
  subject: z.strictObject({ kind: z.enum(["company", "industry", "term", "feature"]), id: kebab }),
  locale: z.enum(["en"]),
  method: z.literal("ai-reference-translation"),
  model: text,
  updatedAt: isoDate,
  entries: z.record(z.string().regex(/^[0-9a-f]{16}$/), text),
});
export type TranslationFile = z.infer<typeof translationFileSchema>;

// Flatten intersections (`Sourced & {...}`) so structurally identical types compare equal.
type Deep<T> = T extends (infer U)[] ? Deep<U>[] : T extends object ? { [K in keyof T]: Deep<T[K]> } : T;
type Equals<A, B> =
  (<T>() => T extends Deep<A> ? 1 : 2) extends <T>() => T extends Deep<B> ? 1 : 2 ? true : false;
type Assert<T extends true> = T;

export type SchemaAgreement = [
  Assert<Equals<z.infer<typeof sourceSchema>, Source>>,
  Assert<Equals<z.infer<typeof companySchema>, Company>>,
  Assert<Equals<z.infer<typeof headquartersSchema>, HeadquartersData>>,
  Assert<Equals<z.infer<typeof companyIdentifiersSchema>, CompanyIdentifiersData>>,
  Assert<Equals<z.infer<typeof humanCapitalSchema>, HumanCapitalData>>,
  Assert<Equals<z.infer<typeof websitesSchema>, WebsiteData>>,
  Assert<Equals<z.infer<typeof disclosuresSchema>, DisclosureData>>,
  Assert<Equals<z.infer<typeof brandCatalogSchema>, BrandCatalogData>>,
  Assert<Equals<z.infer<typeof announcementsSchema>, AnnouncementData>>,
  Assert<Equals<z.infer<typeof businessDetailSchema>, BusinessDetailData>>,
  Assert<Equals<z.infer<typeof shareholdersSchema>, ShareholdersData>>,
  Assert<Equals<z.infer<typeof filingTablesSchema>, FilingTablesData>>,
  Assert<Equals<z.infer<typeof statementItemsSchema>, StatementItemsData>>,
  Assert<Equals<z.infer<typeof industrySchema>, Industry>>,
  Assert<Equals<z.infer<typeof termSchema>, Term>>,
  Assert<Equals<z.infer<typeof featureSchema>, Feature>>,
  Assert<Equals<z.infer<typeof revisionSchema>, Revision>>,
  Assert<Equals<z.infer<typeof indicatorSchema>, Indicator>>,
  Assert<Equals<z.infer<typeof industryIndicatorsSchema>, IndustryIndicators>>,
];

/** 株主総会の議決の結果 (JCE-419): written by scripts/pipeline/meeting-votes.mjs only. */
const voteCount = z.number().int().nonnegative();
export const meetingVotesSchema = z.record(
  z.string(),
  z
    .array(
      z.strictObject({
        docId: z.string().regex(/^S[0-9A-Z]{7}$/),
        date: isoDate,
        proposals: z
          .array(
            z.strictObject({
              number: voteCount,
              title: text,
              by: z.enum(["shareholders", "both"]).optional(),
              votes: z.array(z.strictObject({ who: text.optional(), for: voteCount, against: voteCount, abstain: voteCount.nullable(), rate: z.string().regex(/^\d{1,3}(\.\d+)?$/), passed: z.boolean() })).min(1),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
);

/** 職場の実態 (JCE-425): written by scripts/pipeline/import-workplace-facts.mjs only. Figures are the publisher's, without the unit. */
const workplaceFigure = z.string().regex(/^\d{1,3}(\.\d+)?$/).optional();
export const workplaceFactsSchema = z.strictObject({
  asOf: isoDate,
  companies: z.record(
    z.string(),
    z.strictObject({
      updated: isoDate,
      overtime: workplaceFigure,
      paidLeave: workplaceFigure,
      paidLeaveDays: workplaceFigure,
      childcareMale: workplaceFigure,
      childcareFemale: workplaceFigure,
      femaleManagers: workplaceFigure,
      femaleOfficers: workplaceFigure,
      wageGap: workplaceFigure,
      tenureMale: workplaceFigure,
      tenureFemale: workplaceFigure,
      tenure: workplaceFigure,
      age: workplaceFigure,
      telework: z.boolean().optional(),
      sideJob: z.boolean().optional(),
      staff: z.number().int().positive().optional(),
      certificates: z.array(z.enum(["platinum-kurumin", "kurumin", "youth-yell", "eruboshi-1", "eruboshi-2", "eruboshi-3"])).min(1).optional(),
    }),
  ),
});
export type WorkplaceFacts = z.infer<typeof workplaceFactsSchema>["companies"][string];

/**
 * 特許・補助金 (JCE-446): written by scripts/pipeline/external/gbiz-patent-subsidy.py only, from
 * gBizINFO (経済産業省). Government-published data, kept apart from the filing and from what the
 * company says about itself. Patents are aggregated (counts, years, classes, the newest few) —
 * the full register is never stored. A company absent here either has no record or has not been
 * fetched yet (`checked` says which); neither is shown as 「なし」.
 */
export const gbizPatentSubsidySchema = z.strictObject({
  asOf: isoDate,
  checked: z.array(z.string()),
  companies: z.record(
    z.string(),
    z.strictObject({
      patent: z
        .strictObject({
          total: z.number().int().nonnegative(),
          trademark: z.number().int().positive().optional(),
          design: z.number().int().positive().optional(),
          byYear: z.array(z.strictObject({ year: z.number().int(), count: z.number().int().positive() })).max(15),
          topClasses: z
            .array(z.strictObject({ code: z.string(), name: z.string(), count: z.number().int().positive() }))
            .max(8),
          recent: z
            .array(
              z.strictObject({
                registrationNumber: z.string(),
                applicationDate: z.string(),
                title: z.string().min(1),
              }),
            )
            .max(8),
        })
        .optional(),
      subsidy: z
        .array(
          z.strictObject({
            dateOfApproval: z.string(),
            title: z.string().min(1),
            // 負の金額も原データのまま保持する（返還・精算等とみられる記録。表示は▲）。
            amount: z.string().regex(/^-?\d+$/).nullable(),
            department: z.string(),
          }),
        )
        .min(1)
        .optional(),
    }),
  ),
});
export type GbizPatentSubsidy = z.infer<typeof gbizPatentSubsidySchema>["companies"][string];

/**
 * 国の記録 (JCE-447): written by scripts/pipeline/external/gbizinfo-records.mjs only, from gBizINFO's bulk files.
 * Titles, issuers and prices are as published there. A company absent here has no record there — never 「なし」.
 */
const gbizRecord = z.strictObject({
  title: z.string().min(1),
  issuer: z.string(),
  detail: z.string().min(1).optional(),
  /** Newest first; empty when the source gives no date. */
  years: z.array(z.number().int().min(1900).max(2100)),
});
const gbizContract = z.strictObject({
  date: isoDate,
  title: z.string().min(1),
  price: z.number().int().nonnegative().nullable(),
  buyer: z.string(),
});
export const gbizRecordsSchema = z.strictObject({
  asOf: isoDate,
  companies: z.record(
    z.string(),
    z
      .strictObject({
        /** The register's name for the same 法人番号, only when it is not the entry's. */
        recordedName: z.string().min(1).optional(),
        commendation: z.array(gbizRecord).min(1).optional(),
        certification: z.array(gbizRecord).min(1).optional(),
        procurement: z
          .strictObject({
            total: z.number().int().positive(),
            byYear: z.array(z.strictObject({ year: z.number().int(), count: z.number().int().positive() })).min(1),
            buyers: z.array(z.strictObject({ name: z.string().min(1), count: z.number().int().positive() })).max(5),
            recent: z.array(gbizContract).min(1).max(8),
            largest: z.array(gbizContract).max(5),
          })
          .refine((p) => p.byYear.reduce((n, y) => n + y.count, 0) === p.total, "年別の件数の合計が総数と一致しません")
          .optional(),
      })
      .refine((c) => c.commendation || c.certification || c.procurement, "記録のない会社は載せません"),
  ),
});
export type GbizRecords = z.infer<typeof gbizRecordsSchema>["companies"][string];

/** 大量保有報告書 (JCE-423): written by scripts/pipeline/large-holdings.mjs only. */
const holdingPercent = z.string().regex(/^-?\d{1,3}\.\d{2}$/);
const edinetId = z.string().regex(/^S[0-9A-Z]{7}$/);
export const largeHoldingsSchema = z.record(
  z.string(),
  z.strictObject({
    reports: z
      .array(
        z.strictObject({
          docId: edinetId,
          submitted: isoDate,
          asOf: isoDate,
          ratio: holdingPercent,
          previous: holdingPercent.optional(),
          holders: z.array(z.strictObject({ name: text, ratio: holdingPercent })).min(1).max(5),
          more: z.number().int().positive().optional(),
          corrects: edinetId.optional(),
        }),
      )
      .min(1),
    unread: z.number().int().positive().optional(),
  }),
);
