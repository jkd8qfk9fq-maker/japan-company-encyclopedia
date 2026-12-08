import type { Disclosure } from "@/types/disclosure";
import { formatDateJa } from "@/lib/utils/format";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";

/** The filing kind as EDINET names it, for the small label beside each date. */
export const DOC_TYPE_LABEL: Record<string, { ja: string; en: string }> = {
  "120": { ja: "有価証券報告書", en: "Annual securities report" },
  "130": { ja: "訂正有価証券報告書", en: "Amended annual securities report" },
  "140": { ja: "四半期報告書", en: "Quarterly securities report" },
  "150": { ja: "訂正四半期報告書", en: "Amended quarterly securities report" },
  "160": { ja: "半期報告書", en: "Semi-annual securities report" },
  "170": { ja: "訂正半期報告書", en: "Amended semi-annual securities report" },
  "180": { ja: "臨時報告書", en: "Extraordinary report" },
  "190": { ja: "訂正臨時報告書", en: "Amended extraordinary report" },
};

/**
 * 開示 (JCE-225): the company's recent EDINET filings, newest first — submitted date, the filing's own
 * description verbatim, and a link to the original PDF on EDINET. No rewriting, no summary, no judgement:
 * what the company filed and when, so a reader can see its latest moves and open the source in one tap.
 * Rendered only when the generated list holds filings for the company.
 */
export function DisclosureTimeline({
  disclosures,
  generatedAt,
  hideSourceNote = false,
}: {
  disclosures: Disclosure[];
  generatedAt: string;
  /**
   * Suppress the source line under the list. Pages that consolidate every
   * annotation at the bottom (PageAnnotations, 2026-12-08) set this and
   * carry the same source text in their annotation block instead.
   */
  hideSourceNote?: boolean;
}) {
  return (
    <div>
      <ol className="divide-y divide-border border-y border-border">
        {disclosures.map((disclosure) => (
          <li key={disclosure.docId} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
            <span className="figures w-32 shrink-0 text-sm text-muted-foreground">
              <F s={formatDateJa(disclosure.submittedAt)} />
            </span>
            <span className="min-w-0 flex-1 text-sm leading-6">
              <a
                href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${disclosure.docId}.pdf`}
                target="_blank"
                rel="noreferrer"
                className="link-ink break-words"
              >
                {disclosure.title}
              </a>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              <T m={DOC_TYPE_LABEL[disclosure.docTypeCode] ?? { ja: "開示書類", en: "Filing" }} />
            </span>
          </li>
        ))}
      </ol>
      {!hideSourceNote && (
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">
          出典: EDINET（金融庁）提出書類一覧（<F s={formatDateJa(generatedAt)} />取得）。書類名はEDINETの表示のままで、リンク先は原文PDFです。
        </span>
        <span data-l="en">
          Source: EDINET (Financial Services Agency) filing list, retrieved <F s={formatDateJa(generatedAt)} />. Titles are
          shown as EDINET lists them; each link opens the original PDF.
        </span>
      </p>
      )}
    </div>
  );
}
