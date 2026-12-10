import type { BrandCatalogItem } from "@/types/brand-catalog";
import { formatDateJa } from "@/lib/utils/format";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import type { AnnotationPlacement } from "@/components/annotations/page-annotations";
import type { ReactNode } from "react";

/** The business path the page sits under, as a small fact label — never a judgement about the company. */
const KIND_LABEL: Record<BrandCatalogItem["kind"], { ja: string; en: string }> =
  {
    brand: { ja: "ブランド", en: "Brand" },
    products: { ja: "製品・商品", en: "Products" },
    service: { ja: "サービス", en: "Service" },
    business: { ja: "事業", en: "Business" },
  };

/**
 * 事業・ブランド (JCE-227): the brand / service / product pages the company's own website lists in its
 * sitemap, with each page's own og:title and og:description verbatim. This is 公式サイト記載 — the
 * company's own words, not verified against its filing — so the section says so up front and stays
 * apart from the filing-verified sections. No image is shown. Rendered only when the generated
 * catalog holds pages for the company.
 */
/**
 * The 出典 line under the catalog, for the page-bottom 注釈・出典 when
 * collected there. The unverified-by-the-encyclopedia notice at the top of
 * the section stays in both placements: it separates this source class from
 * the filing-verified sections before the reader meets the names.
 */
export function brandCatalogAnnotations(generatedAt: string): ReactNode[] {
  return [
    <span key="source">
      <span data-l="ja">
        出典: 公式サイト（
        <F s={formatDateJa(generatedAt)} />
        取得）。ページ名と説明文は公式サイトの表示のままで、リンク先は公式サイトの各ページです。
      </span>
      <span data-l="en">
        Source: the company&apos;s official website, retrieved{" "}
        <F s={formatDateJa(generatedAt)} />. Names and descriptions are shown
        as the site prints them; each link opens that page.
      </span>
    </span>,
  ];
}

export function BrandCatalog({
  items,
  generatedAt,
  annotations = "inline",
}: {
  items: BrandCatalogItem[];
  generatedAt: string;
  annotations?: AnnotationPlacement;
}) {
  return (
    <div>
      <p className="mb-5 border-l-2 border-border pl-3 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">
          以下は公式サイトに記載された事業・ブランド・サービスのページ名と説明文です。日本企業百科事典による検証は行っていません。
        </span>
        <span data-l="en">
          Below are the business, brand and service pages as named and described
          on the company&apos;s official website. They have not been verified by
          this encyclopedia.
        </span>
      </p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.url} className="border border-border p-4">
            <span className="text-[0.6875rem] tracking-[0.08em] text-muted-foreground">
              <T m={KIND_LABEL[item.kind]} />
            </span>
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="link-ink mt-1 block break-words text-sm font-medium leading-6"
            >
              {item.title}
            </a>
            {item.description && (
              <p className="mt-1.5 line-clamp-3 break-words text-xs leading-5 text-muted-foreground">
                {item.description}
              </p>
            )}
          </li>
        ))}
      </ul>
      {annotations === "inline" && (
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">
          出典: 公式サイト（
          <F s={formatDateJa(generatedAt)} />
          取得）。ページ名と説明文は公式サイトの表示のままで、リンク先は公式サイトの各ページです。
        </span>
        <span data-l="en">
          Source: the company&apos;s official website, retrieved{" "}
          <F s={formatDateJa(generatedAt)} />. Names and descriptions are shown
          as the site prints them; each link opens that page.
        </span>
      </p>
      )}
    </div>
  );
}
