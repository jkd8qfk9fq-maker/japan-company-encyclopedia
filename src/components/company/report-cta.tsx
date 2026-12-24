"use client";

import Link from "next/link";
import { T } from "@/components/i18n/t";
import { analysisEntitled, usePlan } from "@/lib/plan";

/**
 * The premium report's entrance (JCE-126). JCE-235 put it at the very top of every company page as a large
 * navy card; JCE-259 (operator instruction 2026-12-09) moves it under the hero image and compacts it to one
 * thin line, so the company name is the first thing on the page and the entrance does not disturb the
 * design. The explanation of what the report holds lives on the tap destination (/premium, or the report
 * itself for a subscriber); the line keeps only the name, the premium mark and a short gloss.
 *
 * The line itself discloses nothing: it shows to every reader of every released company. One entrance only.
 *
 * JCE-171: the report is a premium page, and this door routes by the reader's real plan (the same
 * `analysisEntitled` the report's own door, ReportGate, judges by): a subscriber's tap goes to the report,
 * everyone else's goes straight to /premium, the page that explains what the plan opens. The static HTML
 * carries the /premium href — the free view, as everywhere on this site — and the report href replaces it
 * once a paid plan is confirmed in this browser. The line reads the plan state, which lives in the browser,
 * so it is a Client Component. Every other door (the hero's contents line, the section tabs, the digest)
 * still points at the report's URL, and ReportGate sends those readers to /premium just the same.
 */
export function ReportCta({ companyId }: { companyId: string }) {
  const plan = usePlan();
  const href = analysisEntitled(plan) ? `/companies/${companyId}/report` : "/premium";
  return (
    <Link
      href={href}
      className="mt-3 flex min-h-11 items-center gap-2.5 border border-border border-l-[3px] border-l-navy bg-card px-3.5 py-2 text-foreground transition-colors hover:border-foreground/40 md:gap-3 md:px-4"
    >
      <span className="shrink-0 font-serif text-sm font-semibold md:text-base"><T m={{ ja: "企業レポート", en: "Company report" }} /></span>
      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">
        <T m={{ ja: "プレミアム", en: "Premium" }} />
      </span>
      <span className="hidden min-w-0 truncate text-xs text-muted-foreground sm:block md:text-[0.8125rem]">
        <T m={{ ja: "「この会社の今」と5期の数字を、印刷できる1枚に", en: "The company today and five years of figures, on one printable sheet" }} />
      </span>
      <span aria-hidden className="arrow-icon ml-auto shrink-0 text-base text-muted-foreground">
        →
      </span>
    </Link>
  );
}
