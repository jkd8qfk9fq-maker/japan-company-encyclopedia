import { z } from "zod";
import {
  EXTERNAL_SOURCE_IDS,
  LICENSE_CLASSES,
  type CorporateNumberMatch,
  type ExternalDataFile,
  type ExternalDataRecord,
} from "@/types/external-data";

/**
 * Runtime schemas for external data (src/types/external-data.ts). Kept apart from schemas.ts because nothing in the
 * company content depends on them yet; strict like the rest, so an unknown key is an error.
 */

const kebab = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "kebab-case の id である必要があります");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 形式である必要があります");
const text = z.string().trim().min(1, "空にできません");
export const corporateNumberSchema = z.string().regex(/^[0-9]{13}$/, "法人番号は13桁の数字です");

const recordBase = {
  companyId: kebab,
  corporateNumber: corporateNumberSchema.optional(),
  sourceId: z.enum(EXTERNAL_SOURCE_IDS),
  sourceUrl: z.string().regex(/^https:\/\//, "https:// で始まる URL である必要があります"),
  dataCategory: kebab,
  dataItem: kebab,
  value: z.union([z.string(), z.number(), z.null()]),
  valueKind: z.enum(["printed", "calculated"]),
  period: text.optional(),
  publishedAt: isoDate.optional(),
  retrievedAt: isoDate,
  licenseClass: z.enum(LICENSE_CLASSES),
};

export const externalDataRecordSchema = z.discriminatedUnion("verificationStatus", [
  z.strictObject({
    ...recordBase,
    verificationStatus: z.enum(["officially-verified", "company-published"]),
    basisNote: text.optional(),
  }),
  // An estimate without its basis is a fabricated fact (invariant 1).
  z.strictObject({ ...recordBase, verificationStatus: z.literal("estimated-analysis"), basisNote: text }),
]);

export const corporateNumberMatchSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("matched"), corporateNumber: corporateNumberSchema, reason: text, basis: text }),
  z.strictObject({ status: z.enum(["multiple-candidates", "unmatched"]), reason: text, basis: text }),
]);

export const externalDataFileSchema = z.strictObject({
  source: text,
  generatedAt: isoDate,
  companies: z.record(kebab, z.array(externalDataRecordSchema)),
});

/** A record whose terms nobody has confirmed may be stored, never shown. */
export function isDisplayableExternalRecord(record: ExternalDataRecord): boolean {
  return record.licenseClass !== "unconfirmed";
}

// Both directions assignable: the schemas and the hand-written types cannot drift apart.
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type ExternalSchemaAgreement = [
  Assert<Mutual<z.infer<typeof externalDataRecordSchema>, ExternalDataRecord>>,
  Assert<Mutual<z.infer<typeof corporateNumberMatchSchema>, CorporateNumberMatch>>,
  Assert<Mutual<z.infer<typeof externalDataFileSchema>, ExternalDataFile>>,
];
