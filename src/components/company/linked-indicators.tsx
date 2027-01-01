import Link from "next/link";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { formatIndicatorValue, indicatorsForIndustry, latestObservation, observationPeriodLabel, observationPeriodLabelEn } from "@/lib/indicators";
import type { IndustryId } from "@/types/company";

/**
 * The public statistics matched to the company's industry. On the free page and not in the premium report: several
 * publishers' terms ask to be consulted before commercial reuse (JCE-464, docs/source-terms.md).
 */
export function LinkedIndicators({ industryId }: { industryId: IndustryId | null }) {
  const linked = industryId ? indicatorsForIndustry(industryId) : [];
  if (linked.length === 0) return null;
  return (
    <details className="group mb-14">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
        <T m={{ ja: `関連する経済指標（${linked.length}件）`, en: `Related economic indicators (${linked.length})` }} />
      </summary>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "この業界に対応づけた公的統計です。環境の提示であり、この会社の業績との因果を示すものではありません。", en: "Official statistics matched to this industry. They show the environment and do not indicate a causal link to this company's results." }} />
      </p>
      <ul className="mt-3 space-y-3">
        {linked.map(({ indicator, note }) => {
          const latest = latestObservation(indicator);
          return (
            <li key={indicator.id} className="text-sm leading-6">
              <Link href={`/indicators/${indicator.id}`} prefetch={false} className="font-medium underline underline-offset-4"><L s={indicator.name} /></Link>
              {latest && (
                <span className="figures block">
                  <T m={{ ja: observationPeriodLabel(indicator, latest.date), en: observationPeriodLabelEn(indicator, latest.date) }} />: {formatIndicatorValue(indicator, latest.value)} <L s={indicator.unit} />
                </span>
              )}
              <span className="block text-muted-foreground"><L s={note} /></span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
