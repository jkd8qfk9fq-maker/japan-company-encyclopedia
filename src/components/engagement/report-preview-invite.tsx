"use client";

import Link from "next/link";
import { useLocalStore } from "@/hooks/use-local-store";
import { analysisEntitled, usePlan } from "@/lib/plan";
import { markReportPreviewIntent, reportPreviewStore } from "@/lib/storage/stores";
import { T } from "@/components/i18n/t";
import { trackEvent } from "@/lib/analytics/runtime";

/**
 * The premium page's trial (JCE-189): before enrolling, a reader may open the head of one
 * company's report free — the first chapter only, one company per browser (the exception to
 * JCE-171 recorded in decisions). The link to the company list stands the intent in this browser
 * (and carries it on the URL), and the report's door takes the one company from there. A browser
 * that has already spent its one company is told so here and pointed at enrolment instead; a
 * browser whose plan is already live is told the reports stand fully open. Browser state only —
 * the server renders the unspent invitation, as with every user-local state on this site.
 */
export function ReportPreviewInvite() {
  const preview = useLocalStore(reportPreviewStore);
  const plan = usePlan();

  if (analysisEntitled(plan)) {
    return (
      <div className="prose-ja mt-4 space-y-4">
        <p>
          <T m={{ ja: "このブラウザではプレミアムが有効です。企業レポートは、すべての会社で全章が開きます。", en: "Premium is live in this browser. Company reports stand fully open, for every company." }} />
        </p>
        <p>
          <Link href="/companies" className="underline underline-offset-4">
            <T m={{ ja: "会社の一覧へ", en: "To the company list" }} />
          </Link>
        </p>
      </div>
    );
  }

  if (preview?.companyId) {
    return (
      <div className="prose-ja mt-4 space-y-4">
        <p>
          <T m={{ ja: "無料体験は、すでに1社で使っています。このブラウザでは、ほかの会社のレポート冒頭と、体験した会社のこの先の章は、プレミアムで開きます。", en: "The free preview has already been used on one company in this browser. Other companies' report heads, and the rest of that company's report, open with Premium." }} />
        </p>
        <p className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href={`/companies/${preview.companyId}/report`} className="underline underline-offset-4">
            <T m={{ ja: "体験した会社のレポートへ", en: "To the report you previewed" }} />
          </Link>
          <Link href="#premium-signup" className="underline underline-offset-4">
            <T m={{ ja: "申し込みへ", en: "To enrolment" }} />
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="prose-ja mt-4 space-y-4">
      <p>
        <T m={{ ja: "申し込む前に、企業レポートの冒頭を1社分だけ無料で開けます。会社の説明と主要な指標、3つの問いへの答え「この会社の今」が読めます。気になる会社を1社選んでください（無料体験は1社までです）。", en: "Before enrolling, you can open the head of one company's report free: the company's description, its key figures, and “This company, now” — the answers to the three questions. Choose one company you are curious about (the free preview is for one company only)." }} />
      </p>
      <p>
        {/* JCE-253: the premium-to-preview step of the report funnel, name only. */}
        <Link href="/companies?preview=1" onClick={() => { markReportPreviewIntent(); trackEvent("premium_to_report_preview"); }} className="underline underline-offset-4">
          <T m={{ ja: "会社の一覧から1社選ぶ", en: "Choose one from the company list" }} />
        </Link>
      </p>
    </div>
  );
}
