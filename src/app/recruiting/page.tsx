import type { Metadata } from "next";
import Link from "next/link";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { ScopeLine } from "@/components/feature/scope-line";
import { T } from "@/components/i18n/t";
import { BTOB_INQUIRY_FORM_URL } from "@/lib/support";

export const metadata: Metadata = {
  title: "採用で使う企業理解ページ（見本）",
  description:
    "有価証券報告書の実データで、応募者が会社の事業・業界の位置・給与と勤続を同じ物差しで読める企業理解ページの見本。見本は公開中の企業ページそのもので、数字はすべて出典に遡れます。",
  alternates: { canonical: "/recruiting" },
};

/**
 * 採用場面の企業理解ページ見本 (JCE-252, roadmap 65).
 * 方法5「聞く前に、持ち帰れる物を見せる」: the sample is a live company page
 * itself (no recruiting-specific copy or figures are invented), and the reading
 * order for candidates is stated in three steps. The one destination is the
 * BtoB inquiry form; prices and the free/paid boundary are not stated or
 * changed here. Annotations stay aggregated at the bottom.
 */
export default function RecruitingPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">FOR RECRUITING</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">
        <T m={{ ja: "採用で使う企業理解ページ（見本）", en: "Company-understanding page for recruiting (sample)" }} />
      </h1>
      <ScopeLine
        period={{
          ja: "見本は公開中の企業ページそのもので、数字の対象期は各ページに示しています",
          en: "The sample is a live company page itself; each figure's period is shown on the page",
        }}
        coverage={{
          ja: "掲載企業すべてのページが同じ型です",
          en: "Every listed company page follows the same form",
        }}
        source={{ ja: "有価証券報告書（EDINET）の印字値", en: "Printed figures from securities reports (EDINET)" }}
        className="mt-1.5"
      />
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T
          m={{
            ja: "説明会や選考の前に、応募者が「この会社は何で儲かっていて、業界のどこにいて、給与と勤続はどうなっているか」を、会社の宣伝ではなく有価証券報告書の実データで読める形です。すべての掲載企業が同じ型なので、志望企業同士を同じ物差しで比べられます。",
            en: "Before an information session or screening, candidates can read what a company earns from, where it sits in its industry, and its pay and tenure — from securities-report data, not company promotion. Every listed company follows the same form, so candidates can compare employers on the same yardstick.",
          }}
        />
      </p>

      <section aria-labelledby="recruiting-sample-heading" className="mt-8 border-y border-border py-5">
        <h2 id="recruiting-sample-heading" className="font-serif text-xl font-semibold">
          <T m={{ ja: "企業理解ページの見本", en: "Sample page" }} />
        </h2>
        <p className="mt-2 text-sm leading-6">
          <Link
            href="/companies/toyota"
            className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground"
          >
            <T
              m={{
                ja: "トヨタ自動車の企業ページを開く（見本）",
                en: "Open Toyota Motor's company page (sample)",
              }}
            />
          </Link>
        </p>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6">
          <li>
            <T
              m={{
                ja: "冒頭で、事業の内容と業界の中の位置（分類チップ）を見る",
                en: "At the top, see the business and its place in the industry (classification chips)",
              }}
            />
          </li>
          <li>
            <T
              m={{
                ja: "給与・勤続と財務の推移を、対象期と出典つきで読む",
                en: "Read pay, tenure and the financial trend, with period and source",
              }}
            />
          </li>
          <li>
            <T
              m={{
                ja: "直近の開示から、最新の提出書類と原文PDFへ進む",
                en: "From recent filings, open the latest filing and its original PDF",
              }}
            />
          </li>
        </ol>
      </section>

      <section aria-labelledby="recruiting-use-heading" className="mt-8">
        <h2 id="recruiting-use-heading" className="font-serif text-xl font-semibold">
          <T m={{ ja: "採用の場面での使い方", en: "How it is used in recruiting" }} />
        </h2>
        <ul className="mt-3 divide-y divide-border text-sm leading-6">
          <li className="py-3">
            <T
              m={{
                ja: "説明会の前に、自社の企業ページへのリンクを応募者へ渡す",
                en: "Share your company page link with candidates before the session",
              }}
            />
          </li>
          <li className="py-3">
            <T
              m={{
                ja: "面接で、応募者が読んできた事業・数字を共通の材料にする",
                en: "Use the business and figures candidates have read as shared material in interviews",
              }}
            />
          </li>
          <li className="py-3">
            <T
              m={{
                ja: "業界ページから、同業他社との位置関係も同じ型で見せる",
                en: "Show the position among industry peers in the same form, from the industry page",
              }}
            />
          </li>
        </ul>
      </section>

      <p className="mt-8">
        <TrackedLink
          href={BTOB_INQUIRY_FORM_URL}
          event="recruiting_to_btob"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          <T m={{ ja: "採用での活用を相談する（専用フォーム）", en: "Ask about recruiting use (dedicated form)" }} />
        </TrackedLink>
      </p>

      <div className="mt-10 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        <p>
          <T
            m={{
              ja: "注釈・出典: 企業ページの数字は有価証券報告書（EDINET）の印字値で、各ページに対象期と出典を示しています。会社の良し悪しの判定や順位は示しません。価格や利用条件はこのページでは示さず、相談の中で決めます。",
              en: "Notes and sources: company-page figures are printed values from securities reports (EDINET), with period and source shown on each page. No judgment or ranking of companies is shown. Prices and terms are not stated here; they are decided in consultation.",
            }}
          />
        </p>
      </div>
    </div>
  );
}
