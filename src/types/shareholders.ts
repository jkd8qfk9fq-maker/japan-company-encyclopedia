/**
 * Shareholder and group-company data as the 有価証券報告書 prints it (JCE-326):
 * 【大株主の状況】, 【所有者別状況】 and 【関係会社の状況】, extracted by scripts/pipeline/shareholders/ and
 * registered into src/data/shareholders-<n>.json shards for released companies only. Every value is the
 * printed one — a ratio keeps the tagged value and its percent form (the decimal point moved, never a
 * division), a 「－」 is null, and nothing absent from the filing is estimated or filled in. Major
 * shareholders' addresses are not kept. The company page reads it at build time
 * (src/components/company/shareholders-section.tsx), its full tables inside the registration gate.
 */

/** A ratio as tagged (0.1956) and as printed (19.56 ％) — the second is the first with the decimal point moved. */
export interface PrintedRatio {
  filed: string;
  percent: string;
}

/** Where one company's values were read: one 有報, one fiscal year end, with its source class. */
export interface ShareholderSource {
  docId: string;
  periodEnd: string;
  /** This document's 提出日, as the CSV's file name gives it (a 訂正有報 keeps the original's cover date). */
  filedAt?: string;
  /** Only on a 訂正有価証券報告書: the document it corrects, or null when the filing tags something else there. */
  amendsDocId?: string | null;
  /** type=5 (XBRL→CSV) for the structured facts, type=1 (inline XBRL) for the 【関係会社の状況】 table. */
  documentTypes: ("csv" | "ixbrl")[];
  /** The verified-filing source class, kept apart from 企業公表 / 公式サイト記載 layers. */
  sourceClass: "edinet-filing";
}

export interface MajorShareholder {
  rank: number;
  name: string;
  shares: string;
  ratio: PrintedRatio;
}

export type OwnershipCategory =
  | "government"
  | "financial-institutions"
  | "securities-firms"
  | "other-corporations"
  | "foreign-corporations"
  | "foreign-individuals"
  | "individuals"
  | "total";

export interface OwnershipRow {
  category: OwnershipCategory;
  /** The 項目名 the taxonomy gives the row, without the measure prefix. */
  label: string;
  /** null where the filing prints 「－」. */
  shareholders: string | null;
  units: string | null;
  ratio: PrintedRatio | null;
}

export type AffiliateRelation = "parent" | "subsidiary" | "associate" | "other-affiliate";

export interface Affiliate {
  name: string;
  address: string | null;
  capital: string | null;
  /** The column heading the capital sits under — it carries the unit when the cells print bare numbers. */
  capitalHeader: string;
  business: string | null;
  voting: { header: string; printed: string }[];
  /** Only when the table or the heading above it prints the group (連結子会社, 親会社 …). */
  relation: AffiliateRelation | null;
  relationLabel: string | null;
}

/** The instant a table is tagged at: the period end, or the record date (基準日) some filings print it as of. */
export type ShareholderInstant = "CurrentYearInstant" | "RecordDateInstant";

export interface CompanyShareholders {
  source: ShareholderSource;
  majorShareholders: {
    instant: ShareholderInstant;
    rows: MajorShareholder[];
    /** The 計 row as printed, when it is tagged. */
    total: { shares: string; ratio: PrintedRatio } | null;
    /** The filed counts and 発行済株式総数 differ by a unit (JCE-382): kept as filed, never shown. */
    sharesConflict?: true;
  } | null;
  /** One table per share class (OrdinaryShareMember …). */
  ownership: { instant: ShareholderInstant; shareClass: string; rows: OwnershipRow[] }[] | null;
  /** Only for companies whose same-filing inline XBRL was available; absent is not "no affiliates". */
  affiliates: Affiliate[] | null;
  /** What the filing of the year before prints about the major shareholders (JCE-375); absent when it was not read. */
  previous?: { docId: string; periodEnd: string; rows: { name: string; percent: string }[] };
}

export interface ShareholdersData {
  source: string;
  /** YYYY-MM-DD the layer was registered from the extraction dataset. */
  generatedAt: string;
  companies: Record<string, CompanyShareholders>;
}
