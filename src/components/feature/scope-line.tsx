import { T } from "@/components/i18n/t";
import type { Message } from "@/lib/i18n";

/**
 * The first-screen scope line shared by features and rankings (JCE-237): the period
 * covered, the number of companies (or industries) actually covered, and the source —
 * one minimal line under the title, in that order, on every such page. It is a summary
 * only: the formula, the basis and the full source list stay where they were, in the
 * method box / at the bottom of the page. An item with no data behind it is omitted,
 * never labelled as undisclosed.
 */
export function ScopeLine({
  period,
  coverage,
  source,
  className = "",
}: {
  period?: Message;
  coverage: Message;
  source?: Message;
  className?: string;
}) {
  const items: Message[] = [
    ...(period ? [{ ja: `対象期：${period.ja}`, en: `Period: ${period.en}` }] : []),
    { ja: `対象：${coverage.ja}`, en: `Coverage: ${coverage.en}` },
    {
      ja: `出典：${source?.ja ?? "有価証券報告書（EDINET）"}`,
      en: `Source: ${source?.en ?? "annual securities reports (EDINET)"}`,
    },
  ];
  return (
    <p className={`flex flex-wrap gap-x-3 gap-y-1 text-xs leading-5 text-muted-foreground ${className}`}>
      {items.map((item) => (
        <span key={item.ja}>
          <T m={item} />
        </span>
      ))}
    </p>
  );
}
