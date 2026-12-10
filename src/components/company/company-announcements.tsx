import type { CompanyAnnouncements as CompanyAnnouncementsData } from "@/types/announcement";
import { formatDateJa } from "@/lib/utils/format";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import type { AnnotationPlacement } from "@/components/annotations/page-annotations";
import type { ReactNode } from "react";

/**
 * 企業の発表 (JCE-227): headline + date + link from the company's own website — its RSS feed or its
 * IR/news page. The company's unverified statements, so the section says so up front and stays apart
 * from the filing-verified sections; the body is never shown. Rendered only when the generated list
 * holds headlines for the company.
 */
/**
 * The 出典 line under the headlines, for the page-bottom 注釈・出典 when
 * collected there. The unverified notice at the top stays in both
 * placements, as in BrandCatalog.
 */
export function companyAnnouncementsAnnotations(
  announcements: CompanyAnnouncementsData,
  generatedAt: string,
): ReactNode[] {
  return [
    <span key="source">
      <span data-l="ja">
        出典: 公式サイト（{announcements.source === "rss" ? "自社RSS" : "IR・ニュースページ"}、
        <F s={formatDateJa(generatedAt)} />
        取得）。見出しは公式サイトの表示のままで、リンク先は公式サイトの各発表です。
      </span>
      <span data-l="en">
        Source: the company&apos;s official website (
        {announcements.source === "rss" ? "its RSS feed" : "its IR/news page"}), retrieved{" "}
        <F s={formatDateJa(generatedAt)} />. Headlines are shown as the site prints them; each link opens that
        announcement.
      </span>
    </span>,
  ];
}

export function CompanyAnnouncements({
  announcements,
  generatedAt,
  annotations = "inline",
}: {
  announcements: CompanyAnnouncementsData;
  generatedAt: string;
  annotations?: AnnotationPlacement;
}) {
  return (
    <div>
      <p className="mb-5 border-l-2 border-border pl-3 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">以下は企業が発表した内容の見出しです。日本企業百科事典による検証は行っていません。</span>
        <span data-l="en">
          Below are the headlines of what the company itself has announced. They have not been verified by this
          encyclopedia.
        </span>
      </p>
      <ol className="divide-y divide-border border-y border-border">
        {announcements.items.map((item) => (
          <li key={item.url + item.date} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
            <span className="figures w-32 shrink-0 text-sm text-muted-foreground">
              <F s={formatDateJa(item.date)} />
            </span>
            <span className="min-w-0 flex-1 text-sm leading-6">
              <a href={item.url} target="_blank" rel="noreferrer" className="link-ink break-words">
                {item.title}
              </a>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              <T m={{ ja: "公式サイト", en: "Official site" }} />
            </span>
          </li>
        ))}
      </ol>
      {annotations === "inline" && (
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">
          出典: 公式サイト（{announcements.source === "rss" ? "自社RSS" : "IR・ニュースページ"}、
          <F s={formatDateJa(generatedAt)} />
          取得）。見出しは公式サイトの表示のままで、リンク先は公式サイトの各発表です。
        </span>
        <span data-l="en">
          Source: the company&apos;s official website (
          {announcements.source === "rss" ? "its RSS feed" : "its IR/news page"}), retrieved{" "}
          <F s={formatDateJa(generatedAt)} />. Headlines are shown as the site prints them; each link opens that
          announcement.
        </span>
      </p>
      )}
    </div>
  );
}
