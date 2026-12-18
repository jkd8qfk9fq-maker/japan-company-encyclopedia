import { isDisplayableExternalRecord } from "@/lib/content/external-data-schemas";
import { formatDateJa } from "@/lib/utils/format";
import { SOURCE_ATTRIBUTIONS, VERIFICATION_STATUS_LABELS, type ExternalDataRecord, type SourceAttribution } from "@/types/external-data";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";

const STATUS_EN = {
  "officially-verified": "Officially verified",
  "company-published": "Published by the company",
  "estimated-analysis": "Estimate / analysis",
} as const;

/**
 * Which of the three kinds an external item is, and the credit and processing notice its source's terms require.
 * Renders nothing for a record whose terms are unconfirmed — it may be stored, never shown.
 */
export function ExternalDataAttribution({ record, className }: { record: ExternalDataRecord; className?: string }) {
  if (!isDisplayableExternalRecord(record)) return null;
  const attribution: SourceAttribution | undefined = (SOURCE_ATTRIBUTIONS as Partial<Record<string, SourceAttribution>>)[record.sourceId];

  return (
    <p className={`text-xs leading-5 text-muted-foreground ${className ?? ""}`}>
      <span className="mr-2 inline-flex items-center rounded-full border border-border px-2 py-0.5 text-foreground">
        <T m={{ ja: VERIFICATION_STATUS_LABELS[record.verificationStatus], en: STATUS_EN[record.verificationStatus] }} />
      </span>
      {attribution && (
        <>
          {attribution.credit}
          {attribution.modificationNote && <>（{attribution.modificationNote}）</>}
          {" · "}
        </>
      )}
      {record.verificationStatus === "estimated-analysis" && <>{record.basisNote} · </>}
      <span data-l="ja">取得 <F s={formatDateJa(record.retrievedAt)} /></span>
      <span data-l="en" lang="en" hidden>Retrieved <F s={formatDateJa(record.retrievedAt)} /></span>
    </p>
  );
}
