import { F } from "@/components/i18n/figure";
import { T } from "@/components/i18n/t";
import { formatDateJa } from "@/lib/utils/format";
import type { LargeHoldings } from "@/types/filing-tables";
import { CompanySection } from "./company-section";
import { RegistrationGate } from "./registration-gate";

type Report = LargeHoldings["reports"][number];
const minus = (percent: string) => percent.replace("-", "△");

function Reports({ caption, reports }: { caption: { ja: string; en: string }; reports: Report[] }) {
  return (
    <table className="w-full text-sm">
      <caption className="mb-2 text-left text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={caption} /></caption>
      <thead className="text-xs text-muted-foreground">
        <tr className="border-b border-border">
          <th scope="col" className="py-2 pr-3 text-left font-normal"><T m={{ ja: "届け出た人・会社", en: "Holder" }} /></th>
          <th scope="col" className="py-2 pl-3 text-right font-normal whitespace-nowrap"><T m={{ ja: "保有割合", en: "Share held" }} /></th>
        </tr>
      </thead>
      <tbody>
        {reports.map((r) => (
          <tr key={r.docId} className="border-b border-border/60 align-top">
            <td className="py-3 pr-3">
              <ul className="space-y-1">
                {r.holders.map((h, i) => (
                  <li key={i} className="break-words [overflow-wrap:anywhere]">
                    {h.name}
                    {r.holders.length > 1 && <span className="ml-2 text-xs tabular-nums whitespace-nowrap text-muted-foreground">{minus(h.ratio)}%</span>}
                  </li>
                ))}
                {r.more && <li className="text-xs text-muted-foreground"><T m={{ ja: `ほか${r.more}名`, en: `and ${r.more} more` }} /></li>}
              </ul>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                <F s={formatDateJa(r.asOf)} /><T m={{ ja: "時点　", en: ". " }} />
                <a href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${r.docId}.pdf`} target="_blank" rel="noopener noreferrer" className="link-ink">
                  <T m={r.corrects ? { ja: `訂正報告書（${r.docId}）`, en: `Correction (${r.docId})` } : { ja: `報告書（${r.docId}）`, en: `Report (${r.docId})` }} />
                </a>
              </p>
            </td>
            <td className="figures py-3 pl-3 text-right whitespace-nowrap">
              {r.ratio}%
              {r.previous && <span className="block text-xs leading-5 text-muted-foreground"><T m={{ ja: `前回 ${r.previous}%`, en: `Before: ${r.previous}%` }} /></span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 大量保有報告書 (JCE-423). Inside the free registration like the other shareholder data (JCE-326); newest first, never by size. */
export function LargeHoldingsSection({ data }: { data: LargeHoldings & { since: string; until: string } }) {
  const over = data.reports.filter((r) => Number(r.ratio) > 5);
  const under = data.reports.filter((r) => Number(r.ratio) <= 5);
  return (
    <CompanySection
      id="large-holdings"
      eyebrow="Holdings over 5%"
      title={<T m={{ ja: "株を5%より多く持つ人の届け出", en: "Reports of holdings over 5%" }} />}
      lead={<T m={{ ja: "上場会社の株を5%より多く持った人や会社は、原則として5営業日以内に国へ届け出ます。その後も、割合が1%以上変わると届け出ます。ここには、届け出た人ごとに一番新しい報告を、新しい順に載せています。", en: "Anyone who comes to hold more than 5% of a listed company must, in principle, report it to the authorities within five business days, and again when the share changes by 1% or more. This lists the latest report of each holder, newest first." }} />}
    >
      <p className="text-xs leading-5 text-muted-foreground">
        <T m={{ ja: `出典: 大量保有報告書・変更報告書（EDINET、${formatDateJa(data.since)}〜${formatDateJa(data.until)}に提出された分）`, en: `Source: large shareholding reports and change reports (EDINET, filed ${data.since} to ${data.until})` }} />
      </p>
      <div className="mt-6 max-w-3xl">
        <RegistrationGate
          title={<T m={{ ja: "5%を超える保有の届け出", en: "Reports of holdings over 5%" }} />}
          teaser={<T m={{ ja: "届け出た人・会社の名前、保有割合、前回の割合、報告書へのリンク", en: "Holders’ names, the share held, the share before, and links to the reports" }} />}
        >
          {over.length > 0 && <Reports caption={{ ja: "最新の報告で5%を超えている", en: "Over 5% in the latest report" }} reports={over} />}
          {under.length > 0 && (
            <details className={over.length > 0 ? "mt-4" : ""} open={over.length === 0}>
              <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground hover:text-foreground"><T m={{ ja: `最新の報告で5%以下になった届け出（${under.length}件）`, en: `5% or less in the latest report (${under.length})` }} /></summary>
              <Reports caption={{ ja: "5%以下になった", en: "5% or less" }} reports={under} />
            </details>
          )}
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            <T m={{ ja: `割合は報告書に書かれた日のもので、今の割合ではありません。5%以下になると、その後の変化は届け出の対象になりません。${formatDateJa(data.since)}より前に届け出て、その後に変化がない人は載っていません。家族やグループ会社が一緒に届け出た場合は、合計と、それぞれの割合を載せています。潜在株式を含むため、大株主の表の割合とは計算が違います。割合の高い・低いは、よい・悪いを示すものではありません。`, en: `The share is as of the date in the report, not today. Once it falls to 5% or less, later changes need not be reported. Holders who reported before ${data.since} and have not changed since are not listed. Where family members or group companies report together, the total and each one’s share are shown. Potential shares are included, so the calculation differs from the table of major shareholders. A high or low share is neither good nor bad. Names are as printed.` }} />
            {data.unread && <T m={{ ja: `このほかに、最新の報告を読み取れなかった届け出が${data.unread}件あります。`, en: ` The latest reports of ${data.unread} other holder${data.unread === 1 ? "" : "s"} could not be read.` }} />}
          </p>
        </RegistrationGate>
      </div>
    </CompanySection>
  );
}
