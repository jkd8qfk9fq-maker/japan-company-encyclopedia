import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { INDICATOR_PROVIDERS, indicatorCatalog, indicatorFirstSeen, indicatorProvenance } from "@/lib/indicator-catalog";
import { formatDateJa } from "@/lib/utils/format";

/** What a reader needs to find the same figures at the publisher, and to tell which file ours were read from (JCE-462). */
export function IndicatorRecord({ id, latest }: { id: string; latest: string | undefined }) {
  const entry = indicatorCatalog[id];
  if (!entry) return null;
  const fetched = indicatorProvenance[id];
  const seen = latest ? indicatorFirstSeen[id]?.[latest] : undefined;
  const rows: { key: string; label: { ja: string; en: string }; value: React.ReactNode }[] = [
    { key: "provider", label: { ja: "取得元", en: "Obtained from" }, value: <T m={INDICATOR_PROVIDERS[entry.provider]} /> },
    { key: "series", label: { ja: "系列", en: "Series" }, value: <span className="break-all"><L s={entry.seriesId} /></span> },
    {
      key: "adjusted",
      label: { ja: "季節調整", en: "Seasonal adjustment" },
      value: <T m={entry.seasonallyAdjusted === null ? { ja: "公表機関の表示なし", en: "Not stated by the publisher" } : entry.seasonallyAdjusted ? { ja: "あり", en: "Adjusted" } : { ja: "なし（原数値）", en: "Not adjusted" }} />,
    },
    ...(entry.baseYear ? [{ key: "base", label: { ja: "基準年", en: "Base year" }, value: <T m={{ ja: `${entry.baseYear}年`, en: String(entry.baseYear) }} /> }] : []),
    ...(fetched?.publishedOn ? [{ key: "published", label: { ja: "公表機関の更新日", en: "Updated by the publisher" }, value: <F s={formatDateJa(fetched.publishedOn)} /> }] : []),
    ...(seen ? [{ key: "seen", label: { ja: "最新の値を初めて確認した日", en: "Latest value first seen" }, value: <F s={formatDateJa(seen)} /> }] : []),
    ...(fetched ? [{ key: "hash", label: { ja: "取得したファイルの照合値（SHA-256）", en: "Checksum of the source file (SHA-256)" }, value: <span className="font-mono text-xs break-all">{fetched.sha256}</span> }] : []),
  ];
  return (
    <section className="mt-10">
      <h2 className="font-serif text-lg font-semibold"><T m={{ ja: "データの記録", en: "About this data" }} /></h2>
      <dl className="mt-3 grid gap-x-6 text-sm sm:grid-cols-[12rem_1fr]">
        {rows.map((row) => (
          <div key={row.key} className="border-b border-border/70 py-2 sm:col-span-2 sm:grid sm:grid-cols-subgrid">
            <dt className="text-muted-foreground"><T m={row.label} /></dt>
            <dd className="min-w-0">{row.value}</dd>
          </div>
        ))}
      </dl>
      {entry.note && <p className="mt-3 text-sm leading-6"><T m={entry.note} /></p>}
      {entry.provider === "boj" && (
        // The bank asks services that use its API to print this sentence as it stands.
        <p className="mt-3 text-xs leading-5 text-muted-foreground"><T m={{ ja: "このサービスは、日本銀行時系列統計データ検索サイトのAPI機能を使用しています。サービスの内容は日本銀行によって保証されたものではありません。", en: "This service uses the API of the Bank of Japan Time-Series Data Search. Its contents are not guaranteed by the Bank of Japan." }} /></p>
      )}
      {id.startsWith("eurozone-") && (
        // Eurostat asks whoever adapts its data to say so, and that it is not answerable for the result (JCE-478).
        <p className="mt-3 text-xs leading-5 text-muted-foreground"><T m={{ ja: "データの出典はEurostatです。グラフと前年比などの計算はこのサイトが行ったもので、Eurostatはその結果に責任を負いません。", en: "Source of the data: Eurostat. The charts and the calculations such as year-on-year change are this site’s own; Eurostat is not responsible for them." }} /></p>
      )}
      {entry.rights === "copyrighted-citation-required" && (
        <p className="mt-3 text-xs leading-5 text-muted-foreground"><T m={{ ja: "この系列は、公表機関が著作権を持つデータです。FREDの「出典の表示が必要」の区分に従い、公表機関とFREDを出典として示しています。", en: "This series is copyrighted by its publisher. It is shown under FRED’s “Copyrighted: Citation required” class, citing the publisher and FRED." }} /></p>
      )}
    </section>
  );
}
