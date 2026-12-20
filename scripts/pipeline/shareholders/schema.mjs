/**
 * The shape of a company's shareholder and group-company data, kept apart from the company entry (JCE-326 仮): one file
 * per company, `shareholders/<company-id>.json` in the design, not written by anything yet. Every value is the one the
 * 有価証券報告書 prints — a ratio is never computed here; a figure the filing does not print is absent, not estimated.
 *
 * Addresses of major shareholders are not kept: the project has no policy for a private person's address, and the name,
 * shares and ratio are what the 【大株主の状況】 says about who owns the company.
 */
import { z } from "zod";

/** Printed text: not empty after trimming, and no U+FFFD — a replacement character means the bytes were misread. */
export const printedText = z.string().trim().min(1).refine((s) => !s.includes("\uFFFD"), "U+FFFD（文字化け）を含む");
/** A filed XBRL numeric value as written: digits with at most one decimal point, no sign, no grouping. */
const filedNumber = z.string().regex(/^\d+(\.\d+)?$/, "XBRLの数値表記ではない");
const docId = z.string().regex(/^S100[0-9A-Z]{4}$/, "EDINET書類管理番号ではない");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Where the values were read: one 有報, one fiscal year end. Required on every file. */
export const shareholderSourceSchema = z.strictObject({
  docId,
  periodEnd: isoDate,
  /**
   * This document's 提出日, as the CSV's file name gives it. Not FilingDateCoverPage: a 訂正有価証券報告書 keeps the
   * original's cover date there.
   */
  filedAt: isoDate.optional(),
  /**
   * Present only on a 訂正有価証券報告書: the document it corrects (IdentificationOfDocumentSubjectToAmendmentDEI), or
   * null when the filing tags something else there (an EDINET code has been seen) — it is not looked up.
   */
  amendsDocId: docId.nullable().optional(),
  /** type=5 (XBRL→CSV) for the structured facts, type=1 (inline XBRL) for the 【関係会社の状況】 table. */
  documentTypes: z.array(z.enum(["csv", "ixbrl"])).min(1),
});

/** A ratio as tagged (0.1956) and as printed (19.56 ％) — the second is the first with the decimal point moved. */
const ratioSchema = z.strictObject({ filed: filedNumber, percent: z.string().regex(/^\d+(\.\d+)?$/) });

export const majorShareholderSchema = z.strictObject({
  rank: z.number().int().min(1),
  name: printedText,
  shares: filedNumber,
  ratio: ratioSchema,
});

export const OWNERSHIP_CATEGORIES = /** @type {const} */ ([
  "government", "financial-institutions", "securities-firms", "other-corporations",
  "foreign-corporations", "foreign-individuals", "individuals", "total",
]);

export const ownershipRowSchema = z.strictObject({
  category: z.enum(OWNERSHIP_CATEGORIES),
  /** The 項目名 the taxonomy gives the row, e.g. 「株主数－金融機関」 without the measure prefix. */
  label: printedText,
  /** null where the filing prints 「－」. */
  shareholders: filedNumber.nullable(),
  units: filedNumber.nullable(),
  ratio: ratioSchema.nullable(),
});

export const AFFILIATE_RELATIONS = /** @type {const} */ (["parent", "subsidiary", "associate", "other-affiliate"]);

export const affiliateSchema = z.strictObject({
  name: printedText,
  address: printedText.nullable(),
  capital: printedText.nullable(),
  /** The column heading the capital sits under — it carries the unit when the cells print bare numbers. */
  capitalHeader: printedText,
  business: printedText.nullable(),
  voting: z.array(z.strictObject({ header: printedText, printed: printedText })).min(1),
  /** Only when the table or the heading above it prints the group (連結子会社, 親会社 …). */
  relation: z.enum(AFFILIATE_RELATIONS).nullable(),
  relationLabel: printedText.nullable(),
});

/** The instant the table is tagged at: the period end, or the record date (基準日) some filings print it as of. */
const instantSchema = z.enum(["CurrentYearInstant", "RecordDateInstant"]);

export const shareholdersFileSchema = z.strictObject({
  companyId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  source: shareholderSourceSchema,
  majorShareholders: z.strictObject({
    instant: instantSchema,
    rows: z.array(majorShareholderSchema).min(1),
    /** The 計 row as printed, when it is tagged. */
    total: z.strictObject({ shares: filedNumber, ratio: ratioSchema }).nullable(),
  }).nullable(),
  /** One table per share class (OrdinaryShareMember …). */
  ownership: z.array(z.strictObject({ instant: instantSchema, shareClass: printedText, rows: z.array(ownershipRowSchema).min(1) })).nullable(),
  affiliates: z.array(affiliateSchema).nullable(),
}).refine((f) => f.majorShareholders || f.ownership || f.affiliates, "何も抽出していないファイルは作らない");
