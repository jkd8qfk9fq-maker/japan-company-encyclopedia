import { nextFiling } from "@/lib/next-filing";
import type { Disclosure } from "@/types/disclosure";
import { formatDateJa } from "@/lib/utils/format";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";

const dateEn = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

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
  const next = nextFiling(disclosures, generatedAt);
  return (
    <div>
      {next && (
        <p className="mb-3 text-sm leading-6">
          <span className="font-medium"><T m={{ ja: "次に出る書類：", en: "Next report: " }} /></span>
          <T m={DOC_TYPE_LABEL[next.kind]} />
          <span data-l="ja">（<F s={formatDateJa(next.periodEnd)} />まで）</span>
          <span data-l="en"> (to <F s={formatDateJa(next.periodEnd)} />)</span>
          <span className="block text-xs text-muted-foreground">
            {next.deadline && (
              <T m={{ ja: `提出期限は${formatDateJa(next.deadline)}（計算値：事業年度の終わりから3か月。休日なら次の開庁日）。`, en: `Due by ${dateEn(next.deadline)} (computed: three months after the fiscal year; the next working day if a holiday). ` }} />
            )}
            {next.lastYear && <T m={{ ja: `前年は${formatDateJa(next.lastYear)}に提出。`, en: `Last year's was filed on ${dateEn(next.lastYear)}.` }} />}
          </span>
        </p>
      )}
      <ol className="divide-y divide-border border-y border-border">
        {disclosures.map((disclosure) => (
          <li key={disclosure.docId} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
            <span className="figures w-32 shrink-0 text-sm text-muted-foreground">
              <F s={formatDateJa(disclosure.submittedAt)} />
            </span>
            {/* On a phone the title takes its own line: beside a long English kind it was squeezed to a few letters. */}
            <span className="order-last min-w-0 basis-full text-sm leading-6 sm:order-none sm:flex-1 sm:basis-0">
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
