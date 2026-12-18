/**
 * External data, Phase 1 of the database expansion (docs/external-data-phase1.md): facts about a company that come
 * from outside its 有価証券報告書 — gBizINFO, e-Stat, 国税庁法人番号公表サイト, the company's own site.
 *
 * The 法人番号 is the key every source shares, and every value is kept as its own record with its own source,
 * retrieval date, licence and verification status: one page can mix sources, so "where is this from" must be
 * answerable per item, not per page.
 */

/**
 * The three ways a reader is told how far to trust an item.
 * - officially-verified: read from a government register or database (gBizINFO, 国税庁, e-Stat, EDINET).
 * - company-published: what the company says about itself (its own site, a press release), not checked by a third party.
 * - estimated-analysis: derived by this site from published figures; always carries the basis it was derived from.
 */
export const VERIFICATION_STATUSES = ["officially-verified", "company-published", "estimated-analysis"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  "officially-verified": "公式確認済み",
  "company-published": "企業公表",
  "estimated-analysis": "推定・分析",
};

/**
 * The terms an item may be republished under. "unconfirmed" means nobody has read the terms yet: such a record may be
 * stored while terms are checked, but is never shown (`isDisplayableExternalRecord`).
 */
export const LICENSE_CLASSES = ["government-standard-2.0", "pdl-1.0", "contract", "unconfirmed"] as const;
export type LicenseClass = (typeof LICENSE_CLASSES)[number];

/** Extended by adding to this list — the schema accepts exactly these, so a typo cannot create a new source. */
export const EXTERNAL_SOURCE_IDS = ["gbizinfo", "nta-corporate-number", "estat", "edinet", "official-site"] as const;
export type SourceId = (typeof EXTERNAL_SOURCE_IDS)[number];

type ExternalDataRecordBase = {
  companyId: string;
  /** 13 digits. Absent until the company has been matched (CorporateNumberMatch). */
  corporateNumber?: string;
  sourceId: SourceId;
  sourceUrl: string;
  /** kebab-case field the item belongs to (e.g. "subsidy", "certification"). */
  dataCategory: string;
  /** kebab-case item within the category. */
  dataItem: string;
  value: string | number | null;
  /** "printed": as the source gives it. "calculated": computed by code from printed values. */
  valueKind: "printed" | "calculated";
  /** The period the value describes, as the source states it. */
  period?: string;
  /** YYYY-MM-DD. The source's own date, when it states one. */
  publishedAt?: string;
  /** YYYY-MM-DD. When the item was retrieved. */
  retrievedAt: string;
  licenseClass: LicenseClass;
};

/** An estimate or analysis without its basis is not allowed to exist, so the type requires it. */
export type ExternalDataRecord =
  | (ExternalDataRecordBase & { verificationStatus: "officially-verified" | "company-published"; basisNote?: string })
  | (ExternalDataRecordBase & { verificationStatus: "estimated-analysis"; basisNote: string });

/**
 * The outcome of matching a listed company to the 法人番号 register. Only one confirmed candidate is "matched";
 * anything else stays unmatched with the reason, never resolved by guessing.
 */
export type CorporateNumberMatch =
  | { status: "matched"; corporateNumber: string; reason: string; basis: string }
  | { status: "multiple-candidates" | "unmatched"; corporateNumber?: undefined; reason: string; basis: string };

/** The data file, in the shape of the other per-field files (human-capital.json): records per company id. */
export type ExternalDataFile = {
  source: string;
  generatedAt: string;
  companies: Record<string, ExternalDataRecord[]>;
};

export type SourceAttribution = {
  /** The name the terms ask to be credited. */
  name: string;
  publisher: string;
  licenseClass: LicenseClass;
  license: string;
  /** Shown wherever the source's data appears. */
  credit: string;
  /** Shown when the data is processed (filtered, reshaped, combined); the terms require saying so. */
  modificationNote?: string;
  url: string;
};

/**
 * Credit and processing notices the sources' terms require. Wording to be checked against each terms document before
 * the first item is published (docs/external-data-phase1.md).
 */
export const SOURCE_ATTRIBUTIONS = {
  gbizinfo: {
    name: "gBizINFO",
    publisher: "経済産業省",
    licenseClass: "government-standard-2.0",
    license: "政府標準利用規約（第2.0版）",
    credit: "出典：「gBizINFO」（経済産業省）",
    modificationNote: "「gBizINFO」（経済産業省）のデータを加工して作成",
    url: "https://info.gbiz.go.jp/",
  },
  estat: {
    name: "政府統計の総合窓口（e-Stat）",
    publisher: "総務省統計局",
    licenseClass: "government-standard-2.0",
    license: "政府統計の総合窓口（e-Stat）利用規約・API機能利用規約",
    credit: "このサービスは、政府統計総合窓口(e-Stat)のAPI機能を使用していますが、サービスの内容は国によって保証されたものではありません。",
    modificationNote: "政府統計の総合窓口（e-Stat）のデータを加工して作成",
    url: "https://www.e-stat.go.jp/",
  },
  "nta-corporate-number": {
    name: "国税庁法人番号公表サイト",
    publisher: "国税庁",
    licenseClass: "pdl-1.0",
    license: "公共データ利用規約（第1.0版）",
    credit: "出典：国税庁法人番号公表サイト",
    modificationNote: "国税庁法人番号公表サイトのデータを加工して作成",
    url: "https://www.houjin-bangou.nta.go.jp/",
  },
} as const satisfies Partial<Record<SourceId, SourceAttribution>>;
