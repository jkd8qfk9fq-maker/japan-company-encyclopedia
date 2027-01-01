import Link from "next/link";
import { T } from "@/components/i18n/t";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";
import { TOPIC_EN, topicSearch, topicShareOf } from "@/lib/filing-topics";
import type { IndustryId } from "@/types/company";
import type { IndicatorBasis } from "@/types/indicator";

/** Why an indicator stands beside an industry (JCE-468): a count of filings, the statistic's own category, or the site's choice. */
export function LinkBasis({ basis, industryId }: { basis: IndicatorBasis; industryId: IndustryId }) {
  const line = "block text-xs leading-5 text-muted-foreground";
  if (basis.kind === "editorial") return <span className={line}><T m={{ ja: "対応の根拠：編集部の選択", en: "Basis: the editors’ choice" }} /></span>;
  if (basis.kind === "public-statistic")
    return <span className={line}><T m={{ ja: `対応の根拠：公的統計の区分（${basis.covers}）`, en: `Basis: a category of the official statistics (${UI_DICTIONARY_EN[basis.covers]})` }} /></span>;
  const share = topicShareOf(basis.topic, industryId);
  if (!share) return null;
  const percent = Math.round((share.mentions / share.companies) * 100);
  return (
    <span className={line}>
      <T m={{ ja: `対応の根拠：この業界の${percent}%（${share.mentions}/${share.companies}社）が、有報の「事業等のリスク」に「${share.term}」と書いています。`, en: `Basis: ${percent}% of this industry (${share.mentions}/${share.companies}) write “${share.term}” (${TOPIC_EN[basis.topic]}) in the risk section of their filing. ` }} />
      <Link href={topicSearch(share.term, industryId)} prefetch={false} className="whitespace-nowrap underline underline-offset-4"><T m={{ ja: "原文を探す", en: "Search the filings" }} /></Link>
    </span>
  );
}
